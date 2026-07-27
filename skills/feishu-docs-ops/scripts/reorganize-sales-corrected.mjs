import 'dotenv/config';
import fs from 'node:fs/promises';
import { authed } from './feishu-auth.mjs';

const sourceFile = process.argv[2] || 'sales-space-nodes-all.json';
const spaceId = process.argv[3] || '7232262906674298884';
const resultFile = process.argv[4] || 'sales-source-corrected-result.json';
const batchDelayMs = Number(process.env.FEISHU_BATCH_DELAY_MS || 120);
const historyCutoff = Date.parse('2026-01-01T00:00:00+08:00') / 1000;

const ROOTS = {
  original: '00_原始文档',
  ops: '01_销售运营与流程规范',
  customer: '02_客户服务与项目交付',
  training: '03_产品培训与售前资料',
  channel: '04_经销商与渠道管理',
  team: '05_销售团队会议与培养',
  assets: '06_库存物资与商务模板',
  pending: '99_待归类',
};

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

async function listRootNodes() {
  const items = [];
  let pageToken = '';
  do {
    const query = new URLSearchParams({
      page_size: '50',
      ...(pageToken ? { page_token: pageToken } : {}),
    });
    const body = await authed(`/wiki/v2/spaces/${spaceId}/nodes?${query}`, { method: 'GET' }, 'tenant');
    items.push(...(body.data?.items || []));
    pageToken = body.data?.page_token || '';
  } while (pageToken);
  return items;
}

async function ensureRootNodes() {
  const rootNodes = await listRootNodes();
  const byTitle = new Map(rootNodes.map((node) => [node.title, node]));
  const roots = {};
  const history = {};

  for (const [key, title] of Object.entries(ROOTS)) {
    roots[key] = byTitle.get(title) || await createNode({
      obj_type: 'docx',
      node_type: 'origin',
      title,
    });
  }

  for (const key of Object.keys(ROOTS)) {
    if (key === 'original') continue;
    const children = await listChildren(roots[key].node_token);
    history[key] = children.find((node) => node.title === '历史文档') || await createNode({
      obj_type: 'docx',
      node_type: 'origin',
      parent_node_token: roots[key].node_token,
      title: '历史文档',
    });
  }

  return { roots, history };
}

async function listChildren(parentNodeToken) {
  const items = [];
  let pageToken = '';
  do {
    const query = new URLSearchParams({
      page_size: '50',
      parent_node_token: parentNodeToken,
      ...(pageToken ? { page_token: pageToken } : {}),
    });
    const body = await authed(`/wiki/v2/spaces/${spaceId}/nodes?${query}`, { method: 'GET' }, 'tenant');
    items.push(...(body.data?.items || []));
    pageToken = body.data?.page_token || '';
  } while (pageToken);
  return items;
}

const records = JSON.parse(await fs.readFile(sourceFile, 'utf8'));
let state = {};
try {
  state = JSON.parse(await fs.readFile(resultFile, 'utf8'));
} catch {
  state = {};
}
state.created ||= [];
state.errors ||= [];

const { roots, history } = await ensureRootNodes();
state.roots = Object.fromEntries(Object.entries(roots).map(([key, node]) => [key, {
  title: node.title,
  node_token: node.node_token,
  obj_token: node.obj_token,
  url: node.url,
}]));
state.history = Object.fromEntries(Object.entries(history).map(([key, node]) => [key, {
  title: node.title,
  node_token: node.node_token,
  obj_token: node.obj_token,
  url: node.url,
}]));
await fs.writeFile(resultFile, JSON.stringify(state, null, 2), 'utf8');

const done = new Set(state.created.map((item) => item.source_url));
for (const record of records) {
  if (done.has(record.url)) continue;
  const category = classify(record);
  const parent = isHistorical(record) && history[category] ? history[category] : roots[category];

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
      historical: parent.node_token === history[category]?.node_token,
      source_path: record.path,
      source_url: record.url,
      source_node_token: record.node_token,
      shortcut_node_token: shortcut?.node_token || '',
      shortcut_url: shortcut?.url || '',
    });
  } catch (err) {
    state.errors.push({
      category,
      historical: parent.node_token === history[category]?.node_token,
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
  roots: state.roots,
  history: state.history,
  created: state.created.length,
  errors: state.errors.length,
  result_file: resultFile,
}, null, 2));
