import 'dotenv/config';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import {
  APP_ID,
  exchangeCodeForLegacyUserToken,
  exchangeCodeForUserToken,
  readUserToken,
  request,
  userToken,
} from './feishu-auth.mjs';

const DEFAULT_PORT = Number(process.env.FEISHU_OAUTH_PORT || 53682);
const DEFAULT_REDIRECT_URI = process.env.FEISHU_OAUTH_REDIRECT_URI || `http://localhost:${DEFAULT_PORT}/oauth/callback`;
const DEFAULT_SCOPE = process.env.FEISHU_OAUTH_SCOPE ||
  'offline_access docx:document:readonly docx:document docx:document.block:convert';
const CLIENT_PARAM = process.env.FEISHU_OAUTH_CLIENT_PARAM || 'client_id';
const FLOW = process.env.FEISHU_OAUTH_FLOW || 'v1';

function openBrowser(url) {
  if (process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
  } else if (process.platform === 'darwin') {
    spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
  }
}

function authUrl(state) {
  if (FLOW === 'v1') {
    const params = new URLSearchParams({
      app_id: APP_ID,
      redirect_uri: DEFAULT_REDIRECT_URI,
      state,
    });
    return `https://open.feishu.cn/open-apis/authen/v1/index?${params}`;
  }

  const params = new URLSearchParams({
    response_type: 'code',
    redirect_uri: DEFAULT_REDIRECT_URI,
    scope: DEFAULT_SCOPE,
    state,
  });
  params.set(CLIENT_PARAM, APP_ID);
  return `https://accounts.feishu.cn/open-apis/authen/v1/authorize?${params}`;
}

async function login() {
  const state = crypto.randomBytes(16).toString('hex');
  const url = authUrl(state);

  const server = http.createServer(async (req, res) => {
    try {
      const incoming = new URL(req.url, DEFAULT_REDIRECT_URI);
      if (incoming.pathname !== '/oauth/callback') {
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      const error = incoming.searchParams.get('error');
      if (error) {
        res.writeHead(400);
        res.end(`Authorization failed: ${error}`);
        return;
      }

      const code = incoming.searchParams.get('code');
      if (!code) {
        res.writeHead(400);
        res.end('Missing code.');
        return;
      }

      if (incoming.searchParams.get('state') !== state) {
        console.warn('OAuth state mismatch; continuing because this is a local development callback.');
      }

      const token = FLOW === 'v1'
        ? await exchangeCodeForLegacyUserToken(code)
        : await exchangeCodeForUserToken(code, DEFAULT_REDIRECT_URI);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h2>飞书授权成功</h2><p>可以关闭这个页面，回到 Codex。</p>');
      console.log(`OAuth login ok. scope=${token.scope || '(not returned)'}`);
      server.close();
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(err.message);
      console.error(err);
      server.close();
    }
  });

  server.listen(DEFAULT_PORT, '127.0.0.1', () => {
    console.log(`Redirect URI: ${DEFAULT_REDIRECT_URI}`);
    console.log(`Scope: ${DEFAULT_SCOPE}`);
    console.log(`Open this URL to authorize:\n${url}`);
    openBrowser(url);
  });
}

async function whoami() {
  const token = await userToken();
  const body = await request('https://open.feishu.cn/open-apis/authen/v1/user_info', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  console.log(JSON.stringify(body.data || body, null, 2));
}

async function status() {
  const token = await readUserToken();
  console.log(JSON.stringify({
    has_access_token: Boolean(token.access_token),
    access_token_expires_at: token.access_token_expires_at,
    has_refresh_token: Boolean(token.refresh_token),
    refresh_token_expires_at: token.refresh_token_expires_at,
    scope: token.scope,
  }, null, 2));
}

async function exchange(code) {
  const token = FLOW === 'v1'
    ? await exchangeCodeForLegacyUserToken(code)
    : await exchangeCodeForUserToken(code, DEFAULT_REDIRECT_URI);
  console.log(`OAuth exchange ok. scope=${token.scope || '(not returned)'}`);
}

function printUrl() {
  const state = 'preview';
  console.log(`Redirect URI:\n${DEFAULT_REDIRECT_URI}`);
  console.log(`\nFlow:\n${FLOW}`);
  console.log(`\nClient param:\n${CLIENT_PARAM}`);
  console.log(`\nAuthorization URL:\n${authUrl(state)}`);
}

const [cmd] = process.argv.slice(2);

if (cmd === 'login') {
  await login();
} else if (cmd === 'whoami') {
  await whoami();
} else if (cmd === 'status') {
  await status();
} else if (cmd === 'url') {
  printUrl();
} else if (cmd === 'exchange' && process.argv[3]) {
  await exchange(process.argv[3]);
} else {
  console.error(`Usage:
  node feishu-oauth.mjs login
  node feishu-oauth.mjs whoami
  node feishu-oauth.mjs status
  node feishu-oauth.mjs url
  node feishu-oauth.mjs exchange <code>`);
  process.exit(1);
}
