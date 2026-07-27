import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';

const query = process.argv.slice(2).join(' ').trim();
const maxResults = Number(process.env.FEISHU_KNOWLEDGE_CANDIDATES_MAX || 12);
const refreshIndex = process.env.FEISHU_REFRESH_INDEX_BEFORE_SEARCH !== 'false';
const indexRefreshTimeoutMs = Number(process.env.FEISHU_INDEX_REFRESH_TIMEOUT_MS || 120000);

function uniqueTerms(text) {
  const source = String(text || '').toLowerCase();
  const raw = String(text || '')
    .replace(/@_user_\d+/g, ' ')
    .match(/[A-Za-z0-9][A-Za-z0-9._-]*|[\u4e00-\u9fa5]{2,}/g) || [];
  const terms = new Set();
  for (const item of raw) {
    const term = item.toLowerCase();
    if (term.length >= 2) terms.add(term);
  }
  const aliases = {
    '64rs': ['64rs', 'rsc-64rs', 'rsc64rs', 'c64rs', 'c64-rs'],
    'c64rs': ['64rs', 'rsc-64rs', 'rsc64rs', 'c64rs', 'c64-rs'],
    'rsc64rs': ['64rs', 'rsc-64rs', 'rsc64rs', 'c64rs', 'c64-rs'],
    '报价': ['报价', '价格', '单价', '总价', '预算', '指导价', '建议报价', '拿货价', '中标价'],
    '价格': ['报价', '价格', '单价', '总价', '预算', '指导价', '建议报价', '拿货价', '中标价'],
    '竞品': ['竞品', '对比', '参数调研', '中标价格', '采购单位', '同类']
  };
  for (const term of [...terms]) {
    for (const alias of aliases[term] || []) terms.add(alias);
  }
  if (/报价|价格|多少钱|单价|总价|预算|指导价|建议报价|拿货价|中标价/.test(source)) {
    for (const alias of aliases['报价']) terms.add(alias);
  }
  if (/竞品|竞争|对比|相比|参数调研/.test(source)) {
    for (const alias of aliases['竞品']) terms.add(alias);
  }
  if (/(^|[^a-z0-9])(?:c?64[-_ ]?rs|rsc[-_ ]?64[-_ ]?rs)([^a-z0-9]|$)/i.test(source)) {
    for (const alias of aliases['64rs']) terms.add(alias);
  }
  return [...terms];
}

function lower(value) {
  return String(value || '').toLowerCase();
}

function scoreItem(item, terms, wantsPrice, wantsCompetitor) {
  const title = lower(item.title);
  const path = lower(item.path);
  const content = lower(item.content);
  let score = 0;
  for (const term of terms) {
    if (title.includes(term)) score += 18;
    if (path.includes(term)) score += 8;
    if (content.includes(term)) score += 3;
  }
  if (wantsPrice && /报价|价格|单价|总价|预算|指导价|建议报价|拿货价|中标价/.test(`${item.title} ${item.path}`)) score += 25;
  if (wantsCompetitor && /竞品|对比|参数调研|招投标|中标/.test(`${item.title} ${item.path} ${item.content || ''}`)) score += 25;
  if (/全澜产品报价|经销商报价|售前.*报价|招投标竞品参数调研|RSC-64RS产品相关参数|瑞沃德-\(RSC-64RS\)/.test(`${item.title} ${item.path}`)) score += 30;
  if (wantsPrice && item.title === '全澜产品报价') score += 60;
  if (wantsPrice && /全澜产品报价/.test(item.path)) score += 35;
  return score;
}

function snippet(content, terms) {
  const text = String(content || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const lowerText = text.toLowerCase();
  let hit = -1;
  for (const term of terms) {
    const idx = lowerText.indexOf(term);
    if (idx >= 0 && (hit < 0 || idx < hit)) hit = idx;
  }
  const start = Math.max(0, (hit < 0 ? 0 : hit) - 180);
  return text.slice(start, start + 900);
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function rebuildIndexIfPossible() {
  if (!refreshIndex) return Promise.resolve();
  return new Promise((resolve) => {
    const child = spawn('node', ['.\\build-accessible-wiki-index.mjs', 'accessible-wiki-index.json'], {
      cwd: process.cwd(),
      env: process.env,
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill();
      console.error(JSON.stringify({ event: 'candidate-index-refresh-timeout', timeout_ms: indexRefreshTimeoutMs }));
      resolve();
    }, indexRefreshTimeoutMs);
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', (err) => {
      clearTimeout(timer);
      console.error(JSON.stringify({ event: 'candidate-index-refresh-failed', error: err.message }));
      resolve();
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        console.error(JSON.stringify({ event: 'candidate-index-refresh-failed', code, error: stderr.slice(0, 1000) }));
      } else {
        console.error(JSON.stringify({ event: 'candidate-index-refreshed' }));
      }
      resolve();
    });
  });
}

function asRecords(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.records)) return data.records;
  if (data && Array.isArray(data.items)) return data.items;
  if (data && Array.isArray(data.nodes)) return data.nodes;
  return [];
}

await rebuildIndexIfPossible();

const terms = uniqueTerms(query);
const wantsPrice = /报价|价格|多少钱|单价|预算|指导价|拿货价|中标价/.test(query);
const wantsCompetitor = /竞品|竞争|对比|相比|参数调研/.test(query);

const index = await readJson('accessible-wiki-index.json', []);
const records = await readJson('sales-space-export/records.json', []);
const registrationRecords = await readJson('registration-quality-nodes.json', []);
const sourceItems = [];

function addItem(item, source) {
  if (!item || !item.title) return;
  sourceItems.push({
    source,
    title: item.title,
    path: item.path || '',
    url: item.url || '',
    node_token: item.node_token || '',
    obj_token: item.obj_token || '',
    obj_type: item.obj_type || '',
    content: item.content || item.summary || '',
  });
}

for (const item of asRecords(index)) addItem(item, 'accessible-wiki-index');
for (const item of asRecords(records)) addItem(item, 'sales-space-export');
for (const item of asRecords(registrationRecords)) addItem({
  ...item,
  space_name: item.space_name || '注册与质量',
  path: item.path ? `注册与质量 / ${item.path}` : '注册与质量',
}, 'registration-quality-nodes');

const seen = new Set();
const ranked = sourceItems
  .map((item) => ({ ...item, score: scoreItem(item, terms, wantsPrice, wantsCompetitor) }))
  .filter((item) => item.score > 0)
  .sort((a, b) => b.score - a.score)
  .filter((item) => {
    const key = item.url || item.node_token || `${item.title}\n${item.path}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  })
  .slice(0, maxResults)
  .map((item) => ({
    score: item.score,
    title: item.title,
    path: item.path,
    url: item.url,
    obj_type: item.obj_type,
    obj_token: item.obj_token,
    node_token: item.node_token,
    snippet: snippet(item.content, terms),
  }));

console.log(JSON.stringify({ query, terms, count: ranked.length, candidates: ranked }, null, 2));
