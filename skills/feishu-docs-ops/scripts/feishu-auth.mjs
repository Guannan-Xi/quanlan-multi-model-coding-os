import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';

export const APP_ID = process.env.FEISHU_APP_ID;
export const APP_SECRET = process.env.FEISHU_APP_SECRET;
export const API = 'https://open.feishu.cn/open-apis';
export const TOKEN_FILE = path.resolve('.feishu-user-token.json');

if (!APP_ID || !APP_SECRET) {
  throw new Error('Missing FEISHU_APP_ID or FEISHU_APP_SECRET. Copy .env.example to .env first.');
}

export async function request(url, options = {}) {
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

export async function tenantToken() {
  const body = await request(`${API}/auth/v3/tenant_access_token/internal`, {
    method: 'POST',
    body: JSON.stringify({
      app_id: APP_ID,
      app_secret: APP_SECRET,
    }),
  });
  return body.tenant_access_token;
}

export async function appToken() {
  const body = await request(`${API}/auth/v3/app_access_token/internal`, {
    method: 'POST',
    body: JSON.stringify({
      app_id: APP_ID,
      app_secret: APP_SECRET,
    }),
  });
  return body.app_access_token;
}

export async function saveUserToken(tokenBody) {
  const now = Date.now();
  const data = {
    ...tokenBody,
    access_token_expires_at: now + Number(tokenBody.expires_in || 0) * 1000,
    refresh_token_expires_at: tokenBody.refresh_token_expires_in
      ? now + Number(tokenBody.refresh_token_expires_in) * 1000
      : undefined,
  };
  await fs.writeFile(TOKEN_FILE, JSON.stringify(data, null, 2), 'utf8');
  return data;
}

export async function exchangeCodeForLegacyUserToken(code) {
  const token = await appToken();
  const body = await request(`${API}/authen/v1/access_token`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      grant_type: 'authorization_code',
      code,
    }),
  });
  return saveUserToken({
    ...(body.data || {}),
    oauth_flow: 'v1',
  });
}

export async function readUserToken() {
  const text = await fs.readFile(TOKEN_FILE, 'utf8');
  return JSON.parse(text);
}

export async function exchangeCodeForUserToken(code, redirectUri) {
  const body = await request(`${API}/authen/v2/oauth/token`, {
    method: 'POST',
    body: JSON.stringify({
      grant_type: 'authorization_code',
      client_id: APP_ID,
      client_secret: APP_SECRET,
      code,
      redirect_uri: redirectUri,
    }),
  });
  return saveUserToken(body);
}

export async function refreshUserToken(refreshToken) {
  const body = await request(`${API}/authen/v2/oauth/token`, {
    method: 'POST',
    body: JSON.stringify({
      grant_type: 'refresh_token',
      client_id: APP_ID,
      client_secret: APP_SECRET,
      refresh_token: refreshToken,
    }),
  });
  return saveUserToken(body);
}

export async function userToken() {
  let token = await readUserToken();
  const refreshMarginMs = 5 * 60 * 1000;

  if (token.access_token && token.access_token_expires_at > Date.now() + refreshMarginMs) {
    return token.access_token;
  }

  if (!token.refresh_token) {
    throw new Error('User token expired and no refresh_token is available. Run: node feishu-oauth.mjs login');
  }

  token = await refreshUserToken(token.refresh_token);
  return token.access_token;
}

export async function authed(pathname, options = {}, mode = 'tenant') {
  const method = String(options.method || 'GET').toUpperCase();
  if (process.env.FEISHU_READONLY === 'true' && method !== 'GET') {
    throw new Error(`Feishu readonly mode blocks ${method} ${pathname}`);
  }

  const token = mode === 'user' ? await userToken() : await tenantToken();
  return request(`${API}${pathname}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
}
