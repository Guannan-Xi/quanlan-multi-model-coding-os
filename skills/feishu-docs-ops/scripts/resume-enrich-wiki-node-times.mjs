import 'dotenv/config';
import fs from 'node:fs/promises';
import { authed } from './feishu-auth.mjs';

const inputFile = process.argv[2] || 'sales-space-nodes-all.json';
const outputFile = process.argv[3] || 'sales-space-nodes-all-enriched.json';
const delayMs = Number(process.env.FEISHU_BATCH_DELAY_MS || 80);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getNode(nodeToken) {
  const query = new URLSearchParams({ token: nodeToken });
  const body = await authed(`/wiki/v2/spaces/get_node?${query}`, { method: 'GET' }, 'tenant');
  return body.data?.node || {};
}

const nodes = JSON.parse(await fs.readFile(inputFile, 'utf8'));
let enriched = [];
try {
  enriched = JSON.parse(await fs.readFile(outputFile, 'utf8'));
} catch {
  enriched = [];
}

const start = enriched.length;
for (let i = start; i < nodes.length; i += 1) {
  const node = nodes[i];
  try {
    const detail = await getNode(node.node_token);
    enriched.push({
      ...node,
      node_create_time: detail.node_create_time || node.node_create_time || '',
      obj_create_time: detail.obj_create_time || node.obj_create_time || '',
      obj_edit_time: detail.obj_edit_time || node.obj_edit_time || '',
      owner: detail.owner || node.owner || '',
      creator: detail.creator || node.creator || '',
    });
  } catch (err) {
    enriched.push({
      ...node,
      enrich_error: err.message,
    });
  }

  if ((i + 1) % 50 === 0) {
    await fs.writeFile(outputFile, JSON.stringify(enriched, null, 2), 'utf8');
    console.error(`enriched ${i + 1}/${nodes.length}`);
  }
  await sleep(delayMs);
}

await fs.writeFile(outputFile, JSON.stringify(enriched, null, 2), 'utf8');
console.log(JSON.stringify({
  total: enriched.length,
  with_edit_time: enriched.filter((node) => node.obj_edit_time).length,
  errors: enriched.filter((node) => node.enrich_error).length,
}, null, 2));
