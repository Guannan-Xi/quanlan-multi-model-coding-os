import 'dotenv/config';
import fs from 'node:fs/promises';
import { authed } from './feishu-auth.mjs';

const sourceFile = process.argv[2] || 'sales-space-nodes-all-enriched.json';
const resultFile = process.argv[3] || 'sales-source-corrected-result.json';
const spaceId = process.argv[4] || '7232262906674298884';
const batchDelayMs = Number(process.env.FEISHU_BATCH_DELAY_MS || 120);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

const nodes = JSON.parse(await fs.readFile(sourceFile, 'utf8'));
const state = JSON.parse(await fs.readFile(resultFile, 'utf8'));
state.moved_to_original ||= [];
state.move_errors ||= [];

const original = state.roots?.original;
if (!original?.node_token) throw new Error('Missing 00_原始文档 node token');

const protectedTokens = new Set([
  ...Object.values(state.roots || {}).map((node) => node.node_token),
  ...Object.values(state.history || {}).map((node) => node.node_token),
]);

const done = new Set([
  ...state.moved_to_original.map((item) => item.node_token),
  ...state.move_errors.map((item) => item.node_token),
]);

const topNodes = nodes.filter((node) => node.depth === 0 && !protectedTokens.has(node.node_token));

for (const node of topNodes) {
  if (done.has(node.node_token)) continue;
  try {
    const moved = await moveNode(node.node_token, original.node_token);
    state.moved_to_original.push({
      title: node.title,
      node_token: node.node_token,
      source_url: node.url,
      new_parent_node_token: moved?.parent_node_token || original.node_token,
    });
  } catch (err) {
    state.move_errors.push({
      title: node.title,
      node_token: node.node_token,
      source_url: node.url,
      error: err.message,
    });
  }
  await fs.writeFile(resultFile, JSON.stringify(state, null, 2), 'utf8');
  await sleep(batchDelayMs);
}

console.log(JSON.stringify({
  total_top_nodes: topNodes.length,
  moved: state.moved_to_original.length,
  move_errors: state.move_errors.length,
}, null, 2));
