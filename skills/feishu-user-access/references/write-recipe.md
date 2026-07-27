# Feishu user-identity write recipe

Verified 2026-07-27 against `quanland.feishu.cn`. `feishu-docs.mjs --user` is read-only, so
writes go through a temporary script that imports the skill's `feishu-auth.mjs`.

## Script skeleton

Place the file anywhere, but run it with CWD at the working directory so `.env` and the token
file resolve. Import `feishu-auth.mjs` by absolute `file:///` URL — a bare Windows path like
`C:\...` throws `Only URLs with a scheme in: file, data, and node are supported`.

```js
import { authed } from 'file:///C:/Users/Administrator/.zcode/skills/feishu-user-access/scripts/feishu-auth.mjs';

// 'user' selects the personal identity; 'tenant' would use the bot.
const res = await authed('/docx/v1/documents/<doc_id>/raw_content', { method: 'GET' }, 'user');
```

Run it:

```powershell
cd /d "D:\Quanlan\Codes\Python\quanlan-feishu-assistant"
"C:\Program Files\nodejs\node.exe" "C:\path\to\temp-script.mjs"
```

`authed` throws on any non-zero Feishu `code`, so wrap calls in try/catch when a failure is
expected. Note `feishu-auth.mjs` blocks non-GET requests when `FEISHU_READONLY=true`.

## Resolve a wiki URL to a document id

The token in `/wiki/XXXX` is a node token, not a document id.

```js
const node = await authed(`/wiki/v2/spaces/get_node?token=${nodeToken}`, { method: 'GET' }, 'user');
const docId = node.data.node.obj_token;   // this is the document_id
// node.data.node.obj_type === 'docx', .title, .space_id are also available
```

## Append blocks to the end of a document

`index: -1` appends. **Max 50 children per call** — batch at 40 for headroom.

```js
for (let i = 0; i < children.length; i += 40) {
  await authed(
    `/docx/v1/documents/${docId}/blocks/${docId}/children`,
    { method: 'POST', body: JSON.stringify({ index: -1, children: children.slice(i, i + 40) }) },
    'user',
  );
}
```

## Block shapes that work

`block_type` 2 = text, 3 = heading1, 4 = heading2, 5 = heading3. The payload key must match the
type, and each needs `elements` plus `style`.

```js
const el = (content) => [{ text_run: { content } }];

const text     = (c) => ({ block_type: 2, text:     { elements: el(c), style: {} } });
const heading1 = (c) => ({ block_type: 3, heading1: { elements: el(c), style: {} } });
const heading2 = (c) => ({ block_type: 4, heading2: { elements: el(c), style: {} } });

// Inline code goes on the element style, not the block style.
const code = (c) => ({
  block_type: 2,
  text: {
    elements: [{ text_run: { content: c, text_element_style: { inline_code: true } } }],
    style: {},
  },
});
```

Pitfall: `style.background_color` only accepts named enums such as `LightGrayBackground`, never
a number. Passing `14` fails with `99992402 field validation failed`. Prefer `inline_code` for
code lines.

Plain text lines are more reliable than constructing real table blocks. For tabular data, emit
label/value lines instead of a table.

## Overwrite a document (delete then write)

Deleting is irreversible, so back up first and only proceed on an explicit overwrite request.

```js
// 1. Back up: save raw_content plus the full block list to a local JSON file.

// 2. Enumerate root children.
async function rootChildren() {
  let items = [], pageToken = '';
  do {
    const q = new URLSearchParams({ page_size: '500' });
    if (pageToken) q.set('page_token', pageToken);
    const r = await authed(`/docx/v1/documents/${docId}/blocks?${q}`, { method: 'GET' }, 'user');
    items = items.concat(r.data.items || []);
    pageToken = r.data.has_more ? r.data.page_token : '';
  } while (pageToken);
  const root = items.find((b) => b.block_id === docId);
  return (root && root.children) ? root.children : [];
}

// 3. Delete from the end in batches, re-reading each round so indices stay valid.
while (true) {
  const cur = await rootChildren();
  if (cur.length === 0) break;
  const end = cur.length;
  const start = Math.max(0, end - 40);
  await authed(
    `/docx/v1/documents/${docId}/blocks/${docId}/children/batch_delete`,
    { method: 'DELETE', body: JSON.stringify({ start_index: start, end_index: end }) },
    'user',
  );
}

// 4. Append the new blocks (above), then read back.
```

The document title lives on the wiki node, not in the root children, so deleting all children
does not change the title. Renaming requires a separate wiki node call — do not rename unless
asked.

## Readback verification

Always verify after writing, and report concrete numbers rather than asserting success.

```js
const info = await authed(`/docx/v1/documents/${docId}`, { method: 'GET' }, 'user');
const raw  = await authed(`/docx/v1/documents/${docId}/raw_content`, { method: 'GET' }, 'user');
const c = raw.data.content || '';
console.log(`revision=${info.data.document.revision_id} chars=${c.length}`);
for (const k of ['<expected marker>']) console.log(`contains[${k}]=${c.includes(k)}`);
```

Also assert secrets did **not** leak into the document, e.g. regex-check for `sk-` or a known
secret prefix and confirm the result is clean.
