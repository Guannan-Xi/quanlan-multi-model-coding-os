import 'dotenv/config';
import { authed } from './feishu-auth.mjs';

function usage() {
  console.error(`Usage:
  node feishu-bitable.mjs tables <app_token>
  node feishu-bitable.mjs fields <app_token> <table_id>
  node feishu-bitable.mjs records <app_token> <table_id> [view_id] [page_size]
  node feishu-bitable.mjs search <app_token> <table_id> <query> [view_id]
  node feishu-bitable.mjs summary-sales <app_token> <table_id> <query> [view_id]`);
  process.exit(1);
}

function extractAppToken(value) {
  const text = String(value || '').trim();
  const wikiMatch = text.match(/\/wiki\/([A-Za-z0-9]+)/);
  if (wikiMatch) return wikiMatch[1];
  return text;
}

async function allPages(pathname, dataKey = 'items', pageSize = 100) {
  const items = [];
  let pageToken = '';
  let hasMore = true;
  while (hasMore) {
    const sep = pathname.includes('?') ? '&' : '?';
    const url = `${pathname}${sep}${new URLSearchParams({
      page_size: String(pageSize),
      ...(pageToken ? { page_token: pageToken } : {}),
    })}`;
    const body = await authed(url, { method: 'GET' }, 'tenant');
    items.push(...(body.data?.[dataKey] || []));
    pageToken = body.data?.page_token || '';
    hasMore = Boolean(body.data?.has_more && pageToken);
  }
  return items;
}

async function tables(appToken) {
  const items = await allPages(`/bitable/v1/apps/${encodeURIComponent(appToken)}/tables`, 'items', 100);
  console.log(JSON.stringify({ app_token: appToken, items }, null, 2));
}

async function fields(appToken, tableId) {
  const items = await allPages(
    `/bitable/v1/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/fields`,
    'items',
    100
  );
  console.log(JSON.stringify({ app_token: appToken, table_id: tableId, items }, null, 2));
}

async function records(appToken, tableId, viewId = '', pageSize = 100) {
  const query = new URLSearchParams({
    ...(viewId ? { view_id: viewId } : {}),
  });
  const path = `/bitable/v1/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/records?${query}`;
  const items = await allPages(path, 'items', Number(pageSize || 100));
  console.log(JSON.stringify({ app_token: appToken, table_id: tableId, view_id: viewId, items }, null, 2));
}

function fieldText(value) {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(fieldText).filter(Boolean).join(' ');
  if (typeof value === 'object') {
    if (value.text) return String(value.text);
    if (value.name) return String(value.name);
    if (value.title) return String(value.title);
    if (value.value) return fieldText(value.value);
    return Object.values(value).map(fieldText).filter(Boolean).join(' ');
  }
  return '';
}

async function search(appToken, tableId, query, viewId = '') {
  const allItems = [];
  let pageToken = '';
  let hasMore = true;
  while (hasMore) {
    const body = await authed(
      `/bitable/v1/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/records/search`,
      {
        method: 'POST',
        body: JSON.stringify({
          ...(viewId ? { view_id: viewId } : {}),
          ...(pageToken ? { page_token: pageToken } : {}),
          page_size: 100,
        }),
      },
      'tenant'
    );
    allItems.push(...(body.data?.items || []));
    pageToken = body.data?.page_token || '';
    hasMore = Boolean(body.data?.has_more && pageToken);
  }
  const terms = String(query || '').toLowerCase().match(/[A-Za-z0-9._-]+|[\u4e00-\u9fa5]{2,}/g) || [];
  const items = allItems
    .map((record) => {
      const text = Object.entries(record.fields || {})
        .map(([key, value]) => `${key}: ${fieldText(value)}`)
        .join('\n');
      let score = 0;
      const lower = text.toLowerCase();
      for (const term of terms) {
        if (lower.includes(term.toLowerCase())) score += term.length >= 4 ? 3 : 1;
      }
      return { record_id: record.record_id, score, fields: record.fields, text };
    })
    .filter((record) => record.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 30);
  console.log(JSON.stringify({ app_token: appToken, table_id: tableId, view_id: viewId, query, count: items.length, items }, null, 2));
}

function normalizedRecord(record) {
  const fields = record.fields || {};
  const text = Object.entries(fields)
    .map(([key, value]) => `${key}: ${fieldText(value)}`)
    .join('\n');
  return { record_id: record.record_id, fields, text };
}

function scoreSalesRecord(record, terms) {
  const text = record.text.toLowerCase();
  let score = 0;
  for (const term of terms) {
    if (!term) continue;
    if (text.includes(term.toLowerCase())) score += term.length >= 4 ? 3 : 1;
  }
  return score;
}

function hasAny(text, words) {
  return words.some((word) => String(text || '').includes(word));
}

async function summarySales(appToken, tableId, query, viewId = '') {
  const rows = (await allPages(
    `/bitable/v1/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/records?${new URLSearchParams({
      ...(viewId ? { view_id: viewId } : {}),
    })}`,
    'items',
    100
  )).map(normalizedRecord);
  const terms = String(query || '').toLowerCase().match(/[A-Za-z0-9._-]+|[\u4e00-\u9fa5]{2,}/g) || [];
  const soldStages = ['关闭（已回款）', '回款与售后（回款）', '完成销售（合同盖章）', '完成销售（交付及验收）'];
  const matched = rows
    .map((record) => ({ ...record, score: scoreSalesRecord(record, terms) }))
    .filter((record) => record.score > 0 || !terms.length);
  const soldOrAfterSales = matched.filter((record) => hasAny(fieldText(record.fields['当前阶段']), soldStages));
  const stageCounts = {};
  for (const record of matched) {
    const stage = fieldText(record.fields['当前阶段']) || '(空)';
    stageCounts[stage] = (stageCounts[stage] || 0) + 1;
  }
  const top = [...matched]
    .sort((a, b) => {
      const bSold = hasAny(fieldText(b.fields['当前阶段']), soldStages) ? 10 : 0;
      const aSold = hasAny(fieldText(a.fields['当前阶段']), soldStages) ? 10 : 0;
      return (b.score + bSold) - (a.score + aSold);
    })
    .slice(0, 30)
    .map((record) => ({
      record_id: record.record_id,
      score: record.score,
      项目名称: fieldText(record.fields['项目名称']),
      当前阶段: fieldText(record.fields['当前阶段']),
      所属产品线: fieldText(record.fields['所属产品线']),
      客户预算: fieldText(record.fields['客户预算']),
      实际成交金额: fieldText(record.fields['实际成交金额']),
      回款: fieldText(record.fields['回款']),
      成交日期: fieldText(record.fields['成交日期']),
      完成回款日期: fieldText(record.fields['完成回款日期']),
      项目负责人: fieldText(record.fields['项目负责人']),
      本周进展: fieldText(record.fields['本周进展']).slice(0, 500),
      进展记录: fieldText(record.fields['进展记录']).slice(0, 500),
    }));
  console.log(JSON.stringify({
    app_token: appToken,
    table_id: tableId,
    view_id: viewId,
    query,
    total_records_in_view: rows.length,
    matched_records: matched.length,
    sold_or_after_sales_records: soldOrAfterSales.length,
    sold_stage_names: soldStages,
    stage_counts: stageCounts,
    top,
  }, null, 2));
}

const [cmd, appTokenArg, tableId, ...rest] = process.argv.slice(2);
const appToken = extractAppToken(appTokenArg);

if (cmd === 'tables' && appToken) await tables(appToken);
else if (cmd === 'fields' && appToken && tableId) await fields(appToken, tableId);
else if (cmd === 'records' && appToken && tableId) await records(appToken, tableId, rest[0] || '', rest[1] || 100);
else if (cmd === 'search' && appToken && tableId && rest[0]) await search(appToken, tableId, rest[0], rest[1] || '');
else if (cmd === 'summary-sales' && appToken && tableId && rest[0]) await summarySales(appToken, tableId, rest[0], rest[1] || '');
else usage();
