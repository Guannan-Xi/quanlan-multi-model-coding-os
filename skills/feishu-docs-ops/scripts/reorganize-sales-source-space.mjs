import 'dotenv/config';
import fs from 'node:fs/promises';
import { authed } from './feishu-auth.mjs';

const sourceFile = process.argv[2] || 'sales-space-nodes-all.json';
const spaceId = process.argv[3] || '7232262906674298884';
const resultFile = process.argv[4] || 'sales-source-reorganize-result.json';
const batchDelayMs = Number(process.env.FEISHU_BATCH_DELAY_MS || 120);

const ROOT_TITLES = {
  original: '原始文档',
  set1: '文档集1_销售运营与流程',
  set2: '文档集2_客户服务与项目交付',
  set3: '文档集3_产品培训与售前资料',
  set4: '文档集4_经销商与团队管理',
  pending: '待归类',
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function classify(record) {
  const path = record.path;
  const top = path.split(' / ')[0];
  if (top.includes('客户服务') || top.includes('售后') || top.includes('库存') || path.includes('试用') || path.includes('需求') || path.includes('问题反馈')) return 'set2';
  if (top.includes('培训') || top.includes('模板') || path.includes('FAQ') || path.includes('产品')) return 'set3';
  if (top.includes('经销商') || top.includes('客户信息库') || top.includes('招聘') || path.includes('候选人') || path.includes('带教')) return 'set4';
  if (top.includes('首页') || top.includes('CRM') || top.includes('系统') || top.includes('会议') || top.includes('规范') || top.includes('高效办公')) return 'set1';
  if (top.includes('回收站')) return 'pending';
  return 'pending';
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

async function moveNode(nodeToken, targetParentToken) {
  const result = await authed(`/wiki/v2/spaces/${spaceId}/nodes/${nodeToken}/move`, {
    method: 'POST',
    body: JSON.stringify({
      target_space_id: spaceId,
      target_parent_token: targetParentToken,
    }),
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
  const existing = await listRootNodes();
  const byTitle = new Map(existing.map((node) => [node.title, node]));
  const roots = {};

  for (const [key, title] of Object.entries(ROOT_TITLES)) {
    if (byTitle.has(title)) {
      roots[key] = byTitle.get(title);
      continue;
    }
    roots[key] = await createNode({
      obj_type: 'docx',
      node_type: 'origin',
      title,
    });
  }

  return roots;
}

async function insertMarkdown(documentId, markdown) {
  const converted = await authed('/docx/v1/documents/blocks/convert', {
    method: 'POST',
    body: JSON.stringify({
      content_type: 'markdown',
      content: markdown,
    }),
  }, 'tenant');

  const blocks = converted.data?.blocks || converted.data?.children || [];
  const childrenId = blocks.filter((block) => block.block_id).map((block) => block.block_id);
  if (!blocks.length || !childrenId.length) return;

  await authed(`/docx/v1/documents/${documentId}/blocks/${documentId}/descendant?document_revision_id=-1`, {
    method: 'POST',
    body: JSON.stringify({
      index: -1,
      children_id: childrenId,
      descendants: blocks,
    }),
  }, 'tenant');
}

const records = JSON.parse(await fs.readFile(sourceFile, 'utf8'));
const state = {
  started_at: new Date().toISOString(),
  source_space_id: spaceId,
  roots: {},
  moved_top_nodes: [],
  shortcuts: [],
  errors: [],
};

const roots = await ensureRootNodes();
state.roots = Object.fromEntries(Object.entries(roots).map(([key, node]) => [key, {
  title: node.title,
  node_token: node.node_token,
  obj_token: node.obj_token,
  url: node.url,
}]));
await fs.writeFile(resultFile, JSON.stringify(state, null, 2), 'utf8');

const protectedRootTokens = new Set(Object.values(roots).map((node) => node.node_token));
const topNodes = records.filter((record) => record.depth === 0 && !protectedRootTokens.has(record.node_token));

for (const record of topNodes) {
  try {
    const moved = await moveNode(record.node_token, roots.original.node_token);
    state.moved_top_nodes.push({
      title: record.title,
      source_path: record.path,
      node_token: record.node_token,
      moved_parent: roots.original.node_token,
      result_parent: moved?.parent_node_token || '',
    });
  } catch (err) {
    state.errors.push({
      phase: 'move-original',
      title: record.title,
      source_path: record.path,
      node_token: record.node_token,
      error: err.message,
    });
  }
  await fs.writeFile(resultFile, JSON.stringify(state, null, 2), 'utf8');
  await sleep(batchDelayMs);
}

const indexLinesBySet = new Map();
for (const key of ['set1', 'set2', 'set3', 'set4', 'pending']) {
  indexLinesBySet.set(key, [`# ${ROOT_TITLES[key]}`, '', '本目录通过快捷方式指向「原始文档」中的源节点，不移动、不删除源文档。', '', '## 快捷链接索引', '']);
}

for (const record of records) {
  const key = classify(record);
  const parent = roots[key];
  try {
    const shortcut = await createNode({
      obj_type: record.obj_type,
      node_type: 'shortcut',
      parent_node_token: parent.node_token,
      origin_node_token: record.node_token,
      title: shortTitle(record),
    });
    state.shortcuts.push({
      set: ROOT_TITLES[key],
      title: record.title,
      source_path: record.path,
      source_node_token: record.node_token,
      shortcut_node_token: shortcut?.node_token || '',
      shortcut_url: shortcut?.url || '',
    });
    indexLinesBySet.get(key).push(`- [${record.path}](${record.url})`);
  } catch (err) {
    state.errors.push({
      phase: 'create-shortcut',
      set: ROOT_TITLES[key],
      title: record.title,
      source_path: record.path,
      node_token: record.node_token,
      error: err.message,
    });
  }

  if (state.shortcuts.length % 50 === 0) {
    await fs.writeFile(resultFile, JSON.stringify(state, null, 2), 'utf8');
    console.error(`shortcuts ok=${state.shortcuts.length}, errors=${state.errors.length}`);
  }
  await sleep(batchDelayMs);
}

for (const key of ['set1', 'set2', 'set3', 'set4', 'pending']) {
  try {
    await insertMarkdown(roots[key].obj_token, indexLinesBySet.get(key).join('\n'));
  } catch (err) {
    state.errors.push({
      phase: 'write-index',
      set: ROOT_TITLES[key],
      error: err.message,
    });
  }
}

state.finished_at = new Date().toISOString();
await fs.writeFile(resultFile, JSON.stringify(state, null, 2), 'utf8');

console.log(JSON.stringify({
  roots: state.roots,
  moved_top_nodes: state.moved_top_nodes.length,
  shortcuts_ok: state.shortcuts.length,
  errors: state.errors.length,
  result_file: resultFile,
}, null, 2));
