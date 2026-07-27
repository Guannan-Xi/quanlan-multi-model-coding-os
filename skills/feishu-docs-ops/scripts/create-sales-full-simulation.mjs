import 'dotenv/config';
import fs from 'node:fs/promises';
import { authed } from './feishu-auth.mjs';

const sourceFile = process.argv[2] || 'sales-space-nodes-all.json';
const targetSpaceId = process.argv[3] || '7631470206078110660';
const maxShortcuts = Number(process.argv[4] || 1400);
const batchDelayMs = Number(process.env.FEISHU_BATCH_DELAY_MS || 120);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function nowStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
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
const usable = records
  .filter((record) => record.node_token && record.obj_type && record.url)
  .slice(0, maxShortcuts);

const groups = new Map();
for (const record of usable) {
  const category = categoryFor(record);
  if (!groups.has(category)) groups.set(category, []);
  groups.get(category).push(record);
}

const rootTitle = `全澜脑科学-销售 全量模拟整理 ${nowStamp()}`;
const root = await createNode(targetSpaceId, {
  obj_type: 'docx',
  node_type: 'origin',
  title: rootTitle,
});

if (!root?.node_token || !root?.obj_token) {
  throw new Error(`Cannot create root simulation node: ${JSON.stringify(root)}`);
}

const typeCounts = {};
const topCounts = {};
for (const record of records) {
  typeCounts[record.obj_type] = (typeCounts[record.obj_type] || 0) + 1;
  const top = record.path.split(' / ')[0];
  topCounts[top] = (topCounts[top] || 0) + 1;
}

const summaryLines = [
  `# ${rootTitle}`,
  '',
  '这是对「全澜脑科学-销售」知识库的全量目录模拟整理区。原知识库未移动、未删除、未改名；此处通过快捷方式和索引页预演新的组织方式。',
  '',
  '## 全量扫描概况',
  '',
  `- 总节点数：${records.length}`,
  `- 本次参与模拟整理：${usable.length}`,
  `- 类型分布：${Object.entries(typeCounts).map(([k, v]) => `${k} ${v}`).join('，')}`,
  '',
  '## 原顶层目录规模',
  '',
  ...Object.entries(topCounts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${k}：${v}`),
  '',
  '## 建议新目录',
  '',
  ...Array.from(groups.entries()).map(([category, items]) => `- ${category}：${items.length}`),
  '',
  '## 核心整理建议',
  '',
  '- 将“客户服务文档汇总”按产品线和年份拆分，否则 600+ 节点会长期压垮检索与维护。',
  '- 将“模板表单与合同”从客户项目中独立出来，形成唯一模板入口，避免销售误用过期模板。',
  '- 将“会议周报与复盘”按年份归档，当前周会记录不应和长期知识资产混在同一工作路径。',
  '- 将“售后技术支持”和“客户试用项目”分离：前者沉淀通用问题解法，后者记录客户个案。',
  '- 将“回收站/历史记录归档”迁出主工作路径，模拟区只保留快捷索引，后续人工确认后再处理原库。',
  '',
];

await insertMarkdown(root.obj_token, summaryLines.join('\n'));

const created = [];
let done = 0;

for (const [category, items] of groups) {
  const categoryNode = await createNode(targetSpaceId, {
    obj_type: 'docx',
    node_type: 'origin',
    parent_node_token: root.node_token,
    title: category,
  });

  if (!categoryNode?.node_token || !categoryNode?.obj_token) {
    throw new Error(`Cannot create category node ${category}: ${JSON.stringify(categoryNode)}`);
  }

  const indexMd = [
    `# ${category}`,
    '',
    `本页是「${category}」的模拟整理索引。侧边栏子节点为指向原知识库的快捷方式；下方保留完整原始路径索引，便于核对分类是否合理。`,
    '',
    '## 原始链接索引',
    '',
    ...items.map((item) => `- [${item.path}](${item.url})`),
  ].join('\n');
  await insertMarkdown(categoryNode.obj_token, indexMd);

  for (const item of items) {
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
    done += 1;
    if (done % 50 === 0) {
      await fs.writeFile('sales-full-simulation-result.json', JSON.stringify({ root, created }, null, 2), 'utf8');
      console.error(`created/attempted ${done}/${usable.length}`);
    }
    await sleep(batchDelayMs);
  }
}

await fs.writeFile('sales-full-simulation-result.json', JSON.stringify({ root, created }, null, 2), 'utf8');

console.log(JSON.stringify({
  root_title: rootTitle,
  root_url: root.url,
  root_node_token: root.node_token,
  total_source_nodes: records.length,
  shortcuts_attempted: usable.length,
  shortcuts_ok: created.filter((item) => item.shortcut_node_token).length,
  shortcuts_error: created.filter((item) => item.error).length,
}, null, 2));
