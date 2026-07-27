import 'dotenv/config';
import fs from 'node:fs/promises';
import { authed } from './feishu-auth.mjs';

const sourceFile = process.argv[2] || 'sales-space-nodes-all.json';
const resultFile = process.argv[3] || 'sales-full-simulation-result.json';
const targetSpaceId = process.argv[4] || '7631470206078110660';
const batchDelayMs = Number(process.env.FEISHU_BATCH_DELAY_MS || 120);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function categoryFor(record) {
  const path = record.path;
  const top = path.split(' / ')[0];
  if (top.includes('首页') || top.includes('CRM') || top.includes('系统')) return '00_入口与核心系统';
  if (top.includes('客户信息库')) return '05_客户信息库';
  if (top.includes('经销商')) return '10_经销商与代理管理';
  if (top.includes('会议') || path.includes('周报') || path.includes('季度')) return '20_会议周报与复盘';
  if (top.includes('模板')) return '30_模板表单与合同';
  if (top.includes('客户服务') || path.includes('试用') || path.includes('需求') || path.includes('问题反馈')) return '40_客户服务与试用项目';
  if (top.includes('售后') || path.includes('售后') || path.includes('故障')) return '45_售后技术支持';
  if (top.includes('培训') || path.includes('培训') || path.includes('FAQ')) return '50_销售培训与FAQ';
  if (top.includes('库存') || path.includes('出入库') || path.includes('物资')) return '60_库存物资与交付';
  if (top.includes('规范') || path.includes('流程') || path.includes('教程')) return '70_流程规范与销售方法';
  if (top.includes('招聘') || path.includes('候选人') || path.includes('带教')) return '80_团队招聘与培养';
  if (top.includes('高效办公') || path.includes('账号') || path.includes('工具')) return '85_办公工具与账号';
  if (top.includes('回收站') || path.includes('历史记录归档')) return '95_归档与回收站';
  return '90_待归类';
}

function shortTitle(record) {
  const title = record.title || record.path.split(' / ').at(-1) || '未命名';
  return title.length > 90 ? `${title.slice(0, 87)}...` : title;
}

async function createNode(spaceId, body) {
  const result = await authed(`/wiki/v2/spaces/${spaceId}/nodes`, {
    method: 'POST',
    body: JSON.stringify(body),
  }, 'tenant');
  return result.data?.node;
}

async function listChildren(spaceId, parentNodeToken) {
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

const records = JSON.parse(await fs.readFile(sourceFile, 'utf8'))
  .filter((record) => record.node_token && record.obj_type && record.url);
const result = JSON.parse(await fs.readFile(resultFile, 'utf8'));
const root = result.root;
const created = result.created || [];
const doneSource = new Set(created.map((item) => item.source_url));

if (!root?.node_token) {
  throw new Error(`Missing root node in ${resultFile}`);
}

const existingCategoryNodes = await listChildren(targetSpaceId, root.node_token);
const categoryNodeByTitle = new Map(existingCategoryNodes.map((node) => [node.title, node]));

let attempted = created.length;
for (const item of records) {
  if (doneSource.has(item.url)) continue;

  const category = categoryFor(item);
  let categoryNode = categoryNodeByTitle.get(category);
  if (!categoryNode) {
    categoryNode = await createNode(targetSpaceId, {
      obj_type: 'docx',
      node_type: 'origin',
      parent_node_token: root.node_token,
      title: category,
    });
    categoryNodeByTitle.set(category, categoryNode);
  }

  try {
    const shortcut = await createNode(targetSpaceId, {
      obj_type: item.obj_type,
      node_type: 'shortcut',
      parent_node_token: categoryNode.node_token,
      origin_node_token: item.node_token,
      title: shortTitle(item),
    });
    created.push({
      category,
      title: item.title,
      source_path: item.path,
      source_url: item.url,
      shortcut_url: shortcut?.url || '',
      shortcut_node_token: shortcut?.node_token || '',
    });
  } catch (err) {
    created.push({
      category,
      title: item.title,
      source_path: item.path,
      source_url: item.url,
      error: err.message,
    });
  }

  attempted += 1;
  if (attempted % 50 === 0) {
    await fs.writeFile(resultFile, JSON.stringify({ root, created }, null, 2), 'utf8');
    console.error(`attempted ${attempted}/${records.length}`);
  }
  await sleep(batchDelayMs);
}

await fs.writeFile(resultFile, JSON.stringify({ root, created }, null, 2), 'utf8');
console.log(JSON.stringify({
  root_url: root.url,
  total_source_nodes: records.length,
  attempted: created.length,
  ok: created.filter((item) => item.shortcut_node_token).length,
  error: created.filter((item) => item.error).length,
}, null, 2));
