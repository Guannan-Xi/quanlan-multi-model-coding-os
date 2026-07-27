import 'dotenv/config';
import fs from 'node:fs/promises';
import { authed } from './feishu-auth.mjs';

const outputFile = process.argv[2] || 'accessible-wiki-index.json';
const maxSpaces = Number(process.env.FEISHU_INDEX_MAX_SPACES || 20);
const maxNodesPerSpace = Number(process.env.FEISHU_INDEX_MAX_NODES_PER_SPACE || 5000);

async function listSpaces() {
  const spaces = [];
  const seenSpaces = new Set();
  const seenTokens = new Set();
  let pageToken = '';

  for (let page = 0; page < maxSpaces; page += 1) {
    const query = new URLSearchParams({
      page_size: '50',
      ...(pageToken ? { page_token: pageToken } : {}),
    });
    const body = await authed(`/wiki/v2/spaces?${query}`, { method: 'GET' }, 'tenant');
    for (const item of body.data?.items || []) {
      if (!seenSpaces.has(item.space_id)) {
        seenSpaces.add(item.space_id);
        spaces.push(item);
      }
    }
    const next = body.data?.page_token || '';
    if (!body.data?.has_more || !next || seenTokens.has(next)) break;
    seenTokens.add(next);
    pageToken = next;
  }

  return spaces;
}

async function listChildren(spaceId, parentNodeToken = '') {
  const items = [];
  let pageToken = '';

  do {
    const query = new URLSearchParams({
      page_size: '50',
      ...(parentNodeToken ? { parent_node_token: parentNodeToken } : {}),
      ...(pageToken ? { page_token: pageToken } : {}),
    });
    const body = await authed(`/wiki/v2/spaces/${spaceId}/nodes?${query}`, { method: 'GET' }, 'tenant');
    items.push(...(body.data?.items || []));
    pageToken = body.data?.page_token || '';
  } while (pageToken);

  return items;
}

async function walkSpace(space, parentNodeToken = '', parentPath = [], depth = 0, records = []) {
  if (records.length >= maxNodesPerSpace) return records;
  const children = await listChildren(space.space_id, parentNodeToken);

  for (const node of children) {
    if (records.length >= maxNodesPerSpace) break;
    const title = node.title || '(未命名)';
    const currentPath = [...parentPath, title];
    records.push({
      space_name: space.name,
      space_id: space.space_id,
      title,
      path: currentPath.join(' / '),
      depth,
      node_token: node.node_token,
      obj_token: node.obj_token,
      obj_type: node.obj_type,
      node_type: node.node_type,
      parent_node_token: node.parent_node_token || '',
      has_child: Boolean(node.has_child),
      url: node.url || '',
    });
    if (node.has_child && node.node_token) {
      await walkSpace(space, node.node_token, currentPath, depth + 1, records);
    }
  }
  return records;
}

const spaces = await listSpaces();
const allRecords = [];

for (const space of spaces) {
  console.error(`indexing ${space.name} (${space.space_id})...`);
  const records = await walkSpace(space);
  allRecords.push(...records);
  console.error(`  nodes=${records.length}`);
}

await fs.writeFile(outputFile, JSON.stringify({
  built_at: new Date().toISOString(),
  spaces: spaces.map((space) => ({
    name: space.name,
    space_id: space.space_id,
    description: space.description,
  })),
  records: allRecords,
}, null, 2), 'utf8');

console.log(JSON.stringify({
  output: outputFile,
  spaces: spaces.length,
  nodes: allRecords.length,
}, null, 2));
