import 'dotenv/config';
import fs from 'node:fs/promises';
import { authed } from './feishu-auth.mjs';

const sourceFile = process.argv[2] || 'sales-space-nodes-all-enriched.json';
const resultFile = process.argv[3] || 'sales-source-corrected-result.json';
const spaceId = process.argv[4] || '7232262906674298884';
const batchDelayMs = Number(process.env.FEISHU_BATCH_DELAY_MS || 120);
const historyCutoff = Date.parse('2026-01-01T00:00:00+08:00') / 1000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function classify(record) {
  const path = record.path;
  const top = path.split(' / ')[0];
  if (top.includes('经销商')) return 'channel';
  if (top.includes('会议') || top.includes('招聘') || path.includes('周报') || path.includes('候选人') || path.includes('带教')) return 'team';
  if (top.includes('客户服务') || top.includes('售后') || path.includes('试用') || path.includes('需求') || path.includes('问题反馈')) return 'customer';
  if (top.includes('培训') || path.includes('FAQ') || path.includes('教程') || path.includes('产品')) return 'training';
  if (top.includes('模板') || top.includes('库存') || path.includes('合同') || path.includes('出入库') || path.includes('物资')) return 'assets';
  if (top.includes('首页') || top.includes('CRM') || top.includes('系统') || top.includes('规范') || top.includes('高效办公')) return 'ops';
  if (top.includes('回收站')) return 'pending';
  return 'pending';
}

function isHistorical(record) {
  const edit = Number(record.obj_edit_time || record.node_create_time || record.obj_create_time || 0);
  return edit > 0 && edit < historyCutoff;
}

function shortTitle(record) {
  const title = record.title || record.path.split(' / ').at(-1) || '未命名';
  return title.length > 90 ? `${title.slice(0, 87)}...` : title;
}

async function createNode(body) {
  const result = await authed(`/wiki/v2/spaces/${spaceId}/nodes`, {
    method: 'POST',
    body: JSON.stringify(body),
  }, 'tenant');
  return result.data?.node;
}

const records = JSON.parse(await fs.readFile(sourceFile, 'utf8'));
const state = JSON.parse(await fs.readFile(resultFile, 'utf8'));
state.created ||= [];
state.errors ||= [];

const done = new Set([
  ...state.created.map((item) => item.source_url),
  ...state.errors.map((item) => item.source_url),
]);

for (const record of records) {
  if (done.has(record.url)) continue;

  const category = classify(record);
  const root = state.roots?.[category];
  const history = state.history?.[category];
  const parent = isHistorical(record) && history ? history : root;

  if (!parent?.node_token) {
    state.errors.push({
      category,
      source_path: record.path,
      source_url: record.url,
      source_node_token: record.node_token,
      error: `Missing parent node for category ${category}`,
    });
    continue;
  }

  try {
    const shortcut = await createNode({
      obj_type: record.obj_type,
      node_type: 'shortcut',
      parent_node_token: parent.node_token,
      origin_node_token: record.node_token,
      title: shortTitle(record),
    });
    state.created.push({
      category,
      historical: parent.node_token === history?.node_token,
      source_path: record.path,
      source_url: record.url,
      source_node_token: record.node_token,
      shortcut_node_token: shortcut?.node_token || '',
      shortcut_url: shortcut?.url || '',
    });
  } catch (err) {
    state.errors.push({
      category,
      historical: parent.node_token === history?.node_token,
      source_path: record.path,
      source_url: record.url,
      source_node_token: record.node_token,
      error: err.message,
    });
  }

  if ((state.created.length + state.errors.length) % 50 === 0) {
    await fs.writeFile(resultFile, JSON.stringify(state, null, 2), 'utf8');
    console.error(`processed=${state.created.length + state.errors.length}/${records.length}`);
  }
  await sleep(batchDelayMs);
}

state.finished_at = new Date().toISOString();
await fs.writeFile(resultFile, JSON.stringify(state, null, 2), 'utf8');
console.log(JSON.stringify({
  created: state.created.length,
  errors: state.errors.length,
  historical: state.created.filter((item) => item.historical).length,
  result_file: resultFile,
}, null, 2));
