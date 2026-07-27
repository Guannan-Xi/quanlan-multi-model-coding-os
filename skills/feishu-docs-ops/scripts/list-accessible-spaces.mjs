import 'dotenv/config';
import { authed } from './feishu-auth.mjs';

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
  const items = body.data?.items || [];
  for (const item of items) {
    if (!seenSpaces.has(item.space_id)) {
      seenSpaces.add(item.space_id);
      spaces.push(item);
    }
  }
  const next = body.data?.page_token || '';
  if (!body.data?.has_more || !next || seenTokens.has(next)) break;
  seenTokens.add(next);
  pageToken = next;
}

console.log(JSON.stringify(spaces.map((space) => ({
  name: space.name,
  space_id: space.space_id,
  description: space.description,
  space_type: space.space_type,
  visibility: space.visibility,
})), null, 2));
