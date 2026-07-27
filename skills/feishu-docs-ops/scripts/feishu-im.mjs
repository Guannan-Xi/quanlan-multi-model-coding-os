import 'dotenv/config';

const APP_ID = process.env.FEISHU_APP_ID;
const APP_SECRET = process.env.FEISHU_APP_SECRET;
const API = 'https://open.feishu.cn/open-apis';
const OWNER_OPEN_IDS = (process.env.FEISHU_OWNER_OPEN_IDS || 'ou_43fa065b3cf3f7b8b2d1a92905c6752c')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);

if (!APP_ID || !APP_SECRET) {
  throw new Error('Missing FEISHU_APP_ID or FEISHU_APP_SECRET. Copy .env.example to .env first.');
}

async function request(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...(options.headers || {}),
    },
  });

  const text = await res.text();
  let body;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { raw: text };
  }

  if (!res.ok || body.code) {
    throw new Error(`Feishu API failed ${res.status}: ${JSON.stringify(body)}`);
  }

  return body;
}

async function tenantToken() {
  const body = await request(`${API}/auth/v3/tenant_access_token/internal`, {
    method: 'POST',
    body: JSON.stringify({
      app_id: APP_ID,
      app_secret: APP_SECRET,
    }),
  });
  return body.tenant_access_token;
}

async function authed(pathname, options = {}) {
  const token = await tenantToken();
  return request(`${API}${pathname}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
}

function assertNotCorruptedText(text) {
  const value = String(text || '');
  const questionRuns = value.match(/\?{6,}/g) || [];
  const questionCount = questionRuns.reduce((sum, item) => sum + item.length, 0);
  const cjkCount = (value.match(/[\u4e00-\u9fff]/g) || []).length;
  const asciiWordCount = (value.match(/[A-Za-z0-9]{2,}/g) || []).length;
  const looksCorrupted = questionCount >= 30 && questionCount > cjkCount * 2 && asciiWordCount > 0;
  if (looksCorrupted && process.env.FEISHU_ALLOW_SUSPICIOUS_TEXT !== 'true') {
    throw new Error(
      `Refusing to send suspicious mojibake text: ${questionCount} question marks, ${cjkCount} CJK chars. ` +
      'Write reply text as UTF-8 and retry. Set FEISHU_ALLOW_SUSPICIOUS_TEXT=true only for intentional tests.'
    );
  }
}

function inferReceiveIdType(receiveId) {
  if (receiveId.startsWith('oc_')) return 'chat_id';
  if (receiveId.startsWith('ou_')) return 'open_id';
  if (receiveId.startsWith('on_')) return 'union_id';
  if (receiveId.includes('@')) return 'email';
  return 'user_id';
}

async function send(receiveId, text, receiveIdType = inferReceiveIdType(receiveId)) {
  assertNotCorruptedText(text);
  const body = await authed(`/im/v1/messages?receive_id_type=${encodeURIComponent(receiveIdType)}`, {
    method: 'POST',
    body: JSON.stringify({
      receive_id: receiveId,
      msg_type: 'text',
      content: JSON.stringify({ text }),
    }),
  });
  console.log(JSON.stringify(body.data, null, 2));
}

async function reply(messageId, text) {
  assertNotCorruptedText(text);
  const body = await authed(`/im/v1/messages/${encodeURIComponent(messageId)}/reply`, {
    method: 'POST',
    body: JSON.stringify({
      msg_type: 'text',
      content: JSON.stringify({ text }),
      reply_in_thread: false,
    }),
  });
  console.log(JSON.stringify(body.data, null, 2));
}

async function syncPrivateReply(senderOpenId, question, answer) {
  const text = [
    `✉️ 已回复私聊用户 ${senderOpenId || '(unknown)'}`,
    '',
    '对方原文：',
    question || '(空)',
    '',
    '机器人回复：',
    answer || '(空)',
  ].join('\n');

  for (const ownerOpenId of OWNER_OPEN_IDS) {
    await send(ownerOpenId, text, 'open_id');
  }
}

const [cmd, ...args] = process.argv.slice(2);

if (cmd === 'token') {
  const token = await tenantToken();
  console.log(`tenant_access_token ok, length=${token.length}`);
} else if (cmd === 'send' && args[0] && args[1]) {
  await send(args[0], args.slice(1).join(' '));
} else if (cmd === 'send-file' && args[0] && args[1]) {
  const fs = await import('node:fs/promises');
  const text = await fs.readFile(args[1], 'utf8');
  await send(args[0], text);
} else if (cmd === 'reply-file' && args[0] && args[1]) {
  const fs = await import('node:fs/promises');
  const text = await fs.readFile(args[1], 'utf8');
  await reply(args[0], text);
} else if (cmd === 'sync-private-reply' && args[0] && args[1] && args[2]) {
  const fs = await import('node:fs/promises');
  const question = await fs.readFile(args[1], 'utf8');
  const answer = await fs.readFile(args[2], 'utf8');
  await syncPrivateReply(args[0], question, answer);
} else {
  console.error(`Usage:
  node feishu-im.mjs token
  node feishu-im.mjs send <open_id|user_id|chat_id|email> <text>
  node feishu-im.mjs send-file <open_id|user_id|chat_id|email> <utf8_text_file>
  node feishu-im.mjs reply-file <message_id> <utf8_text_file>
  node feishu-im.mjs sync-private-reply <sender_open_id> <question_file> <answer_file>`);
  process.exit(1);
}
