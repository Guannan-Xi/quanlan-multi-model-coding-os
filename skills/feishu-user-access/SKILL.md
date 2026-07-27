---
name: feishu-user-access
description: Read and write Feishu/Lark wiki pages, knowledge bases, and docx documents using 郤冠楠's personal OAuth identity (user_access_token). Use whenever the user mentions 飞书, Feishu, Lark, wiki, 知识库, 文档, quanland.feishu.cn, or asks to read/write/append/update a Feishu doc — even if they don't say "personal permission" or "OAuth". Also use when a Feishu API call fails with 20026, 20028, or 20029, or when a bot/tenant identity lacks access to a document the user can see.
metadata:
  short-description: Access Feishu docs/wiki with personal OAuth
---

# Feishu User Access

Access Feishu with the user's **personal** identity instead of the bot/app identity. The
user's own permissions apply: what 郤冠楠 can see, this can see; what he can't, this can't.

Verified working 2026-07-27. The parameters below are hard-won — do not re-derive them.

## Fixed facts (do not guess these)

```text
working dir  D:\Quanlan\Codes\Python\quanlan-feishu-assistant   (holds .env + .feishu-user-token.json)
node         C:\Program Files\nodejs\node.exe                   (node is NOT on PATH)
scripts      <skill>\scripts\                                   (feishu-auth.mjs, feishu-oauth.mjs, feishu-docs.mjs)
app_id       cli_aaaa9b2680381bc2
redirect_uri http://localhost:53682/oauth/callback
OAuth flow   v2   ->  https://accounts.feishu.cn/open-apis/authen/v1/authorize
identity     郤冠楠  ou_43fa065b3cf3f7b8b2d1a92905c6752c
```

Two path rules that cause most failures:

1. **CWD must be the working directory.** `dotenv` reads `.env` from CWD, and
   `TOKEN_FILE = path.resolve('.feishu-user-token.json')` is CWD-relative. Running elsewhere
   fails with `Missing FEISHU_APP_ID`.
2. **Invoke scripts by absolute path** from the skill directory. The working directory has no
   `node_modules`; resolving imports from the skill dir while keeping CWD at the working dir
   satisfies both dependencies and config.

So every command follows this shape:

```powershell
cd /d "D:\Quanlan\Codes\Python\quanlan-feishu-assistant"
"C:\Program Files\nodejs\node.exe" "<skill>\scripts\feishu-oauth.mjs" whoami
```

`<skill>` is this skill's directory, currently
`C:\Users\Administrator\.zcode\skills\feishu-user-access`.

### Dependencies

The scripts need `dotenv`. This skill's `node_modules` is a directory junction to the sibling
`feishu-docs-ops` skill's `node_modules` to avoid a second 35 MB copy. If imports start failing
with `Cannot find package 'dotenv'`, the junction is broken — restore it with either:

```powershell
cmd /c mklink /J "<skill>\node_modules" "<sibling feishu-docs-ops skill>\node_modules"
```

or a plain `npm.cmd install` inside the skill directory.

## Step 1: always confirm identity first

A token file on disk is only a hint. Confirm with a live call before claiming access:

```powershell
"C:\Program Files\nodejs\node.exe" "<skill>\scripts\feishu-oauth.mjs" whoami
```

Expect `name: 郤冠楠`, `open_id: ou_43fa065b3cf3f7b8b2d1a92905c6752c`. If that succeeds, skip
to step 3 — do not re-authorize.

## Step 2: re-authorize only when whoami fails

`20026 invalid_grant` / `refresh token provided is invalid` means the token expired. Set the
v2 flow explicitly, because `.env` may still say v1:

```powershell
cd /d "D:\Quanlan\Codes\Python\quanlan-feishu-assistant"
set "FEISHU_OAUTH_FLOW=v2"
"C:\Program Files\nodejs\node.exe" "<skill>\scripts\feishu-oauth.mjs" login
```

The user must scan the QR code with their own Feishu app — never attempt to log in for them.
If the browser doesn't open, print the URL with `... feishu-oauth.mjs url` and hand it over.

**If the callback isn't captured** (browser reached localhost but the listener missed it), read
the `code` parameter from the address bar and exchange it directly. Codes are single-use and
expire in minutes:

```powershell
set "FEISHU_OAUTH_FLOW=v2"
"C:\Program Files\nodejs\node.exe" "<skill>\scripts\feishu-oauth.mjs" exchange <code>
```

Then run `whoami` again. Only proceed after a live identity readback.

## Step 3: read

```powershell
"C:\Program Files\nodejs\node.exe" "<skill>\scripts\feishu-docs.mjs" --user wiki-node <wiki_url_or_token>
"C:\Program Files\nodejs\node.exe" "<skill>\scripts\feishu-docs.mjs" --user wiki-children <wiki_url_or_token>
"C:\Program Files\nodejs\node.exe" "<skill>\scripts\feishu-docs.mjs" --user info <docx_url_or_id>
"C:\Program Files\nodejs\node.exe" "<skill>\scripts\feishu-docs.mjs" --user raw <docx_url_or_id>
```

Omit `--user` to use the bot/tenant identity instead — appropriate for knowledge bases the bot
was explicitly granted. Prefer `--user` when the document is only visible to the person.

## Step 4: write

`feishu-docs.mjs --user` is read-only. For user-identity writes, write a temporary `.mjs` in the
working directory that imports the skill's `feishu-auth.mjs` and calls `authed(path, opts, 'user')`.
See `references/write-recipe.md` for working request shapes, block types, batching limits, and
the delete-then-rewrite pattern. Read that file before any write.

Preconditions for writing, all required:

1. The user explicitly asked for a write.
2. The target document is named unambiguously.
3. A draft was produced and shown for review.
4. The existing content was backed up when overwriting.
5. Readback after writing.
6. No unrelated documents touched.

## Wiki token is not a document id

The token in a wiki URL (`/wiki/XXXX`) is a **node token**. Resolve it first; `obj_token` in the
response is the `document_id`. Using the node token as a document id fails.

```text
GET /wiki/v2/spaces/get_node?token=<node_token>   ->  data.node.obj_token
```

## Error codes

| Code | Meaning | Action |
|---|---|---|
| 20026 | refresh token invalid/expired | Re-authorize (step 2) |
| 20028 | app_id 请求不合法 | Wrong authorize entry; use the v2 entry |
| 20029 | 重定向 URL 有误 | Local redirect_uri differs from the registered one. It must be exactly `http://localhost:53682/oauth/callback`. The console config is correct — do not ask the user to change it, and never substitute another port such as 8080 |
| 99992402 | field validation failed | Bad block payload; check `references/write-recipe.md` |

Do not confuse a local tool/policy block with a Feishu authorization failure.

## Secrets

Never print, forward, or write into any document: `.env` contents, `app_secret`,
`.feishu-user-token.json` contents, `access_token`, `refresh_token`, Authorization headers, or
cookies. When documenting this workflow for other people, use placeholders and have each person
read their own App Secret from the console.

## Claims must carry evidence

State what was verified. A completion claim needs the live identity, the resolved
`document_id`, block/char counts, and readback output. If a step was skipped or failed, say so
rather than assuming it worked.
