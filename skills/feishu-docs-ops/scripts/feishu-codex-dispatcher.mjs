import 'dotenv/config';
import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';

const pollMs = Number(process.env.FEISHU_CODEX_DISPATCH_POLL_MS || 3000);
const concurrency = Number(process.env.FEISHU_CODEX_CONCURRENCY || 2);
const codexCmd = process.env.FEISHU_CODEX_CMD || 'codex.cmd';
const codexModel = process.env.FEISHU_CODEX_MODEL || 'gpt-5.4';
const workerLogDir = process.env.FEISHU_CODEX_WORKER_LOG_DIR || 'feishu-codex-worker-logs';
const active = new Map();

function timestamp() {
  return new Date().toISOString();
}

function safeId(id) {
  return String(id || '').replace(/[^A-Za-z0-9_.-]+/g, '_').slice(0, 180);
}

function runNode(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('node', args, {
      cwd: process.cwd(),
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(`node ${args.join(' ')} failed ${code}: ${stderr || stdout}`));
    });
  });
}

async function claimTask() {
  const raw = await runNode(['feishu-llm-queue.mjs', 'claim']);
  const task = JSON.parse(raw);
  return task.status === 'empty' ? null : task;
}

async function completeTask(id, result) {
  await runNode(['feishu-llm-queue.mjs', 'complete', id, result || 'Answered by Codex worker.']);
}

async function failTask(id, result) {
  await runNode(['feishu-llm-queue.mjs', 'fail', id, result || 'Codex worker failed.']);
}

function workerPrompt(task) {
  return [
    'You are the Codex worker behind the Feishu bot "Quanlan sales assistant". Handle exactly ONE claimed Feishu task below.',
    '',
    'Hard rules:',
    '- Handle only this task.id/message_id. Do not scan or process other queued tasks.',
    '- readonly-only users may only query and summarize bot-authorized wiki/docx/CRM data. No create/edit/move/delete/permission/export/send-on-behalf actions.',
    '- owner-can-operate may perform allowed Feishu operations, but deletion still requires explicit authorization. Prefer readonly answers for knowledge questions.',
    '- For self-intro, small talk, jokes, capability questions, recall/withdrawn-message responses, or other non-knowledge questions: answer directly without searching docs.',
    '- For Quanlan license/licence generation requests containing a machine code like 89BB-5771-4FAD-6E2F-9110-A76A-65BA-FB06, do not search docs. Use the local Quanlan license service first: C:\\Users\\XGN\\miniconda3\\python.exe C:\\Users\\XGN\\.codex\\skills\\quanlan-license-generator\\scripts\\request_license.py --text-file <question_file>. Reply with the generated license text. If the service is not running or returns an elevation/UAC error, explain that the local elevated license service must be started.',
    '- For Quanlan price/quote questions, use the quanlan-price-lookup skill behavior: prioritize the official Feishu doc "全澜产品报价" (https://quanland.feishu.cn/wiki/VJxawwOQbi4H5PkAqaAc9u03nLc, obj_token FJK7drlCaoy0dcxMyLQcKMyjn1d). Use other docs/CRM only as supplements.',
    '- Knowledge/CRM answers must answer the question first, then include a References section with source titles and Feishu links.',
    '- Do not answer with a raw candidate list. Read candidate snippets or source content, judge relevance, then synthesize.',
    '- If authorized materials are insufficient, say so clearly. Do not invent facts.',
    '- Reply in Chinese. Tone may be playful servant-style, but stay professional and avoid one canned opening.',
    '- For long Chinese replies, write a UTF-8 file and send with: node .\\feishu-im.mjs reply-file <message_id> <file>.',
    '- If task.chat_type is "p2p", after successfully replying to the user, also sync the private-chat answer to the owner with: node .\\feishu-im.mjs sync-private-reply <task.sender> <question_file> <answer_file>. The question_file should contain the original user text, and answer_file should contain exactly the final answer you sent.',
    '- Do not use PowerShell Set-Content/echo/redirection to write Chinese reply files. Use apply_patch or a verified UTF-8-safe script.',
    '- If the reply text contains many consecutive question marks, encoding is broken. Rewrite as UTF-8 before sending.',
    '- After a successful Feishu reply, run: node .\\feishu-llm-queue.mjs complete <task_id> "Answered and sent to Feishu."',
    '- If no reply was sent and work failed, run: node .\\feishu-llm-queue.mjs fail <task_id> "<short error>".',
    '',
    'Retrieval workflow:',
    '1. First classify the message. If it is non-knowledge chat, answer directly and do not search.',
    '1a. If the message asks for license/licence/授权 generation and contains regex \\b(?:[A-Fa-f0-9]{4}-){7}[A-Fa-f0-9]{4}\\b, write the user question to a UTF-8 question file, then run: C:\\Users\\XGN\\miniconda3\\python.exe C:\\Users\\XGN\\.codex\\skills\\quanlan-license-generator\\scripts\\request_license.py --text-file <question_file>. Then reply to the original Feishu message with the generated text and complete the queue task. Do not run license_gen.exe directly from the Feishu worker unless the owner explicitly asks for a manual fallback.',
    '1b. If the message asks for price/quote/售价/报价/多少钱/指导价/经销商价/最低成交价/租赁价, first read/query "全澜产品报价": https://quanland.feishu.cn/wiki/VJxawwOQbi4H5PkAqaAc9u03nLc. Answer direct price rows and cite this source.',
    '2. For normal knowledge questions, run: node .\\feishu-knowledge-candidates.mjs "<user question>" to get a small set of candidate docs/snippets.',
    '3. For CRM, sales, deal, customer, project, payment, contract, amount, budget, quote, sold/not-sold questions, check the CRM Bitable first:',
    '   CRM wiki: https://quanland.feishu.cn/wiki/XABAwx5hBi1GN9kkEhucQPufndf?fromScene=spaceOverview&table=tbl3aE5zOQyC2fSb&view=vew651tTT5',
    '   app_token: D8ADbYXk2a96PKslhWdcnKlAnKe',
    '   main table: tbl3aE5zOQyC2fSb',
    '   view: vew651tTT5',
    '   Use: node .\\feishu-bitable.mjs summary-sales D8ADbYXk2a96PKslhWdcnKlAnKe tbl3aE5zOQyC2fSb "<query>" vew651tTT5',
    '   Or:  node .\\feishu-bitable.mjs search D8ADbYXk2a96PKslhWdcnKlAnKe tbl3aE5zOQyC2fSb "<query>" vew651tTT5',
    '   If permission fails, explicitly say the CRM Bitable read permission is missing and CRM records may be omitted.',
    '4. For quote/price questions, prioritize the official price document and CRM. For competitor/parameter questions, prioritize product parameters, competitor parameter docs, bidding docs, and source text.',
    '5. Judge which candidates are truly relevant. If snippets are insufficient, read full docx raw_content through feishu-auth.mjs authed().',
    '6. Write the final answer with source links. Do not merely list search hits.',
    '7. End with a short feedback question asking whether the answer is useful; if not, ask for correction direction so Codex can improve it.',
    '',
    'Current task JSON:',
    JSON.stringify(task, null, 2),
  ].join('\n');
}

async function startWorker(task) {
  await fs.mkdir(workerLogDir, { recursive: true });
  const id = task.id || task.message_id;
  const logPath = path.join(workerLogDir, `${safeId(id)}.log`);
  const out = await fs.open(logPath, 'a');
  await out.write(`\n===== ${timestamp()} start ${id} =====\n`);

  const args = [
    'exec',
    '--skip-git-repo-check',
    '--dangerously-bypass-approvals-and-sandbox',
    '--model',
    codexModel,
    '-C',
    process.cwd(),
    '-',
  ];
  const child = spawn(codexCmd, args, {
    cwd: process.cwd(),
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
    shell: true,
  });
  child.stdin.setDefaultEncoding('utf8');
  child.stdin.end(workerPrompt(task));
  active.set(id, child);
  child.stdout.on('data', async (chunk) => { await out.write(chunk); });
  child.stderr.on('data', async (chunk) => { await out.write(chunk); });
  child.on('error', async (err) => {
    await out.write(`\nworker error: ${err.stack || err.message}\n`);
    await failTask(id, err.message).catch(() => {});
    active.delete(id);
    await out.close();
  });
  child.on('close', async (code) => {
    await out.write(`\n===== ${timestamp()} exit ${id} code=${code} =====\n`);
    if (code !== 0) {
      await failTask(id, `Codex worker exited ${code}`).catch(() => {});
    }
    active.delete(id);
    await out.close();
  });
  console.log(JSON.stringify({ event: 'worker-started', id, pid: child.pid, active: active.size, log: logPath }));
}

async function tick() {
  while (active.size < concurrency) {
    const task = await claimTask();
    if (!task) return;
    await startWorker(task);
  }
}

console.log(JSON.stringify({
  event: 'dispatcher-started',
  poll_ms: pollMs,
  concurrency,
  codex_cmd: codexCmd,
  codex_model: codexModel,
  cwd: process.cwd(),
}));

setInterval(() => {
  tick().catch((err) => console.error(JSON.stringify({ event: 'dispatcher-tick-failed', error: err.message })));
}, pollMs);

await tick();
