import fs from 'node:fs/promises';
import path from 'node:path';

const queueFile = process.env.FEISHU_LLM_QUEUE || 'feishu-llm-queue.jsonl';
const processedFile = process.env.FEISHU_LLM_PROCESSED || 'feishu-llm-processed.jsonl';
const locksDir = process.env.FEISHU_LLM_LOCKS_DIR || 'feishu-llm-locks';
const lockTtlMs = Number(process.env.FEISHU_LLM_LOCK_TTL_MS || 10 * 60 * 1000);

function safeId(id) {
  return String(id || '').replace(/[^A-Za-z0-9_.-]+/g, '_').slice(0, 180);
}

async function readJsonl(file) {
  try {
    const raw = await fs.readFile(file, 'utf8');
    return raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

async function processedIds() {
  const ids = new Set();
  for (const item of await readJsonl(processedFile)) {
    if (item.status === 'processed' || item.status === 'failed') {
      if (item.id) ids.add(item.id);
      if (item.message_id) ids.add(item.message_id);
    }
  }
  return ids;
}

async function removeStaleLock(lockPath) {
  try {
    const stat = await fs.stat(lockPath);
    if (Date.now() - stat.mtimeMs <= lockTtlMs) return false;
    await fs.rm(lockPath, { recursive: true, force: true });
    return true;
  } catch (err) {
    if (err.code === 'ENOENT') return false;
    throw err;
  }
}

async function tryClaim(task) {
  const id = task.id || task.message_id;
  if (!id) return null;
  await fs.mkdir(locksDir, { recursive: true });
  const lockPath = path.join(locksDir, `${safeId(id)}.lock`);
  await removeStaleLock(lockPath);
  try {
    await fs.mkdir(lockPath);
  } catch (err) {
    if (err.code === 'EEXIST') return null;
    throw err;
  }
  const claimed = {
    ...task,
    status: 'processing',
    claimed_at: new Date().toISOString(),
    lock_path: lockPath,
  };
  await fs.writeFile(path.join(lockPath, 'task.json'), JSON.stringify(claimed, null, 2), 'utf8');
  return claimed;
}

async function claim() {
  const done = await processedIds();
  const priority = (task) => {
    let score = 0;
    if (task.permission_mode === 'owner-can-operate') score += 100;
    if (task.chat_type === 'group') score += 20;
    if (task.chat_type === 'p2p') score += 5;
    return score;
  };
  const tasks = (await readJsonl(queueFile))
    .map((task, index) => ({ task, index }))
    .sort((a, b) => {
      const diff = priority(b.task) - priority(a.task);
      return diff || a.index - b.index;
    })
    .map(({ task }) => task);
  for (const task of tasks) {
    const id = task.id || task.message_id;
    if (!id || task.status !== 'pending' || done.has(id)) continue;
    const claimed = await tryClaim(task);
    if (claimed) return claimed;
  }
  return null;
}

async function complete(id, result, status = 'processed') {
  if (!id) throw new Error('Missing task id');
  const lockPath = path.join(locksDir, `${safeId(id)}.lock`);
  let task = { id };
  try {
    task = JSON.parse(await fs.readFile(path.join(lockPath, 'task.json'), 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  const record = {
    ...task,
    id,
    status,
    processed_at: new Date().toISOString(),
    result: result || '',
  };
  delete record.lock_path;
  await fs.appendFile(processedFile, `${JSON.stringify(record)}\n`, 'utf8');
  await fs.rm(lockPath, { recursive: true, force: true });
  return record;
}

async function release(id) {
  if (!id) throw new Error('Missing task id');
  const lockPath = path.join(locksDir, `${safeId(id)}.lock`);
  await fs.rm(lockPath, { recursive: true, force: true });
}

async function list() {
  const done = await processedIds();
  const queue = await readJsonl(queueFile);
  const pending = [];
  for (const task of queue) {
    const id = task.id || task.message_id;
    if (id && task.status === 'pending' && !done.has(id)) pending.push(task);
  }
  let locks = [];
  try {
    locks = await Promise.all((await fs.readdir(locksDir, { withFileTypes: true }))
      .filter((item) => item.isDirectory() && item.name.endsWith('.lock'))
      .map(async (item) => {
        const lockPath = path.join(locksDir, item.name);
        const stat = await fs.stat(lockPath);
        let task = {};
        try {
          task = JSON.parse(await fs.readFile(path.join(lockPath, 'task.json'), 'utf8'));
        } catch {
          task = {};
        }
        return {
          id: task.id || item.name.replace(/\.lock$/, ''),
          text: task.text || '',
          chat_type: task.chat_type || '',
          permission_mode: task.permission_mode || '',
          locked_at: stat.mtime.toISOString(),
          age_seconds: Math.round((Date.now() - stat.mtimeMs) / 1000),
        };
      }));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  return {
    queue_file: queueFile,
    processed_file: processedFile,
    locks_dir: locksDir,
    pending_count: pending.length,
    processing_count: locks.length,
    processing: locks,
    pending: pending.map((task) => ({
      id: task.id || task.message_id,
      created_at: task.created_at,
      chat_type: task.chat_type,
      permission_mode: task.permission_mode,
      text: task.text,
    })),
  };
}

const [cmd, ...args] = process.argv.slice(2);

if (cmd === 'claim') {
  const task = await claim();
  if (task) console.log(JSON.stringify(task, null, 2));
  else console.log(JSON.stringify({ status: 'empty' }, null, 2));
} else if (cmd === 'complete') {
  const [id, ...resultParts] = args;
  console.log(JSON.stringify(await complete(id, resultParts.join(' '), 'processed'), null, 2));
} else if (cmd === 'fail') {
  const [id, ...resultParts] = args;
  console.log(JSON.stringify(await complete(id, resultParts.join(' '), 'failed'), null, 2));
} else if (cmd === 'release') {
  await release(args[0]);
  console.log(JSON.stringify({ released: args[0] }, null, 2));
} else if (cmd === 'list') {
  console.log(JSON.stringify(await list(), null, 2));
} else {
  console.error(`Usage:
  node feishu-llm-queue.mjs list
  node feishu-llm-queue.mjs claim
  node feishu-llm-queue.mjs complete <task_id> <result>
  node feishu-llm-queue.mjs fail <task_id> <result>
  node feishu-llm-queue.mjs release <task_id>`);
  process.exit(1);
}
