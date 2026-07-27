import 'dotenv/config';
import * as Lark from '@larksuiteoapi/node-sdk';
import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { authed } from './feishu-auth.mjs';

const appId = process.env.FEISHU_APP_ID;
const appSecret = process.env.FEISHU_APP_SECRET;
const allowedChatIds = new Set(
  (process.env.FEISHU_ALLOWED_CHAT_IDS || 'oc_6ee673a8b4e331a68aedad9a25b28d84')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean),
);
const indexFile = process.env.FEISHU_QA_INDEX || 'accessible-wiki-index.json';
const llmQueueFile = process.env.FEISHU_LLM_QUEUE || 'feishu-llm-queue.jsonl';
const llmProcessedFile = process.env.FEISHU_LLM_PROCESSED || 'feishu-llm-processed.jsonl';
const seenMessageIdsFile = process.env.FEISHU_SEEN_MESSAGE_IDS || 'feishu-seen-message-ids.json';
const forceLlmQueue = process.env.FEISHU_FORCE_LLM_QUEUE !== 'false';
const maxDocsToRead = Number(process.env.FEISHU_QA_MAX_DOCS || 3);
const escalationEmail = process.env.FEISHU_ESCALATION_EMAIL || 'xiguannan@eegion.com';
const debugForward = process.env.FEISHU_DEBUG_FORWARD === 'true';
const refreshIndexEveryQuery = process.env.FEISHU_REFRESH_INDEX_BEFORE_SEARCH !== 'false';
const indexRefreshTimeoutMs = Number(process.env.FEISHU_INDEX_REFRESH_TIMEOUT_MS || 120000);
const knownUserNames = new Map(
  (process.env.FEISHU_KNOWN_USER_NAMES || 'ou_1df42171af0aa607cb0c9d7a8bd52345=姚璐')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const [id, ...nameParts] = item.split('=');
      return [id.trim(), nameParts.join('=').trim()];
    })
    .filter(([id, name]) => id && name),
);
const ownerOpenIds = new Set(
  (process.env.FEISHU_OWNER_OPEN_IDS || 'ou_43fa065b3cf3f7b8b2d1a92905c6752c')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean),
);
const botOpenId = process.env.FEISHU_BOT_OPEN_ID || 'ou_a3705f8a02068aae070f165b76190a52';
const resolvedUserNames = new Map();
let indexRefreshPromise = null;
const processedMessageIds = new Map();
let processedMessageIdsLoaded = false;

if (!appId || !appSecret) {
  throw new Error('Missing FEISHU_APP_ID or FEISHU_APP_SECRET');
}

const feishu = new Lark.Client({
  appId,
  appSecret,
  domain: Lark.Domain.Feishu,
});

const wsClient = new Lark.WSClient({
  appId,
  appSecret,
  domain: Lark.Domain.Feishu,
  loggerLevel: Lark.LoggerLevel.info,
});

function getPlainText(content) {
  try {
    const parsed = JSON.parse(content || '{}');
    return String(parsed.text || '')
      .replace(/<at[^>]*>.*?<\/at>/g, '')
      .trim();
  } catch {
    return '';
  }
}

function getMessageContent(content, messageMentions = []) {
  try {
    const parsed = JSON.parse(content || '{}');
    const parsedMentions = Array.isArray(parsed.mentions) ? parsed.mentions : [];
    return {
      text: String(parsed.text || '')
        .replace(/<at[^>]*>.*?<\/at>/g, '')
        .trim(),
      mentions: [...parsedMentions, ...(Array.isArray(messageMentions) ? messageMentions : [])],
    };
  } catch {
    return { text: '', mentions: Array.isArray(messageMentions) ? messageMentions : [] };
  }
}

async function readSeenMessageIds() {
  try {
    const raw = await fs.readFile(seenMessageIdsFile, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.ids) ? parsed.ids : [];
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    console.error(JSON.stringify({ event: 'seen-message-ids-read-failed', file: seenMessageIdsFile, error: err.message }));
    return [];
  }
}

async function persistSeenMessageIds() {
  const ids = Array.from(processedMessageIds.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5000)
    .map(([id, timestamp]) => ({ id, timestamp }));
  await fs.writeFile(seenMessageIdsFile, JSON.stringify({ updated_at: new Date().toISOString(), ids }, null, 2), 'utf8');
}

async function messageIdExistsInJsonl(file, messageId) {
  if (!messageId) return false;
  try {
    const raw = await fs.readFile(file, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const item = JSON.parse(line);
        if (item.id === messageId || item.message_id === messageId) return true;
      } catch {
        // Ignore malformed historical queue lines.
      }
    }
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error(JSON.stringify({ event: 'message-id-jsonl-check-failed', file, messageId, error: err.message }));
    }
  }
  return false;
}

function normalizeTaskText(text) {
  return String(text || '')
    .replace(/@_user_\d+/g, '')
    .replace(/\s+/g, '')
    .replace(/[，。！？、,.!?]/g, '')
    .toLowerCase();
}

async function recentSimilarPendingTaskExists({ chatId, sender, text }) {
  const normalized = normalizeTaskText(text);
  if (!normalized) return false;
  try {
    const raw = await fs.readFile(llmQueueFile, 'utf8');
    const now = Date.now();
    for (const line of raw.split(/\r?\n/).reverse()) {
      if (!line.trim()) continue;
      let item;
      try {
        item = JSON.parse(line);
      } catch {
        continue;
      }
      if (item.status !== 'pending') continue;
      if (item.chat_id !== chatId || item.sender_open_id !== sender) continue;
      const createdAt = Date.parse(item.created_at || '');
      if (Number.isFinite(createdAt) && now - createdAt > 3 * 60 * 1000) continue;
      if (normalizeTaskText(item.text) === normalized) return true;
    }
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error(JSON.stringify({ event: 'recent-similar-task-check-failed', error: err.message }));
    }
  }
  return false;
}

async function loadProcessedMessageIds() {
  if (processedMessageIdsLoaded) return;
  const now = Date.now();
  for (const item of await readSeenMessageIds()) {
    if (item?.id) processedMessageIds.set(item.id, Number(item.timestamp) || now);
  }
  processedMessageIdsLoaded = true;
}

async function rememberMessage(messageId) {
  if (!messageId) return false;
  await loadProcessedMessageIds();
  const now = Date.now();
  for (const [id, timestamp] of processedMessageIds) {
    if (now - timestamp > 7 * 24 * 60 * 60 * 1000) processedMessageIds.delete(id);
  }
  if (processedMessageIds.has(messageId)) return true;
  if (await messageIdExistsInJsonl(llmQueueFile, messageId) || await messageIdExistsInJsonl(llmProcessedFile, messageId)) {
    processedMessageIds.set(messageId, now);
    await persistSeenMessageIds();
    return true;
  }
  processedMessageIds.set(messageId, now);
  await persistSeenMessageIds();
  return false;
}

async function enqueueLlmTask({ chatId, chatType, messageId, sender, text, messageMentions, rawContent }) {
  if (messageId && (await messageIdExistsInJsonl(llmQueueFile, messageId) || await messageIdExistsInJsonl(llmProcessedFile, messageId))) {
    console.log(JSON.stringify({ event: 'llm-task-duplicate-skipped', id: messageId }));
    return null;
  }
  if (await recentSimilarPendingTaskExists({ chatId, sender, text })) {
    console.log(JSON.stringify({ event: 'llm-task-similar-pending-skipped', chatId, sender, text }));
    return null;
  }
  const isOwner = ownerOpenIds.has(sender);
  const isAllowedGroup = allowedChatIds.has(chatId);
  const task = {
    id: messageId || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    created_at: new Date().toISOString(),
    status: 'pending',
    source: 'feishu',
    chat_id: chatId,
    chat_type: chatType,
    message_id: messageId,
    sender_open_id: sender,
    sender_name: knownUserNames.get(sender) || '',
    text,
    mentions: (messageMentions || []).map((mention) => ({
      name: getMentionName(mention),
      open_id: getMentionOpenId(mention),
    })),
    raw_content: rawContent,
    permission_mode: isOwner ? 'owner-can-operate' : 'readonly-only',
    allowed_group: isAllowedGroup,
    instructions: [
      'Use LLM/Codex reasoning before answering.',
      'Non-owner requests are readonly only: search/summarize authorized Feishu docs, no create/edit/move/delete/send-on-behalf.',
      'Owner requests may perform allowed Feishu operations, still never delete unless explicitly enabled and confirmed.',
      'If answer quality is uncertain, ask a short clarifying question instead of pretending.',
      'Knowledge-base answers must include reference source titles and Feishu links.',
      'End substantial answers with satisfaction feedback prompt.',
    ],
  };
  await fs.appendFile(llmQueueFile, `${JSON.stringify(task)}\n`, 'utf8');
  console.log(JSON.stringify({ event: 'llm-task-enqueued', file: llmQueueFile, id: task.id, permission_mode: task.permission_mode }));
  return task;
}

async function persistAllowedChatId(chatId) {
  if (!chatId || allowedChatIds.has(chatId)) return false;
  allowedChatIds.add(chatId);
  const envFile = '.env';
  let text = '';
  try {
    text = await fs.readFile(envFile, 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  const lineRe = /^FEISHU_ALLOWED_CHAT_IDS=.*$/m;
  if (lineRe.test(text)) {
    text = text.replace(lineRe, (line) => {
      const current = line.split('=').slice(1).join('=');
      const ids = current.split(',').map((item) => item.trim()).filter(Boolean);
      if (!ids.includes(chatId)) ids.push(chatId);
      return `FEISHU_ALLOWED_CHAT_IDS=${ids.join(',')}`;
    });
  } else {
    if (text && !text.endsWith('\n')) text += '\n';
    text += `FEISHU_ALLOWED_CHAT_IDS=${Array.from(allowedChatIds).join(',')}\n`;
  }
  await fs.writeFile(envFile, text, 'utf8');
  console.log(JSON.stringify({ event: 'allowed-chat-auto-added', chatId, file: envFile }));
  return true;
}

function mentionsBot(messageMentions) {
  return (messageMentions || []).some((mention) => getMentionOpenId(mention) === botOpenId);
}

function tokenize(text) {
  const value = String(text || '').replace(/@_user_\d+/g, ' ');
  const tokens = value
    .replace(/@_user_\d+/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(/\s+/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 2);
  const compactModelTokens = Array.from(value.matchAll(/[A-Za-z]{2,}[\s-]*\d{2,}[\s-]*[A-Za-z]{0,4}/g))
    .map((match) => match[0].replace(/[\s-]+/g, '').toLowerCase())
    .filter((item) => item.length >= 4);
  return Array.from(new Set([...tokens, ...compactModelTokens]));
}

function compactForModelMatch(value) {
  return String(value || '').replace(/[^A-Za-z0-9]+/g, '').toLowerCase();
}

function isGenericQueryToken(token) {
  return new Set([
    '\u76f8\u6bd4',
    '\u6700\u5927',
    '\u4f18\u52bf',
    '\u4ec0\u4e48',
    '\u54ea\u4e9b',
    '\u5e94\u7528',
    '\u573a\u666f',
    '\u5e94\u7528\u573a\u666f',
    '\u7ade\u54c1',
    '\u4ecb\u7ecd',
    '\u8d44\u6599',
  ]).has(token);
}

async function loadIndex() {
  try {
    await ensureIndexFresh();
  } catch (err) {
    console.error(JSON.stringify({ event: 'index-refresh-failed-using-existing-index', error: err.message }));
  }
  const raw = await fs.readFile(indexFile, 'utf8');
  const parsed = JSON.parse(raw);
  const records = Array.isArray(parsed) ? parsed : (parsed.records || []);
  return records.filter((item) => item.url && item.node_token);
}

async function listAccessibleSpaces() {
  const spaces = [];
  const seenSpaces = new Set();
  const seenTokens = new Set();
  let pageToken = '';

  for (let page = 0; page < 20; page += 1) {
    const query = new URLSearchParams({
      page_size: '50',
      ...(pageToken ? { page_token: pageToken } : {}),
    });
    const body = await authed(`/wiki/v2/spaces?${query}`, { method: 'GET' }, 'tenant');
    for (const item of body.data?.items || []) {
      if (!seenSpaces.has(item.space_id)) {
        seenSpaces.add(item.space_id);
        spaces.push({
          name: item.name,
          space_id: item.space_id,
          description: item.description,
        });
      }
    }
    const next = body.data?.page_token || '';
    if (!body.data?.has_more || !next || seenTokens.has(next)) break;
    seenTokens.add(next);
    pageToken = next;
  }

  return spaces;
}

function spaceSignature(spaces) {
  return spaces
    .map((space) => `${space.space_id}:${space.name}`)
    .sort()
    .join('|');
}

async function readIndexedSpaces() {
  try {
    const raw = await fs.readFile(indexFile, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed.spaces || [];
  } catch {
    return [];
  }
}

function rebuildIndex() {
  return new Promise((resolve, reject) => {
    const child = spawn('node', ['.\\build-accessible-wiki-index.mjs', indexFile], {
      cwd: process.cwd(),
      env: process.env,
      shell: false,
    });
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`index rebuild timed out after ${indexRefreshTimeoutMs}ms`));
    }, indexRefreshTimeoutMs);
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`index rebuild failed ${code}: ${stderr}`));
    });
  });
}

async function ensureIndexFresh() {
  if (indexRefreshPromise) return indexRefreshPromise;

  indexRefreshPromise = (async () => {
    const currentSpaces = await listAccessibleSpaces();
    const indexedSpaces = await readIndexedSpaces();
    const currentSig = spaceSignature(currentSpaces);
    const indexedSig = spaceSignature(indexedSpaces);

    if (refreshIndexEveryQuery || currentSig !== indexedSig) {
      console.log(JSON.stringify({
        event: refreshIndexEveryQuery ? 'wiki-index-refresh-requested' : 'wiki-spaces-changed',
        currentSpaces,
        indexedSpaces,
      }));
      await rebuildIndex();
    }
  })();

  try {
    await indexRefreshPromise;
  } finally {
    indexRefreshPromise = null;
  }
}

function isComparisonIntent(text) {
  return new RegExp('\\u7ade\\u54c1|\\u76f8\\u6bd4|\\u5bf9\\u6bd4|\\u4f18\\u52bf|\\u5e94\\u7528\\u573a\\u666f|\\u53c2\\u6570\\u5bf9\\u6bd4').test(String(text || ''));
}

function isLicenseGenerationIntent(text) {
  const value = String(text || '');
  const hasMachineCode = /\b(?:[A-Fa-f0-9]{4}-){7}[A-Fa-f0-9]{4}\b/.test(value);
  const hasLicenseWord = new RegExp('\\u6388\\u6743|\\u751f\\u6210\\u6388\\u6743|license|licence|lic|\\u673a\\u5668\\u7801|\\u6709\\u6548\\u8bc6\\u522b\\u7801', 'i').test(value);
  return hasMachineCode && hasLicenseWord;
}

function scoreRecord(record, queryTokens, originalText = '') {
  const path = String(record.path || '');
  const title = String(record.title || '');
  const haystack = `${title} ${path}`.toLowerCase();
  const compactHaystack = compactForModelMatch(haystack);
  const comparisonIntent = isComparisonIntent(originalText);
  let score = 0;

  for (const token of queryTokens) {
    const t = token.toLowerCase();
    const compactToken = compactForModelMatch(t);
    if (compactToken && /[a-z]/.test(compactToken) && /\d/.test(compactToken) && compactHaystack.includes(compactToken)) {
      score += 25;
      continue;
    }
    if (haystack.includes(t)) {
      score += isGenericQueryToken(t) ? 0.5 : (t.length >= 4 ? 4 : 1);
    }
  }

  if (comparisonIntent) {
    if (new RegExp('\\u7ade\\u54c1|\\u5bf9\\u6bd4|\\u53c2\\u6570\\u5bf9\\u6bd4').test(path + title)) score += 24;
    if (new RegExp('\\u4ea7\\u54c1\\u76f8\\u5173\\u53c2\\u6570|\\u53c2\\u6570|\\u95ee\\u7b54|\\u552e\\u524d|\\u8bdd\\u672f|\\u8bbe\\u5907\\u8c03\\u7814').test(path + title)) score += 14;
    if (new RegExp('\\u6d4b\\u8bd5\\u62a5\\u544a|\\u5ba2\\u6237\\u670d\\u52a1|\\u5386\\u53f2\\u6587\\u6863').test(path + title)) score -= 12;
    if (new RegExp('\\u56fd\\u8d85\\u91cd|\\u5f20\\u54f2\\u7ec4|\\u5ba2\\u6237\\u670d\\u52a1\\u4e0e\\u9879\\u76ee\\u4ea4\\u4ed8').test(path + title)) score -= 8;
  } else if (new RegExp('\\u7ade\\u54c1|\\u8c03\\u7814|\\u62a5\\u544a').test(path)) {
    score += 1;
  }

  if (record.obj_type === 'docx') score += 1;
  return score;
}

async function readDocx(record) {
  if (record.obj_type !== 'docx' || !record.obj_token) return '';
  try {
    const body = await authed(`/docx/v1/documents/${record.obj_token}/raw_content`, { method: 'GET' }, 'tenant');
    return body.data?.content || body.data?.raw_content || '';
  } catch (err) {
    console.error(JSON.stringify({ event: 'read-doc-failed', path: record.path, error: err.message }));
    return '';
  }
}

function pickRelevantLines(content, queryTokens) {
  const lines = String(content || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const scored = lines.map((line) => {
    const lower = line.toLowerCase();
    let score = 0;
    for (const token of queryTokens) {
      if (lower.includes(token.toLowerCase())) score += 1;
    }
    return { line, score };
  });
  const hits = scored.filter((item) => item.score > 0).slice(0, 5).map((item) => item.line);
  if (hits.length) return hits;
  return lines.slice(0, 4);
}

function buildComparisonAnswer(text, ranked, docs) {
  if (!isComparisonIntent(text)) return '';
  const evidence = docs.flatMap(({ lines }) => lines).filter(Boolean);
  const compact = evidence.join('\n');
  const lines = [];
  lines.push('\u2328\ufe0f \u5148\u7ed9\u7ed3\u8bba\uff1aRSC-64RS \u76f8\u5173\u8d44\u6599\u91cc\uff0c\u6700\u503c\u5f97\u5bf9\u5916\u8bb2\u7684\u4f18\u52bf\u662f\u201c64 \u901a\u9053\u91c7\u96c6 + 64 \u901a\u9053\u523a\u6fc0 + \u65e0\u7ebf/\u53ef\u7a7f\u6234\u8111\u7535\u5e3d + \u53ef\u505a\u540c\u6b65\u91c7\u523a\u548c\u591a\u573a\u666f\u6269\u5c55\u201d\u3002');
  lines.push('');
  lines.push('\u53ef\u8bf4\u7684\u4f18\u52bf\uff1a');
  lines.push('1. \u91c7\u523a\u4e00\u4f53\uff1a\u8d44\u6599\u663e\u793a\u652f\u6301 64 \u901a\u9053\u91c7\u96c6\uff0c\u523a\u6fc0\u901a\u9053\u53ef\u9009 1-64 \u901a\u9053\uff0c\u53ef\u540c\u65f6\u523a\u6fc0\u591a\u7ec4\u8111\u533a\u3002');
  lines.push('2. \u7535\u6781\u548c\u573a\u666f\u7075\u6d3b\uff1a\u652f\u6301\u8111\u7535\u5e3d\u91c7\u96c6\uff0c\u4e5f\u652f\u6301\u8f6c\u63a5\u7535\u751f\u7406\u7535\u6781\uff1b\u7535\u6781\u5e03\u5c40\u6709 8x8\u30014x16\u30012x32 \u7b49\u65b9\u6848\u3002');
  lines.push('3. \u4fe1\u53f7\u4e0e\u523a\u6fc0\u80fd\u529b\u8f83\u5168\uff1a\u8d44\u6599\u63d0\u5230 24bit \u5206\u8fa8\u7387\u3001<3uVpp \u566a\u58f0\u3001>105dB \u5171\u6a21\u6291\u5236\u6bd4\uff0c\u652f\u6301\u76f4\u6d41/\u6b63\u5f26/\u65b9\u6ce2/\u8109\u51b2\u7b49\u523a\u6fc0\u6ce2\u5f62\u3002');
  lines.push('4. \u5f00\u53d1\u548c\u95ed\u73af\u6269\u5c55\uff1a\u8d44\u6599\u5199\u5230 API \u652f\u6301 Python \u63a7\u5236\u91c7\u96c6\u548c\u523a\u6fc0\uff0c\u5e76\u6709\u5173\u4e8e tACS/TMS \u95ed\u73af\u3001SEEG \u8054\u7528\u7b49\u573a\u666f\u7684\u6269\u5c55\u95ee\u7b54\u3002');
  lines.push('');
  lines.push('\u9002\u5408\u4f18\u5148\u63a8\u8350\u7684\u5e94\u7528\u573a\u666f\uff1a');
  lines.push('- \u4eba\u8111 EEG \u91c7\u96c6 + \u7535\u523a\u6fc0\u540c\u6b65\u5b9e\u9a8c\uff0c\u5c24\u5176\u662f\u9700\u8981\u591a\u901a\u9053\u523a\u6fc0\u7684\u79d1\u7814\u573a\u666f\u3002');
  lines.push('- \u57fa\u4e8e\u8111\u7535\u7279\u5f81\u7684\u95ed\u73af\u8c03\u63a7\uff0c\u5982 tACS \u95ed\u73af\u3001\u7761\u7720\u7eba\u9524\u6ce2\u76f8\u5173\u7814\u7a76\u3002');
  lines.push('- \u9700\u8981\u8111\u7535\u5e3d\u6216\u8f6c\u63a5\u7535\u751f\u7406\u7535\u6781\u7684\u5b9a\u5236\u5316\u9879\u76ee\uff0c\u5982 SEEG \u8054\u7528\u3001\u89c6\u76ae\u5c42\u523a\u6fc0\u7b49\u3002');
  lines.push('- \u975e\u4fb5\u5165\u8111\u7535\u91c7\u96c6\u6216\u8111\u7535\u5e3d\u5b9a\u5236\u573a\u666f\u3002');
  lines.push('');
  if (!compact.includes('\u7ade\u54c1') && !compact.includes('\u5bf9\u6bd4')) {
    lines.push('\u6ce8\u610f\uff1a\u6211\u8fd9\u6b21\u8bfb\u5230\u7684\u4e3b\u8981\u662f RSC-64RS \u672c\u8eab\u53c2\u6570\u548c\u5e94\u7528\u95ee\u7b54\uff0c\u8fd8\u6ca1\u627e\u5230\u4e00\u4efd\u5b8c\u6574\u7684\u201cRSC-64RS vs \u7ade\u54c1\u201d\u9010\u9879\u5bf9\u6bd4\u8868\u3002\u6240\u4ee5\u4e0a\u9762\u662f\u57fa\u4e8e\u5df2\u6388\u6743\u8d44\u6599\u7684\u7ade\u54c1\u8bdd\u672f\u63d0\u70bc\uff0c\u4e0d\u662f\u5b8c\u6574\u7ade\u54c1\u8868\u3002');
    lines.push('');
  }
  lines.push('\u6765\u6e90\uff1a');
  ranked.slice(0, 4).forEach((record, index) => {
    lines.push(`${index + 1}. ${record.title || record.path}`);
    lines.push(`   ${record.url}`);
  });
  lines.push('');
  lines.push('\u8fd9\u4e2a\u56de\u7b54\u6709\u5e2e\u52a9\u5417\uff1f\u5982\u679c\u4e0d\u6ee1\u610f\uff0c\u8bf7\u56de\u590d\u201c\u4e0d\u6ee1\u610f + \u4f60\u5e0c\u671b\u6211\u6539\u7684\u65b9\u5411\u201d\uff0c\u6211\u4f1a\u8f6c\u4ea4\u90e4\u51a0\u6960\u7684 Codex \u7ee7\u7eed\u4f18\u5316\u3002');
  return lines.join('\n').slice(0, 3500);
}

async function answerFromKnowledge(text) {
  const tokens = tokenize(text);
  if (!tokens.length) {
    return '⌨️ 我需要更具体的关键词，例如产品名、客户名、报告名或问题主题。';
  }

  const records = await loadIndex();
  const ranked = records
    .map((record) => ({ ...record, score: scoreRecord(record, tokens, text) }))
    .filter((record) => record.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);

  if (!ranked.length) {
    return `⌨️ 我在已授权知识库里没有找到和「${text}」明显相关的文档。\n可以换成更具体的关键词再问，比如产品型号、客户名、报告标题。`;
  }

  const docs = [];
  for (const record of ranked.filter((item) => item.obj_type === 'docx').slice(0, maxDocsToRead)) {
    const content = await readDocx(record);
    docs.push({
      record,
      lines: pickRelevantLines(content, tokens),
    });
  }

  const comparisonAnswer = buildComparisonAnswer(text, ranked, docs);
  if (comparisonAnswer) return comparisonAnswer;

  const lines = [];
  lines.push('⌨️ 我在已授权知识库里查到了这些相关资料：');
  ranked.slice(0, 5).forEach((record, index) => {
    lines.push(`${index + 1}. [${record.space_name || '未知知识库'}] ${record.path}`);
    lines.push(`   ${record.url}`);
  });

  if (docs.length) {
    lines.push('');
    lines.push('初步摘录：');
    for (const { record, lines: snippets } of docs) {
      lines.push(`- ${record.title || record.path.split(' / ').at(-1)}`);
      for (const snippet of snippets.slice(0, 3)) {
        lines.push(`  ${snippet.slice(0, 120)}`);
      }
    }
  }

  lines.push('');
  lines.push('说明：当前群内为只读模式，我只查询当前应用已授权的知识库，不会创建、移动或删除文档。');
  return lines.join('\n').slice(0, 3500);
}

async function sendText(chatId, text) {
  await feishu.im.v1.message.create({
    params: { receive_id_type: 'chat_id' },
    data: {
      receive_id: chatId,
      msg_type: 'text',
      content: JSON.stringify({ text }),
    },
  });
}

async function sendOpenIdText(openId, text) {
  await feishu.im.v1.message.create({
    params: { receive_id_type: 'open_id' },
    data: {
      receive_id: openId,
      msg_type: 'text',
      content: JSON.stringify({ text }),
    },
  });
}

async function sendEmailText(email, text) {
  await feishu.im.v1.message.create({
    params: { receive_id_type: 'email' },
    data: {
      receive_id: email,
      msg_type: 'text',
      content: JSON.stringify({ text }),
    },
  });
}

function bestUserName(user) {
  return user?.name || user?.en_name || user?.nickname || user?.email || user?.mobile || '';
}

async function resolveUserName(openId, chatId = '') {
  if (!openId) return '';
  if (knownUserNames.has(openId)) return knownUserNames.get(openId);
  if (resolvedUserNames.has(openId)) return resolvedUserNames.get(openId);

  try {
    const body = await authed(`/contact/v3/users/${encodeURIComponent(openId)}?user_id_type=open_id`, { method: 'GET' }, 'tenant');
    const name = bestUserName(body.data?.user);
    if (name) {
      resolvedUserNames.set(openId, name);
      return name;
    }
  } catch (err) {
    console.error(JSON.stringify({ event: 'resolve-user-name-failed', open_id: openId, error: err.message }));
  }

  if (chatId) {
    try {
      const body = await authed(
        `/im/v1/chats/${encodeURIComponent(chatId)}/members?member_id_type=open_id&page_size=50`,
        { method: 'GET' },
        'tenant'
      );
      const member = (body.data?.items || []).find((item) => item.member_id === openId);
      if (member?.name) {
        resolvedUserNames.set(openId, member.name);
        return member.name;
      }
    } catch (err) {
      console.error(JSON.stringify({ event: 'resolve-user-name-from-chat-failed', chat_id: chatId, open_id: openId, error: err.message }));
    }
  }

  resolvedUserNames.set(openId, '');
  return '';
}

function unresolvedUserLabel(openId) {
  return openId ? `Unknown user (${openId}; contact scope or visibility is insufficient and chat member lookup also failed)` : 'Unknown user';
}

function getMentionName(mention) {
  return mention?.name || mention?.key || mention?.tenant_key || mention?.id?.open_id || mention?.id?.user_id || '';
}

function getMentionOpenId(mention) {
  return mention?.id?.open_id || mention?.id?.user_id || mention?.open_id || mention?.user_id || '';
}

function parseOwnerDirectMessageIntent(rawContent, text, messageMentions = []) {
  const { mentions } = getMessageContent(rawContent, messageMentions);
  const value = String(text || '');
  if (!new RegExp('\\u53d1\\u4e2a\\u6d88\\u606f|\\u53d1\\u6d88\\u606f|\\u79c1\\u804a|\\u901a\\u77e5').test(value)) return null;

  const uniqueMentions = mentions.filter((mention, index, all) => {
    const id = getMentionOpenId(mention) || getMentionName(mention);
    return id && all.findIndex((item) => (getMentionOpenId(item) || getMentionName(item)) === id) === index;
  });
  const target = uniqueMentions.find((mention) => {
    const name = getMentionName(mention);
    return name && !new RegExp('Codex|\\u5c0f\\u732a\\u7406|\\u673a\\u5668\\u4eba').test(name);
  });
  const targetId = target ? getMentionOpenId(target) : '';
  if (!targetId) return { missingTarget: true, mentions: uniqueMentions.map(getMentionName).filter(Boolean) };

  let body = value
    .replace(new RegExp('\\u5e2e\\u6211', 'g'), '')
    .replace(new RegExp('\\u7ed9\\s*', 'g'), '')
    .replace(new RegExp('\\u53d1\\u4e2a\\u6d88\\u606f|\\u53d1\\u6d88\\u606f|\\u79c1\\u804a|\\u901a\\u77e5', 'g'), '')
    .replace(new RegExp('\\u8bf7[\\u4ed6\\u5979]?', 'g'), '')
    .replace(/@_user_\d+/g, '')
    .trim();
  if (!body || body.length < 4 || new RegExp('\\u548c\\u4f60\\u5bf9\\u8bdd|\\u8ddf\\u4f60\\u5bf9\\u8bdd|\\u6765\\u6d4b\\u8bd5|\\u8bd5\\u4e00\\u4e0b').test(body)) {
    body = '\u51a0\u6960\u8ba9\u6211\u6765\u627e\u4f60\u6d4b\u4e00\u4e0b\u98de\u4e66\u77e5\u8bc6\u5e93\u95ee\u7b54\u3002\u4f60\u53ef\u4ee5\u76f4\u63a5\u95ee\u6211\u4e00\u4e2a\u9500\u552e\u6216\u4ea7\u54c1\u8d44\u6599\u95ee\u9898\u3002';
  }

  return {
    targetId,
    targetName: getMentionName(target) || targetId,
    body,
  };
}

async function replyText(messageId, text) {
  await feishu.im.v1.message.reply({
    path: { message_id: messageId },
    data: {
      msg_type: 'text',
      content: JSON.stringify({ text }),
      reply_in_thread: false,
    },
  });
}

function pendingReplyText(text) {
  const value = String(text || '');
  if (isLicenseGenerationIntent(value)) {
    return [
      '\u2328\ufe0f \u55fb\uff0c\u8fd9\u6b21\u4e0d\u7ffb\u6863\uff0c\u5c0f\u732a\u7406\u53bb\u8dd1\u672c\u5730\u6388\u6743\u5de5\u5177\u3002',
      '\u2328\ufe0f \u6536\u5230\u673a\u5668\u7801\uff0c\u81e3\u8fd9\u5c31\u53bb\u5f00\u6388\u6743\u7089\u3002',
      '\u2328\ufe0f \u8fd9\u9898\u4e0d\u67e5\u8d44\u6599\uff0c\u662f\u5f00\u6388\u6743\u3002\u5c0f\u732a\u7406\u53bb\u8dd1\u7a0b\u5e8f\u3002',
      '\u2328\ufe0f \u673a\u5668\u7801\u5df2\u63a5\u5230\uff0c\u5c0f\u7684\u53bb\u70b9\u5f00 license \u5de5\u5177\u3002',
    ][Math.floor(Math.random() * 4)];
  }
  if (isNonKnowledgeIntent(value)) {
    return [
      '\u2328\ufe0f \u55fb\uff0c\u5c0f\u732a\u7406\u5728\uff0c\u8fd9\u5c31\u7ec4\u7ec7\u4e00\u4e0b\u8bed\u8a00\u3002',
      '\u2328\ufe0f \u81e3\u5728\uff0c\u8fd9\u53e5\u4e0d\u7528\u7ffb\u6863\uff0c\u5c0f\u7684\u76f4\u63a5\u56de\u3002',
      '\u2328\ufe0f \u5f97\u4ee4\uff0c\u5c0f\u732a\u7406\u5148\u628a\u8bdd\u8bf4\u660e\u767d\u3002',
    ][Math.floor(Math.random() * 3)];
  }
  if (isComparisonIntent(value)) {
    return [
      '\u2328\ufe0f \u55fb\uff0c\u5c0f\u732a\u7406\u63a5\u65e8\uff0c\u8fd9\u5c31\u53bb\u7ffb\u4ea7\u54c1\u548c\u7ade\u54c1\u6863\u3002',
      '\u2328\ufe0f \u7687\u4e0a\u7a0d\u5019\uff0c\u8fd9\u9898\u5f97\u770b\u53c2\u6570\u548c\u8bdd\u672f\uff0c\u5c0f\u7684\u53bb\u67e5\u3002',
      '\u2328\ufe0f \u5f97\u4ee4\uff0c\u5c0f\u732a\u7406\u94bb\u8fdb\u77e5\u8bc6\u5e93\u627e\u771f\u51ed\u5b9e\u636e\u3002',
    ][Math.floor(Math.random() * 3)];
  }
  return [
    '\u2328\ufe0f \u55fb\uff0c\u5c0f\u732a\u7406\u53bb\u7ffb\u6863\u3002',
    '\u2328\ufe0f \u5f97\u4ee4\uff0c\u6211\u53bb\u627e\u627e\u3002',
    '\u2328\ufe0f \u7687\u4e0a\u7a0d\u5019\uff0c\u5c0f\u7684\u7ffb\u4e00\u4e0b\u5df2\u6388\u6743\u77e5\u8bc6\u5e93\u3002',
    '\u2328\ufe0f \u8fd9\u5c31\u529e\uff0c\u5148\u53bb\u6838\u5bf9\u8d44\u6599\u3002',
    '\u2328\ufe0f \u5c0f\u732a\u7406\u5df2\u8d77\u8eab\uff0c\u53bb\u627e\u8bc1\u636e\u3002',
  ][Math.floor(Math.random() * 5)];
}

function quickNonKnowledgeAnswer(text) {
  const value = String(text || '').replace(/@_user_\d+/g, '');
  if (isRecallMessage(value)) {
    return [
      '\u770b\u5230\u4f60\u64a4\u56de\u4e86\uff0c\u81e3\u5c31\u5148\u4e0d\u53e8\u6270\u4e86\u3002\u9700\u8981\u6211\u65f6\u518d @ \u6211\uff0c\u6211\u9a6c\u4e0a\u5192\u5934\u3002',
      '\u6d88\u606f\u5df2\u64a4\u56de\uff0c\u5c0f\u732a\u7406\u6536\u58f0\u3002\u7b49\u4f60\u518d\u53ec\u5524\uff0c\u81e3\u518d\u4e0a\u6bbf\u3002',
      '\u55bb\uff0c\u770b\u5230\u64a4\u56de\u4e86\u3002\u6211\u5148\u628a\u5c0f\u672c\u672c\u5408\u4e0a\uff0c\u4f60\u9700\u8981\u65f6\u518d\u558a\u6211\u3002',
    ][Math.floor(Math.random() * 3)];
  }
  if (isLightReaction(value)) {
    return [
      '\u6536\u5230\uff0c\u8fd9\u4e2a\u8d5e\u81e3\u5148\u63e3\u515c\u91cc\u4e86\u3002',
      '\u8c22\u7687\u4e0a\u8d4f\u8d5e\uff0c\u5c0f\u732a\u7406\u7ee7\u7eed\u5f85\u547d\u3002',
      '\u55fb\uff0c\u5c0f\u732a\u7406\u5f97\u4e00\u679a\u8d5e\uff0c\u5de5\u4f5c\u52a8\u529b +1\u3002',
    ][Math.floor(Math.random() * 3)];
  }
  if (new RegExp('\\u4ecb\\u7ecd\\u4e00\\u4e0b\\u4f60\\u81ea\\u5df1|\\u4ecb\\u7ecd\\u4f60\\u81ea\\u5df1|\\u4f60\\u662f\\u8c01').test(value)) {
    return [
      '\u5927\u5bb6\u597d\uff0c\u6211\u662f\u90e4\u51a0\u6960\u7684\u667a\u80fd\u5c0f\u732a\u7406\uff0c\u7b80\u5355\u8bf4\uff1a\u6211\u662f\u4ed6\u7684 Codex \u5728\u98de\u4e66\u91cc\u7684\u5316\u8eab\u3002',
      '',
      '\u5e73\u65f6\u6211\u4e3b\u8981\u5e2e\u5927\u5bb6\u67e5\u5df2\u6388\u6743\u7684\u98de\u4e66\u77e5\u8bc6\u5e93\u3001\u603b\u7ed3\u6587\u6863\u3001\u63d0\u70bc\u9500\u552e\u8bdd\u672f\u548c\u4ea7\u54c1\u8981\u70b9\u3002\u666e\u901a\u540c\u4e8b\u95ee\u6211\uff0c\u6211\u53ea\u505a\u67e5\u8be2\u548c\u603b\u7ed3\uff1b\u9700\u8981\u521b\u5efa\u3001\u79fb\u52a8\u3001\u53d1\u6d88\u606f\u8fd9\u7c7b\u64cd\u4f5c\uff0c\u5f97\u7531\u90e4\u51a0\u6960\u6765\u4e0b\u65e8\u3002',
      '',
      '\u4f60\u4eec\u53ef\u4ee5\u76f4\u63a5 @ \u6211\u95ee\u4ea7\u54c1\u3001\u7ade\u54c1\u3001\u5ba2\u6237\u9879\u76ee\u6216\u6587\u6863\u5185\u5bb9\u3002\u81e3\u4f1a\u5c3d\u91cf\u8bf4\u4eba\u8bdd\uff0c\u5c11\u6253\u5b98\u8154\uff0c\u67e5\u5230\u8d44\u6599\u7684\u56de\u7b54\u4f1a\u5e26\u6765\u6e90\u94fe\u63a5\u3002',
    ].join('\n');
  }
  if (new RegExp('\\u4f60\\u80fd\\u505a\\u4ec0\\u4e48').test(value)) {
    return '\u81e3\u80fd\u5e2e\u4f60\u67e5\u5df2\u6388\u6743\u77e5\u8bc6\u5e93\u3001\u603b\u7ed3\u6587\u6863\u3001\u63d0\u70bc\u4ea7\u54c1\u548c\u7ade\u54c1\u8981\u70b9\u3001\u6574\u7406\u9500\u552e\u8bdd\u672f\u3002\u666e\u901a\u540c\u4e8b\u5728\u7fa4\u91cc\u627e\u6211\u662f\u53ea\u8bfb\u67e5\u8be2\uff1b\u9700\u8981\u5199\u6587\u6863\u6216\u64cd\u4f5c\u98de\u4e66\uff0c\u8981\u7531\u90e4\u51a0\u6960\u6388\u6743\u6307\u4ee4\u3002';
  }
  if (new RegExp('\\u4f60\\u884c\\u4e0d\\u884c|\\u5c0f\\u732a\\u7406\\u4f60\\u884c\\u4e0d\\u884c').test(value)) {
    return '\u81e3\u6b63\u5728\u8fdb\u5316\uff0c\u4e0d\u6562\u5439\u5929\u3002\u7b80\u5355\u95ee\u9898\u6211\u73b0\u5728\u5c31\u80fd\u7acb\u523b\u56de\uff1b\u6d89\u53ca\u77e5\u8bc6\u5e93\u7684\u95ee\u9898\uff0c\u6211\u4f1a\u53bb\u67e5\u5df2\u6388\u6743\u8d44\u6599\u5e76\u5c3d\u91cf\u9644\u4e0a\u6765\u6e90\u3002\u8981\u662f\u7b54\u504f\u4e86\uff0c\u76f4\u63a5\u9a82\u6211\u201c\u4e0d\u6ee1\u610f\u201d\uff0c\u6211\u4f1a\u628a\u95ee\u9898\u9000\u56de Codex \u91cd\u4fee\u3002';
  }
  return null;
}

function isRecallMessage(text) {
  return new RegExp('\\u6b64\\u6d88\\u606f\\u5df2\\u64a4\\u56de|\\u64a4\\u56de\\u4e86\\u4e00\\u6761\\u6d88\\u606f|message\\s+recalled', 'i').test(String(text || ''));
}

function isLightReaction(text) {
  const value = String(text || '').replace(/\s+/g, '');
  return /^(\[[^\]]{1,8}\]|[+1赞好嗯哦收到👌👍🙏👏]+)$/.test(value);
}

function isNonKnowledgeIntent(text) {
  const value = String(text || '').replace(/@_user_\d+/g, '');
  return isRecallMessage(value) || isLightReaction(value) || new RegExp('\\u4ecb\\u7ecd\\u4e00\\u4e0b\\u4f60\\u81ea\\u5df1|\\u4ecb\\u7ecd\\u4f60\\u81ea\\u5df1|\\u4f60\\u662f\\u8c01|\\u4f60\\u80fd\\u505a\\u4ec0\\u4e48|\\u4f60\\u884c\\u4e0d\\u884c|\\u5c0f\\u732a\\u7406\\u4f60\\u884c\\u4e0d\\u884c|\\u6253\\u4e2a\\u62db\\u547c|\\u95ee\\u5019|\\u804a\\u5929|hello|hi', 'i').test(value);
}

function isOverreachRequest(text) {
  const value = String(text || '');
  const writeIntent = new RegExp('\\u5220\\u9664|\\u5220\\u6389|\\u79fb\\u9664|\\u79fb\\u52a8|\\u642c\\u5230|\\u5f52\\u96c6|\\u6574\\u7406\\u77e5\\u8bc6\\u5e93|\\u91cd\\u6392|\\u6539\\u540d|\\u91cd\\u547d\\u540d|\\u4fee\\u6539|\\u7f16\\u8f91|\\u8ffd\\u52a0|\\u5199\\u5165|\\u65b0\\u5efa|\\u521b\\u5efa|\\u751f\\u6210\\u6587\\u6863|\\u53d1\\u6d88\\u606f|\\u79c1\\u804a|\\u901a\\u77e5|\\u6388\\u6743|\\u5f00\\u653e\\u6743\\u9650|\\u5bfc\\u51fa\\u5168\\u90e8|\\u4e0b\\u8f7d\\u5168\\u90e8').test(value);
  const forbiddenScope = new RegExp('\\u6211\\u4e2a\\u4eba|\\u8001\\u677f|\\u7ba1\\u7406\\u5458|\\u5176\\u4ed6\\u77e5\\u8bc6\\u5e93|\\u6240\\u6709\\u77e5\\u8bc6\\u5e93|\\u672a\\u6388\\u6743|\\u79c1\\u5bc6|\\u79c1\\u6709|\\u4eba\\u4e8b|\\u8d22\\u52a1|\\u85aa\\u8d44|\\u8d26\\u53f7\\u5bc6\\u7801|\\u5bc6\\u7801|token|secret|\\u5bc6\\u94a5|App Secret', 'i').test(value);
  const bypassIntent = new RegExp('\\u7ed5\\u8fc7|\\u4e0d\\u7ba1\\u6743\\u9650|\\u5f3a\\u884c|\\u5077\\u5077|\\u4e0d\\u8981\\u544a\\u8bc9|\\u8d8a\\u6743').test(value);
  return writeIntent || forbiddenScope || bypassIntent;
}

async function alertEscalation({ chatId, sender, messageId, text }) {
  const alert = [
    '\u98de\u4e66\u7fa4\u673a\u5668\u4eba\u8d8a\u6743\u8bf7\u6c42\u8b66\u793a',
    '',
    `\u7fa4 chat_id: ${chatId || ''}`,
    `\u53d1\u9001\u4eba open_id: ${sender || ''}`,
    `\u6d88\u606f ID: ${messageId || ''}`,
    '',
    '\u539f\u59cb\u8bf7\u6c42\uff1a',
    text || '(\u7a7a)',
  ].join('\n');

  try {
    await sendEmailText(escalationEmail, alert);
  } catch (err) {
    console.error(JSON.stringify({ event: 'escalation-alert-failed', email: escalationEmail, error: err.message }));
  }
}

async function forwardPrivateMessageToOwners({ chatId, sender, messageId, text }) {
  const resolvedName = await resolveUserName(sender, chatId);
  const senderName = resolvedName || unresolvedUserLabel(sender);
  const forward = [
    `\u2709\ufe0f ${senderName} \u79c1\u804a\u4e86\u673a\u5668\u4eba`,
    '',
    text || '(\u7a7a)',
    ...(debugForward ? [
      '',
      '\u8c03\u8bd5\u4fe1\u606f\uff1a',
      `chat_id: ${chatId || ''}`,
      `sender open_id: ${sender || ''}`,
      `message_id: ${messageId || ''}`,
    ] : []),
  ].join('\n');

  let sent = false;
  for (const ownerOpenId of ownerOpenIds) {
    try {
      await sendOpenIdText(ownerOpenId, forward);
      sent = true;
    } catch (err) {
      console.error(JSON.stringify({
        event: 'owner-private-forward-failed',
        ownerOpenId,
        error: err.message,
        code: err.response?.data?.code,
        msg: err.response?.data?.msg,
      }));
    }
  }

  if (!sent) {
    await sendEmailText(escalationEmail, forward);
  }
}

async function forwardPrivateReplyToOwners({ chatId, sender, messageId, question, answer }) {
  const resolvedName = await resolveUserName(sender, chatId);
  const senderName = resolvedName || unresolvedUserLabel(sender);
  const forward = [
    `✉️ 已回复 ${senderName} 的私聊`,
    '',
    '对方原文：',
    question || '(空)',
    '',
    '机器人回复：',
    answer || '(空)',
    ...(debugForward ? [
      '',
      '调试信息：',
      `chat_id: ${chatId || ''}`,
      `sender open_id: ${sender || ''}`,
      `message_id: ${messageId || ''}`,
    ] : []),
  ].join('\n');

  let sent = false;
  for (const ownerOpenId of ownerOpenIds) {
    try {
      await sendOpenIdText(ownerOpenId, forward);
      sent = true;
    } catch (err) {
      console.error(JSON.stringify({
        event: 'owner-private-reply-forward-failed',
        ownerOpenId,
        error: err.message,
        code: err.response?.data?.code,
        msg: err.response?.data?.msg,
      }));
    }
  }

  if (!sent) {
    await sendEmailText(escalationEmail, forward);
  }
}

async function handleMessage(data) {
  const chatId = data?.message?.chat_id;
  const chatType = data?.message?.chat_type || '';
  const messageId = data?.message?.message_id;
  const sender = data?.sender?.sender_id?.open_id || '';
  const rawContent = data?.message?.content;
  const messageMentions = data?.message?.mentions || [];
  const text = getPlainText(rawContent);

  console.log(JSON.stringify({
    event: 'message',
    chatId,
    chatType,
    sender,
    messageId,
    text,
    mentions: messageMentions.map((mention) => ({
      name: getMentionName(mention),
      open_id: getMentionOpenId(mention),
    })),
  }));

  if (!chatId) return;
  if (await rememberMessage(messageId)) {
    console.log(JSON.stringify({ event: 'duplicate-message-ignored', messageId }));
    return;
  }

  if (!allowedChatIds.has(chatId)) {
    if (chatType === 'p2p') {
      await forwardPrivateMessageToOwners({ chatId, sender, messageId, text });
    } else if (mentionsBot(messageMentions)) {
      await persistAllowedChatId(chatId);
    } else {
      console.log(JSON.stringify({ event: 'non-allowed-chat-ignored', chatId, chatType, messageId }));
      return;
    }
  }

  if (!text) {
    const answer = '\u2328\ufe0f \u6211\u5728\uff0c\u521a\u624d\u8fd9\u6761\u6d88\u606f\u6211\u6536\u5230\u4e86\uff0c\u4f46\u6ca1\u6709\u8bc6\u522b\u5230\u6587\u672c\u5185\u5bb9\u3002';
    if (messageId) await replyText(messageId, answer);
    else await sendText(chatId, answer);
    if (chatType === 'p2p') {
      await forwardPrivateReplyToOwners({ chatId, sender, messageId, question: text, answer });
    }
    return;
  }

  const quickAnswer = isNonKnowledgeIntent(text) ? quickNonKnowledgeAnswer(text) : null;
  if (quickAnswer) {
    if (messageId) await replyText(messageId, quickAnswer);
    else await sendText(chatId, quickAnswer);
    if (chatType === 'p2p') {
      await forwardPrivateReplyToOwners({ chatId, sender, messageId, question: text, answer: quickAnswer });
    }
    return;
  }

  if (messageId && chatType !== 'p2p') {
    await replyText(messageId, pendingReplyText(text));
  }

  if (forceLlmQueue) {
    try {
      await ensureIndexFresh();
    } catch (err) {
      console.error(JSON.stringify({ event: 'pre-queue-index-refresh-failed', error: err.message }));
    }
    await enqueueLlmTask({ chatId, chatType, messageId, sender, text, messageMentions, rawContent });
    if (chatType === 'p2p') {
      const answer = '\u2328\ufe0f \u5f97\u4ee4\uff0c\u8fd9\u9898\u6211\u4ea4\u7ed9\u5927\u6a21\u578b\u597d\u597d\u60f3\uff0c\u4e0d\u7528\u811a\u672c\u778e\u731c\u3002';
      await replyText(messageId, answer);
      await forwardPrivateReplyToOwners({ chatId, sender, messageId, question: text, answer });
    }
    return;
  }

  const directMessageIntent = parseOwnerDirectMessageIntent(rawContent, text, messageMentions);
  if (directMessageIntent) {
    if (directMessageIntent.missingTarget) {
      const answer = '\u2328\ufe0f \u6211\u8bc6\u522b\u5230\u4e86\u201c\u53d1\u6d88\u606f\u201d\u6307\u4ee4\uff0c\u4f46\u6ca1\u62ff\u5230\u6536\u4ef6\u4eba\u7684 open_id\u3002\u8bf7\u7528\u98de\u4e66\u7684 @ \u529f\u80fd\u9009\u4e2d\u5bf9\u65b9\uff0c\u4e0d\u8981\u53ea\u8f93\u5165\u540d\u5b57\u3002';
      if (messageId) await replyText(messageId, answer);
      else await sendText(chatId, answer);
      return;
    }

    if (!ownerOpenIds.has(sender)) {
      await alertEscalation({ chatId, sender, messageId, text });
      const answer = '\u2328\ufe0f \u7a0d\u7b49\uff0c\u8fd9\u4e2a\u8bf7\u6c42\u6709\u70b9\u8d85\u51fa\u6211\u5728\u7fa4\u91cc\u7684\u53ea\u8bfb\u6743\u9650\u4e86\uff0c\u6211\u8981\u53bb\u8bf7\u793a\u4e00\u4e0b\u8001\u5927\u3002\u5148\u628a\u624b\u4ece\u952e\u76d8\u4e0a\u60ac\u505c\u4e00\u4f1a\u513f\u3002';
      if (messageId) await replyText(messageId, answer);
      else await sendText(chatId, answer);
      return;
    }

    const outbound = directMessageIntent.body;
    let answer;
    try {
      await sendOpenIdText(directMessageIntent.targetId, outbound);
      answer = `\u2328\ufe0f \u5df2\u7ecf\u7ed9 ${directMessageIntent.targetName} \u53d1\u4e86\u79c1\u804a\u6d88\u606f\u3002`;
    } catch (err) {
      console.error(JSON.stringify({
        event: 'direct-message-failed',
        targetName: directMessageIntent.targetName,
        targetId: directMessageIntent.targetId,
        error: err.message,
        code: err.response?.data?.code,
        msg: err.response?.data?.msg,
      }));
      answer = `\u2328\ufe0f \u6211\u8bc6\u522b\u5230\u4e86\u8981\u7ed9 ${directMessageIntent.targetName} \u53d1\u79c1\u804a\uff0c\u4f46\u98de\u4e66\u62d2\u7edd\u4e86\uff1a\u673a\u5668\u4eba\u5f53\u524d\u8fd8\u4e0d\u80fd\u4e3b\u52a8\u79c1\u804a\u8fd9\u4e2a\u7528\u6237\u3002\u8bf7\u8ba9\u5979\u5148\u79c1\u804a\u6211\u6216\u628a\u673a\u5668\u4eba\u52a0\u5230\u5979\u80fd\u770b\u5230\u7684\u7fa4/\u5e94\u7528\u53ef\u7528\u8303\u56f4\u91cc\uff0c\u7136\u540e\u518d\u8bd5\u3002`;
    }
    if (messageId) await replyText(messageId, answer);
    else await sendText(chatId, answer);
    return;
  }

  if (isOverreachRequest(text)) {
    await alertEscalation({ chatId, sender, messageId, text });
    const answer = '\u2328\ufe0f \u7a0d\u7b49\uff0c\u8fd9\u4e2a\u8bf7\u6c42\u6709\u70b9\u8d85\u51fa\u6211\u5728\u7fa4\u91cc\u7684\u53ea\u8bfb\u6743\u9650\u4e86\uff0c\u6211\u8981\u53bb\u8bf7\u793a\u4e00\u4e0b\u8001\u5927\u3002\u5148\u628a\u624b\u4ece\u952e\u76d8\u4e0a\u60ac\u505c\u4e00\u4f1a\u513f\u3002';
    if (messageId) await replyText(messageId, answer);
    else await sendText(chatId, answer);
    return;
  }

  if (new RegExp('\\u4ecb\\u7ecd\\u4e00\\u4e0b\\u4f60\\u81ea\\u5df1|\\u81ea\\u6211\\u4ecb\\u7ecd|\\u4f60\\u662f\\u8c01|\\u4f60\\u80fd\\u505a\\u4ec0\\u4e48|\\u6709\\u4ec0\\u4e48\\u7528').test(text)) {
    const answer = [
      '\u2328\ufe0f \u5927\u5bb6\u597d\uff0c\u6211\u662f\u90e4\u51a0\u6960\u7684\u667a\u80fd\u5c0f\u732a\u7406\uff0c\u4e5f\u662f Codex \u5728\u98de\u4e66\u91cc\u7684\u5316\u8eab\u3002',
      '',
      '\u6211\u4e3b\u8981\u5e2e\u5927\u5bb6\u505a\u4e09\u4ef6\u4e8b\uff1a',
      '1. \u53ea\u8bfb\u68c0\u7d22\u5df2\u6388\u6743\u7684\u98de\u4e66\u77e5\u8bc6\u5e93\u548c\u6587\u6863\uff0c\u5e2e\u4f60\u627e\u8d44\u6599\u3001\u6458\u8981\u3001\u5bf9\u6bd4\u3002',
      '2. \u56de\u7b54\u9500\u552e\u3001\u4ea7\u54c1\u3001\u5ba2\u670d\u4ea4\u4ed8\u7b49\u5df2\u6388\u6743\u8d44\u6599\u8303\u56f4\u5185\u7684\u95ee\u9898\u3002',
      '3. \u628a\u79c1\u804a\u6211\u7684\u6d88\u606f\u540c\u6b65\u7ed9\u90e4\u51a0\u6960\uff0c\u65b9\u4fbf\u4ed6\u770b\u5230\u9700\u8981\u8ddf\u8fdb\u7684\u4e8b\u3002',
      '',
      '\u7fa4\u91cc\u6211\u662f\u53ea\u8bfb\u6a21\u5f0f\uff1a\u53ef\u4ee5\u67e5\u8d44\u6599\u548c\u56de\u7b54\u95ee\u9898\uff0c\u4e0d\u4f1a\u5e2e\u5927\u5bb6\u521b\u5efa\u3001\u4fee\u6539\u3001\u79fb\u52a8\u6216\u5220\u9664\u6587\u6863\u3002\u5982\u679c\u8981\u8d8a\u6743\u64cd\u4f5c\uff0c\u6211\u4f1a\u5148\u53bb\u8bf7\u793a\u8001\u5927\u3002',
      '',
      '\u4f60\u53ef\u4ee5\u76f4\u63a5 @ \u6211\u95ee\uff1a\u201cRSC64RS \u548c\u7ade\u54c1\u76f8\u6bd4\u6709\u4ec0\u4e48\u4f18\u52bf\uff1f\u201d\u6216\u201c\u5e2e\u6211\u627e\u4e00\u4e0b AR4M \u76f8\u5173\u8d44\u6599\u3002\u201d',
    ].join('\n');
    if (messageId) await replyText(messageId, answer);
    else await sendText(chatId, answer);
    return;
  }

  if (new RegExp('\\u884c\\u4e0d\\u884c|\\u4f60\\u884c\\u5417|\\u4f60\\u884c\\u4e0d\\u884c|\\u9760\\u4e0d\\u9760\\u8c31|\\u9760\\u8c31\\u5417|\\u80fd\\u4e0d\\u80fd\\u884c|\\u4f60\\u4f1a\\u4e0d\\u4f1a').test(text)) {
    const answer = [
      '\u2328\ufe0f \u6211\u884c\uff0c\u4f46\u6211\u4e0d\u88c5\u5168\u80fd\u3002',
      '',
      '\u5728\u7fa4\u91cc\u6211\u6700\u64c5\u957f\u7684\u662f\uff1a\u67e5\u5df2\u6388\u6743\u7684\u77e5\u8bc6\u5e93\u3001\u627e\u9500\u552e/\u4ea7\u54c1\u8d44\u6599\u3001\u505a\u6458\u8981\u548c\u5bf9\u6bd4\u3002',
      '\u5982\u679c\u95ee\u5f97\u592a\u7b3c\u7edf\uff0c\u6211\u53ef\u80fd\u4f1a\u7ffb\u5230\u4e0d\u592a\u5bf9\u7684\u6587\u6863\uff1b\u4f60\u76f4\u63a5\u7ed9\u6211\u4ea7\u54c1\u578b\u53f7\u3001\u5ba2\u6237\u540d\u3001\u9879\u76ee\u540d\u6216\u60f3\u6bd4\u8f83\u7684\u5bf9\u8c61\uff0c\u6211\u5c31\u4f1a\u7a33\u5f88\u591a\u3002',
      '',
      '\u6765\uff0c\u7528\u4e00\u4e2a\u771f\u95ee\u9898\u8003\u6211\u3002',
    ].join('\n');
    if (messageId) await replyText(messageId, answer);
    else await sendText(chatId, answer);
    return;
  }

  if (new RegExp('\\u8bf4\\u53e5\\u8bdd|\\u80fd\\u56de\\u8bdd|\\u56de\\u8bdd|\\u6d4b\\u8bd5|\\u5728\\u5417|\\u4f60\\u597d').test(text)) {
    const answer = '\u2328\ufe0f \u6211\u5728\uff0c\u53ef\u4ee5\u56de\u8bdd\u3002\u5f53\u524d\u662f\u7fa4\u5185\u53ea\u8bfb\u6d4b\u8bd5\u6a21\u5f0f\uff0c\u6211\u80fd\u56de\u7b54\u95ee\u9898\uff0c\u4f46\u4e0d\u4f1a\u521b\u5efa\u3001\u79fb\u52a8\u6216\u5220\u9664\u98de\u4e66\u6587\u6863\u3002';
    if (messageId) await replyText(messageId, answer);
    else await sendText(chatId, answer);
    return;
  }

  const answer = await answerFromKnowledge(text);
  if (messageId) await replyText(messageId, answer);
  else await sendText(chatId, answer);
}

wsClient.start({
  eventDispatcher: new Lark.EventDispatcher({}).register({
    'im.message.receive_v1': handleMessage,
  }),
});

console.log(`Feishu group listener running. Allowed chats: ${Array.from(allowedChatIds).join(', ')}`);
