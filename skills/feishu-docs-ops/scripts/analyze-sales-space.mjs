import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { authed } from './feishu-auth.mjs';

const spaceId = process.argv[2];
const outputDir = path.resolve(process.argv[3] || 'sales-space-export');

if (!spaceId) {
  console.error('Usage: node analyze-sales-space.mjs <space_id> [output_dir]');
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

async function rawDocx(documentId) {
  const body = await authed(`/docx/v1/documents/${documentId}/raw_content`, { method: 'GET' }, 'tenant');
  return body.data?.content || body.data?.raw_content || '';
}

async function walk(parentNodeToken = '', parentPath = []) {
  const children = await listChildren(parentNodeToken);
  const results = [];

  for (const node of children) {
    const currentPath = [...parentPath, node.title || '(未命名)'];
    const record = {
      title: node.title || '',
      path: currentPath.join(' / '),
      node_token: node.node_token,
      obj_token: node.obj_token,
      obj_type: node.obj_type,
      node_type: node.node_type,
      has_child: node.has_child,
      url: node.url,
      content: '',
      error: '',
    };

    if (node.obj_type === 'docx' && node.obj_token) {
      try {
        record.content = await rawDocx(node.obj_token);
      } catch (err) {
        record.error = err.message;
      }
    }

    results.push(record);

    if (node.has_child && node.node_token) {
      results.push(...await walk(node.node_token, currentPath));
    }
  }

  return results;
}

await fs.mkdir(outputDir, { recursive: true });
const records = await walk();

await fs.writeFile(
  path.join(outputDir, 'records.json'),
  JSON.stringify(records, null, 2),
  'utf8',
);

const outline = records.map((record, index) => {
  const len = record.content.length;
  const err = record.error ? ` ERROR=${record.error.slice(0, 160)}` : '';
  return `${index + 1}. ${record.path} [${record.obj_type}] chars=${len}${err}\n   node=${record.node_token} obj=${record.obj_token}\n   url=${record.url || ''}`;
}).join('\n');

await fs.writeFile(path.join(outputDir, 'outline.txt'), outline, 'utf8');

const corpus = records.map((record, index) => {
  return `# ${index + 1}. ${record.path}
URL: ${record.url || ''}
OBJ_TYPE: ${record.obj_type}
NODE: ${record.node_token}
DOC: ${record.obj_token}

${record.content || record.error || '(无正文)'}
`;
}).join('\n\n---\n\n');

await fs.writeFile(path.join(outputDir, 'corpus.md'), corpus, 'utf8');

console.log(JSON.stringify({
  space_id: spaceId,
  output_dir: outputDir,
  total_nodes: records.length,
  docx_nodes: records.filter((record) => record.obj_type === 'docx').length,
  readable_docs: records.filter((record) => record.content).length,
  error_docs: records.filter((record) => record.error).length,
}, null, 2));
