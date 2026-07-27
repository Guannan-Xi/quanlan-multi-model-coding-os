import 'dotenv/config';
import fs from 'node:fs/promises';
import { authed } from './feishu-auth.mjs';

const sourceFile = process.argv[2] || 'sales-space-nodes.json';
const targetSpaceId = process.argv[3] || '7631470206078110660';
const maxShortcuts = Number(process.argv[4] || 160);

function nowStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

function categoryFor(record) {
  const top = record.path.split(' / ')[0];
  if (top.includes('首页') || top.includes('CRM') || top.includes('系统')) return '00_入口与系统';
  if (top.includes('经销商')) return '10_经销商管理';
  if (top.includes('会议') || record.path.includes('周报') || record.path.includes('季度')) return '20_销售会议与周报';
  if (top.includes('模板')) return '30_销售模板与表单';
  if (top.includes('客户服务') || record.path.includes('试用') || record.path.includes('需求') || record.path.includes('问题反馈')) return '40_客户服务与试用项目';
  return '90_待归类';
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
const usable = records.filter((record) => record.node_token && record.obj_type);
const selected = usable.slice(0, maxShortcuts);

const rootTitle = `全澜脑科学-销售 模拟整理 ${nowStamp()}`;
const root = await createNode(targetSpaceId, {
  obj_type: 'docx',
  node_type: 'origin',
  title: rootTitle,
});

if (!root?.node_token || !root?.obj_token) {
  throw new Error(`Cannot create root simulation node: ${JSON.stringify(root)}`);
}

const groups = new Map();
for (const record of selected) {
  const category = categoryFor(record);
  if (!groups.has(category)) groups.set(category, []);
  groups.get(category).push(record);
}

const summaryLines = [
  `# ${rootTitle}`,
  '',
  '这是对「全澜脑科学-销售」知识库的模拟整理区。原知识库未被移动、删除或改写；此处通过快捷方式和索引页预演新的目录组织。',
  '',
  '## 建议目录',
  '',
  '- 00_入口与系统：主页、CRM、经销商系统等高频入口。',
  '- 10_经销商管理：经销商清单、合作协议、代理素材、经销商拜访和服务文档。',
  '- 20_销售会议与周报：周会、季度会、历史周报、会议模板。',
  '- 30_销售模板与表单：报价单、试用协议、合同、出库单、故障返回表等模板。',
  '- 40_客户服务与试用项目：客户需求、试用项目、问题反馈、服务报告、产品系列客户汇总。',
  '- 90_待归类：暂未清晰归入上述目录的材料。',
  '',
  '## 整理原则',
  '',
  '- 原库不动，先用快捷方式模拟新目录。',
  '- 客户项目按「年份 / 产品线 / 客户或课题组」收敛。',
  '- 模板与历史记录分离，避免一线销售在模板区看到过期材料。',
  '- 「回收站」「历史记录」类内容单独归档，不放在主工作路径。',
  '',
  '## 本次模拟范围',
  '',
  `- 已读取目录节点：${records.length}`,
  `- 本次创建快捷方式：${selected.length}`,
  '',
];

for (const [category, items] of groups) {
  summaryLines.push(`### ${category}`);
  summaryLines.push(`- 快捷方式数量：${items.length}`);
}

await insertMarkdown(root.obj_token, summaryLines.join('\n'));

const created = [];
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
    `本页是「${category}」的模拟整理索引，下面的侧边栏子节点为指向原知识库的快捷方式。`,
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
        title: item.title,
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
  }
}

await fs.writeFile('sales-simulation-result.json', JSON.stringify({
  root,
  created,
}, null, 2), 'utf8');

console.log(JSON.stringify({
  root_title: rootTitle,
  root_url: root.url,
  root_node_token: root.node_token,
  target_space_id: targetSpaceId,
  shortcuts_attempted: selected.length,
  shortcuts_ok: created.filter((item) => item.shortcut_node_token).length,
  shortcuts_error: created.filter((item) => item.error).length,
}, null, 2));
