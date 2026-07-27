import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { authed as authRequest } from './feishu-auth.mjs';

const FEISHU_DOMAIN = process.env.FEISHU_DOMAIN || 'example.feishu.cn';
let authMode = 'tenant';

async function authed(pathname, options = {}) {
  return authRequest(pathname, options, authMode);
}

function docUrl(documentId) {
  return `https://${FEISHU_DOMAIN}/docx/${documentId}`;
}

function wikiUrl(nodeToken) {
  return `https://${FEISHU_DOMAIN}/wiki/${nodeToken}`;
}

function extractDocumentId(value) {
  const text = String(value || '').trim();
  const match = text.match(/\/docx\/([A-Za-z0-9]+)/);
  return match ? match[1] : text;
}

function extractWikiToken(value) {
  const text = String(value || '').trim();
  const match = text.match(/\/wiki\/([A-Za-z0-9]+)/);
  return match ? match[1] : text;
}

function stripUnsupportedFields(block) {
  if (!block || typeof block !== 'object') return;
  if (block.table?.merge_info) delete block.table.merge_info;
  for (const value of Object.values(block)) {
    if (Array.isArray(value)) value.forEach(stripUnsupportedFields);
    else if (value && typeof value === 'object') stripUnsupportedFields(value);
  }
}

async function raw(documentRef) {
  const documentId = extractDocumentId(documentRef);
  const body = await authed(`/docx/v1/documents/${documentId}/raw_content`, {
    method: 'GET',
  });
  console.log(body.data?.content || body.data?.raw_content || JSON.stringify(body.data, null, 2));
}

async function info(documentRef) {
  const documentId = extractDocumentId(documentRef);
  const body = await authed(`/docx/v1/documents/${documentId}`, {
    method: 'GET',
  });
  console.log(JSON.stringify(body.data, null, 2));
}

async function blocks(documentRef) {
  const documentId = extractDocumentId(documentRef);
  const items = [];
  let pageToken = '';

  do {
    const query = new URLSearchParams({
      document_revision_id: '-1',
      page_size: '500',
      ...(pageToken ? { page_token: pageToken } : {}),
    });
    const body = await authed(`/docx/v1/documents/${documentId}/blocks?${query}`, {
      method: 'GET',
    });
    items.push(...(body.data?.items || []));
    pageToken = body.data?.page_token || '';
  } while (pageToken);

  console.log(JSON.stringify({ document_id: documentId, items }, null, 2));
}

async function wikiNode(wikiRef) {
  const token = extractWikiToken(wikiRef);
  const query = new URLSearchParams({ token });
  const body = await authed(`/wiki/v2/spaces/get_node?${query}`, {
    method: 'GET',
  });
  console.log(JSON.stringify(body.data, null, 2));
}

async function getWikiNodeData(wikiRef) {
  const token = extractWikiToken(wikiRef);
  const query = new URLSearchParams({ token });
  const body = await authed(`/wiki/v2/spaces/get_node?${query}`, {
    method: 'GET',
  });
  const node = body.data?.node;
  if (!node?.space_id || !node?.node_token) {
    throw new Error(`Cannot resolve wiki node: ${JSON.stringify(body)}`);
  }
  return node;
}

async function wikiChildren(wikiRef) {
  const node = await getWikiNodeData(wikiRef);
  const items = [];
  let pageToken = '';

  do {
    const query = new URLSearchParams({
      page_size: '50',
      parent_node_token: node.node_token,
      ...(pageToken ? { page_token: pageToken } : {}),
    });
    const body = await authed(`/wiki/v2/spaces/${node.space_id}/nodes?${query}`, {
      method: 'GET',
    });
    items.push(...(body.data?.items || []));
    pageToken = body.data?.page_token || '';
  } while (pageToken);

  console.log(JSON.stringify({
    space_id: node.space_id,
    parent_node_token: node.node_token,
    items,
  }, null, 2));
}

async function convertMarkdown(markdown) {
  const converted = await authed('/docx/v1/documents/blocks/convert', {
    method: 'POST',
    body: JSON.stringify({
      content_type: 'markdown',
      content: markdown,
    }),
  });

  const convertedBlocks = converted.data?.blocks || converted.data?.children || [];
  convertedBlocks.forEach(stripUnsupportedFields);

  const childrenId = convertedBlocks
    .filter((block) => block.block_id)
    .map((block) => block.block_id);

  if (!convertedBlocks.length || !childrenId.length) {
    throw new Error(`No blocks converted: ${JSON.stringify(converted)}`);
  }

  return { convertedBlocks, childrenId };
}

async function insertMarkdown(documentId, markdown) {
  const { convertedBlocks, childrenId } = await convertMarkdown(markdown);

  await authed(`/docx/v1/documents/${documentId}/blocks/${documentId}/descendant?document_revision_id=-1`, {
    method: 'POST',
    body: JSON.stringify({
      index: -1,
      children_id: childrenId,
      descendants: convertedBlocks,
    }),
  });
}

async function create(title, markdownFile, folderToken) {
  const markdown = await fs.readFile(path.resolve(markdownFile), 'utf8');

  const created = await authed('/docx/v1/documents', {
    method: 'POST',
    body: JSON.stringify({
      title,
      ...(folderToken ? { folder_token: folderToken } : {}),
    }),
  });

  const documentId =
    created.data?.document?.document_id ||
    created.data?.document_id ||
    created.data?.document?.token;

  if (!documentId) {
    throw new Error(`Cannot find document_id in response: ${JSON.stringify(created)}`);
  }

  await insertMarkdown(documentId, markdown);

  console.log(JSON.stringify({
    document_id: documentId,
    url: docUrl(documentId),
  }, null, 2));
}

async function wikiCreate(parentWikiRef, title, markdownFile) {
  const parent = await getWikiNodeData(parentWikiRef);
  const markdown = await fs.readFile(path.resolve(markdownFile), 'utf8');

  const created = await authed(`/wiki/v2/spaces/${parent.space_id}/nodes`, {
    method: 'POST',
    body: JSON.stringify({
      obj_type: 'docx',
      node_type: 'origin',
      parent_node_token: parent.node_token,
      title,
    }),
  });

  const node = created.data?.node;
  const documentId = node?.obj_token;
  if (!node?.node_token || !documentId) {
    throw new Error(`Cannot find created wiki node document token: ${JSON.stringify(created)}`);
  }

  await insertMarkdown(documentId, markdown);

  console.log(JSON.stringify({
    title,
    space_id: node.space_id,
    node_token: node.node_token,
    document_id: documentId,
    wiki_url: wikiUrl(node.node_token),
    docx_url: docUrl(documentId),
  }, null, 2));
}

async function append(documentRef, markdownFile) {
  const documentId = extractDocumentId(documentRef);
  const markdown = await fs.readFile(path.resolve(markdownFile), 'utf8');
  await insertMarkdown(documentId, markdown);
  console.log(JSON.stringify({
    document_id: documentId,
    url: docUrl(documentId),
    appended: true,
  }, null, 2));
}

async function deleteDoc(documentRef) {
  if (process.env.FEISHU_ALLOW_DELETE !== 'true') {
    throw new Error('Delete is disabled. Set FEISHU_ALLOW_DELETE=true only when you explicitly want deletion enabled.');
  }
  const documentId = extractDocumentId(documentRef);
  const body = await authed(`/drive/v1/files/${documentId}?type=docx`, {
    method: 'DELETE',
  });
  console.log(JSON.stringify({
    document_id: documentId,
    deleted_to_recycle_bin: true,
    data: body.data || {},
  }, null, 2));
}

const argv = process.argv.slice(2);
const userFlagIndex = argv.indexOf('--user');
if (userFlagIndex >= 0) {
  authMode = 'user';
  argv.splice(userFlagIndex, 1);
}

const tenantFlagIndex = argv.indexOf('--tenant');
if (tenantFlagIndex >= 0) {
  authMode = 'tenant';
  argv.splice(tenantFlagIndex, 1);
}

const [cmd, ...args] = argv;

if (cmd === 'info' && args[0]) {
  await info(args[0]);
} else if (cmd === 'raw' && args[0]) {
  await raw(args[0]);
} else if (cmd === 'blocks' && args[0]) {
  await blocks(args[0]);
} else if (cmd === 'wiki-node' && args[0]) {
  await wikiNode(args[0]);
} else if (cmd === 'wiki-children' && args[0]) {
  await wikiChildren(args[0]);
} else if (cmd === 'wiki-create' && args[0] && args[1] && args[2]) {
  await wikiCreate(args[0], args[1], args[2]);
} else if (cmd === 'create' && args[0] && args[1]) {
  await create(args[0], args[1], args[2]);
} else if (cmd === 'append' && args[0] && args[1]) {
  await append(args[0], args[1]);
} else if (cmd === 'delete' && args[0]) {
  await deleteDoc(args[0]);
} else {
  console.error(`Usage:
  node feishu-docs.mjs info <document_id_or_docx_url>
  node feishu-docs.mjs raw <document_id_or_docx_url>
  node feishu-docs.mjs blocks <document_id_or_docx_url>
  node feishu-docs.mjs wiki-node <wiki_url_or_node_token>
  node feishu-docs.mjs wiki-children <wiki_url_or_node_token>
  node feishu-docs.mjs wiki-create <parent_wiki_url_or_node_token> <title> <markdown_file>
  node feishu-docs.mjs create <title> <markdown_file> [folder_token]
  node feishu-docs.mjs append <document_id_or_docx_url> <markdown_file>
  node feishu-docs.mjs delete <document_id_or_docx_url>

Options:
  --tenant  Use enterprise app token, default.
  --user    Use OAuth user token from .feishu-user-token.json.`);
  process.exit(1);
}
