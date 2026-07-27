import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { authed } from './feishu-auth.mjs';

const spaceId = process.argv[2];
const outputFile = path.resolve(process.argv[3] || `wiki-${spaceId}-nodes.json`);
const limit = Number(process.env.WIKI_NODE_LIMIT || process.argv[4] || 500);
const records = [];

if (!spaceId) {
  console.error('Usage: node list-wiki-space.mjs <space_id> [output_json]');
  process.exit(1);
}

async function listChildren(parentNodeToken = '') {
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

async function walk(parentNodeToken = '', parentPath = [], depth = 0) {
  if (records.length >= limit) return;
  const children = await listChildren(parentNodeToken);

  for (const node of children) {
    if (records.length >= limit) break;
    const title = node.title || '(未命名)';
    const currentPath = [...parentPath, title];
    const record = {
      title,
      path: currentPath.join(' / '),
      depth,
      space_id: node.space_id,
      node_token: node.node_token,
      obj_token: node.obj_token,
      obj_type: node.obj_type,
      node_type: node.node_type,
      parent_node_token: node.parent_node_token || '',
      has_child: Boolean(node.has_child),
      url: node.url || '',
    };
    records.push(record);
    if (records.length % 25 === 0) {
      await fs.writeFile(outputFile, JSON.stringify(records, null, 2), 'utf8');
      console.error(`saved ${records.length} nodes...`);
    }

    if (node.has_child && node.node_token) {
      await walk(node.node_token, currentPath, depth + 1);
    }
  }
}

await walk();
await fs.writeFile(outputFile, JSON.stringify(records, null, 2), 'utf8');
console.log(JSON.stringify({
  space_id: spaceId,
  output_file: outputFile,
  total_nodes: records.length,
}, null, 2));
