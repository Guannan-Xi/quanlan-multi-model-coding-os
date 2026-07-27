import 'dotenv/config';
import fs from 'node:fs/promises';
import { authed } from './feishu-auth.mjs';

const resultFile = process.argv[2] || 'sales-source-reorganize-result.json';
const spaceId = process.argv[3] || '7232262906674298884';

const renameMap = {
  set1: '01_销售运营与流程规范',
  set2: '02_客户服务与项目交付',
  set3: '03_产品培训与售前资料',
  set4: '04_经销商与团队管理',
  pending: '99_待归类',
};

async function patchTitle(node, title) {
  await authed(`/wiki/v2/spaces/${spaceId}/nodes/${node.node_token}`, {
    method: 'PATCH',
    body: JSON.stringify({ title }),
  }, 'tenant');
}

async function createNode(body) {
  const result = await authed(`/wiki/v2/spaces/${spaceId}/nodes`, {
    method: 'POST',
    body: JSON.stringify(body),
  }, 'tenant');
  return result.data?.node;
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

const state = JSON.parse(await fs.readFile(resultFile, 'utf8'));
state.history_nodes ||= {};
state.renamed_roots ||= [];

for (const [key, title] of Object.entries(renameMap)) {
  const node = state.roots?.[key];
  if (!node?.node_token) continue;

  if (node.title !== title) {
    await patchTitle(node, title);
    state.renamed_roots.push({ key, from: node.title, to: title, node_token: node.node_token });
    node.title = title;
  }

  const children = await listChildren(node.node_token);
  let history = children.find((child) => child.title === '历史文档');
  if (!history) {
    history = await createNode({
      obj_type: 'docx',
      node_type: 'origin',
      parent_node_token: node.node_token,
      title: '历史文档',
    });
  }
  state.history_nodes[key] = {
    title: history.title,
    node_token: history.node_token,
    obj_token: history.obj_token,
    url: history.url,
  };
}

await fs.writeFile(resultFile, JSON.stringify(state, null, 2), 'utf8');
console.log(JSON.stringify({
  renamed: state.renamed_roots.length,
  history_nodes: state.history_nodes,
}, null, 2));
