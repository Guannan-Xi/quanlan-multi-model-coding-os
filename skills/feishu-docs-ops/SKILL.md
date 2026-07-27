---
name: feishu-docs-ops
description: Operate Feishu/Lark docs, wiki spaces, knowledge bases, docx, wiki nodes, shortcuts, and bot messages via local scripts with guarded writes.
metadata:
  short-description: Operate Feishu docs and wiki spaces
---

# Feishu Docs Ops

Use this skill for Feishu/Lark document and knowledge-base work: reading docx/wiki documents, creating docx pages, appending Markdown, listing wiki spaces/nodes, creating wiki nodes/shortcuts, simulating or applying wiki reorganizations, and sending bot messages.

## Safety Rules

- Do not delete by default. `feishu-docs.mjs delete` is guarded and requires `FEISHU_ALLOW_DELETE=true`.
- Before changing an existing source knowledge space, say exactly what will be changed: created nodes, moved nodes, shortcuts, or appended content.
- Prefer shortcut-based reorganization before moving originals.
- For source knowledge-base reorganization, keep an operation result JSON and resume from it after timeouts.
- Never expose `.env`, App Secret, user access tokens, refresh tokens, or `.feishu-user-token.json`.
- Use `npm.cmd` on Windows when PowerShell blocks `npm.ps1`.

## Setup

Skill scripts live in `scripts/`. To use them in a thread, copy or run them from a working directory that has a local `.env`:

```env
FEISHU_APP_ID=cli_xxx
FEISHU_APP_SECRET=xxx
FEISHU_DOMAIN=quanland.feishu.cn
FEISHU_ALLOW_DELETE=false
FEISHU_ALLOWED_CHAT_IDS=oc_xxx
FEISHU_OWNER_OPEN_IDS=ou_xxx
FEISHU_ESCALATION_EMAIL=xiguannan@eegion.com
FEISHU_KNOWN_USER_NAMES=ou_xxx=姚璐
FEISHU_DEBUG_FORWARD=false
```

Install dependencies in the working directory containing `package.json`:

```powershell
npm.cmd install
```

For this user, an existing configured workspace may already be at:

```text
C:\Users\XGN\feishu-direct
```

In future threads, prefer using or copying from the skill directory:

```text
C:\Users\XGN\.agents\skills\feishu-docs-ops
```

## Core Commands

Run commands from the Feishu tool working directory.

Token check:

```powershell
node .\scripts\feishu-im.mjs token
```

Read docx metadata/text:

```powershell
node .\scripts\feishu-docs.mjs info <docx_url_or_document_id>
node .\scripts\feishu-docs.mjs raw <docx_url_or_document_id>
```

Create or append docx:

```powershell
node .\scripts\feishu-docs.mjs create "Title" .\draft.md
node .\scripts\feishu-docs.mjs append <docx_url_or_document_id> .\append.md
```

Wiki operations:

```powershell
node .\scripts\feishu-docs.mjs wiki-node <wiki_url_or_node_token>
node .\scripts\feishu-docs.mjs wiki-children <wiki_url_or_node_token>
node .\scripts\feishu-docs.mjs wiki-create <parent_wiki_url_or_node_token> "Title" .\draft.md
```

Bot send:

```powershell
node .\scripts\feishu-im.mjs send <open_id|user_id|chat_id|email> "message"
```

Bitable / CRM readonly queries:

```powershell
node .\scripts\feishu-bitable.mjs tables <app_token>
node .\scripts\feishu-bitable.mjs fields <app_token> <table_id>
node .\scripts\feishu-bitable.mjs records <app_token> <table_id> [view_id] [page_size]
node .\scripts\feishu-bitable.mjs search <app_token> <table_id> "<query>" [view_id]
node .\scripts\feishu-bitable.mjs summary-sales <app_token> <table_id> "<query>" [view_id]
```

For Quanlan CRM questions about customers, deals, sales projects, contracts, payment, quote amounts, budget, sold/not-sold status, or revenue, check the CRM Bitable before answering from wiki/docx alone:

```text
CRM wiki: https://quanland.feishu.cn/wiki/XABAwx5hBi1GN9kkEhucQPufndf?fromScene=spaceOverview&table=tbl3aE5zOQyC2fSb&view=vew651tTT5
app_token: D8ADbYXk2a96PKslhWdcnKlAnKe
main table: tbl3aE5zOQyC2fSb
view: vew651tTT5
```

Example:

```powershell
node .\scripts\feishu-bitable.mjs summary-sales D8ADbYXk2a96PKslhWdcnKlAnKe tbl3aE5zOQyC2fSb "AR4-M 成交 购买 回款" vew651tTT5
```

If CRM/Bitable permission fails, say explicitly that CRM Bitable read permission is missing and that CRM records may be omitted. Do not claim a sales/deal count from wiki/docx only when the CRM table is relevant.

List app/bot-visible wiki spaces:

```powershell
node .\scripts\list-accessible-spaces.mjs
```

## Knowledge Space Discovery

List accessible wiki spaces:

```powershell
node -e "import('./scripts/feishu-auth.mjs').then(async ({authed})=>{const b=await authed('/wiki/v2/spaces?page_size=50',{method:'GET'},'tenant'); console.log(JSON.stringify(b,null,2));})"
```

Required scopes often include:

- `wiki:space:retrieve`
- `wiki:node:read`
- `wiki:node:retrieve`
- `wiki:node:create`
- `docx:document:readonly`
- `docx:document`
- `docx:document.block:convert`

Moving nodes requires source-parent permission and usually `wiki:node:move`.

## Group And Private Bot Listener

Use `scripts/feishu-group-listener.mjs` for Feishu group chat and private-chat handling. It uses the Feishu WebSocket long connection and the `im.message.receive_v1` event.

Default behavior:

- Allowed group chats are controlled by `FEISHU_ALLOWED_CHAT_IDS`.
- Group users are readonly. They may search and summarize app/bot-authorized wiki/docx content only.
- Group users may not create, edit, move, delete, export all, grant permissions, send messages, or access unauthorized/private spaces.
- Direct Codex-user commands in the Codex thread may still perform allowed write operations.
- Owner open IDs are controlled by `FEISHU_OWNER_OPEN_IDS`; owner-issued group commands may ask the bot to send a message to a mentioned user.
- Private `p2p` messages to the bot are forwarded to owner open IDs, then handled as readonly knowledge Q&A for the sender. If owner open-id forwarding fails, the listener falls back to `FEISHU_ESCALATION_EMAIL`.
- Other non-allowed group chats are ignored.
- User-facing Feishu replies should not expose internal process, models, scripts, queues, workers, prompts, retrieval steps, scoring, or implementation details. Give the conclusion and necessary source titles/links only.
- For product manual, user manual, brochure, `产品手册`, `说明书`, `手册`, `PDF`, or product-material requests, prioritize the authorized product manual wiki page/space: `https://quanland.feishu.cn/wiki/G1C1wxk3niKwVjkP0oYcjecbneh?fromScene=spaceOverview`. Prefer PDF file attachment links from that page, then include the product manual entrance link at the end; use other authorized资料 only as supplements.

Build or refresh the accessible knowledge-base index:

```powershell
node .\scripts\build-accessible-wiki-index.mjs .\accessible-wiki-index.json
```

Start the listener from a configured work directory:

```powershell
node .\scripts\feishu-group-listener.mjs
```

The listener checks `/wiki/v2/spaces` before each search. If the app/bot has gained or lost wiki-space access, it rebuilds `accessible-wiki-index.json` before answering. If index refresh fails, it logs `index-refresh-failed-using-existing-index` and answers from the existing index instead of hanging.

Recommended Windows background start from a configured work directory:

```powershell
$out = Join-Path (Get-Location) 'group-listener.log'
$err = Join-Path (Get-Location) 'group-listener.err.log'
Start-Process -FilePath 'node.exe' -ArgumentList '.\scripts\feishu-group-listener.mjs' -WorkingDirectory (Get-Location) -RedirectStandardOutput $out -RedirectStandardError $err -WindowStyle Hidden
```

If scripts have been copied into the work directory root instead of `scripts/`, start with:

```powershell
Start-Process -FilePath 'node.exe' -ArgumentList '.\feishu-group-listener.mjs' -WorkingDirectory (Get-Location) -RedirectStandardOutput .\group-listener.log -RedirectStandardError .\group-listener.err.log -WindowStyle Hidden
```

Stop an existing listener:

```powershell
Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*feishu-group-listener.mjs*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
```

Check listener health:

```powershell
Get-Content .\group-listener.log -Tail 80
```

Healthy startup contains `ws client ready`.

If a group request asks for unauthorized knowledge, write operations, deletion, or access outside the app/bot-visible scope, the listener should:

- private-message `xiguannan@eegion.com`;
- reply in the group with a short "need to ask the boss" delay/refusal;
- keep Feishu API calls readonly for that group request.

Owner-driven group message sending:

- The owner can say something like `@bot 帮我给@姚璐 发个消息 请她和你对话`.
- The target must be a real Feishu mention so the event includes an `open_id`.
- If Feishu returns `230013 Bot has NO availability to this user`, the app/bot is not available to that user yet. Add the user to the app availability scope, publish/approve the app version, or ask the user to private-message the bot first.

Private chat sync:

- When any user private-messages the bot, the listener forwards a concise human-readable message to `FEISHU_OWNER_OPEN_IDS`, for example `姚璐 私聊了机器人` plus the original text, and then answers the sender using readonly authorized-knowledge search.
- Set `FEISHU_KNOWN_USER_NAMES` as comma-separated `open_id=display name` pairs to make forwarded private messages readable.
- Set `FEISHU_DEBUG_FORWARD=true` only when debugging; then forwarded private messages also include `sender open_id`, `chat_id`, and `message_id`.
- The bot does not send a separate "synced" receipt in private chat by default; it replies with the actual readonly answer.
- Private-chat sync does not grant the private user write permissions or broader knowledge access.
- The listener persists seen Feishu `message_id` values in `feishu-seen-message-ids.json` and also checks `feishu-llm-queue.jsonl` plus `feishu-llm-processed.jsonl` before queuing. This prevents old Feishu long-connection redeliveries from being answered again after a restart.
- Default mode is LLM queue mode unless `FEISHU_FORCE_LLM_QUEUE=false`. Every valid group/private message should be queued for Codex/LLM reasoning first; the listener should only send a short varied pending reply, then return.
- When sending Chinese answers from helper scripts, keep the whole path UTF-8. Prefer reading/writing files with explicit `utf8` and passing text through Node APIs, not PowerShell command arguments for long Chinese content. If Feishu shows `????`, suspect a non-UTF-8 handoff before the API call.
- For concurrent queue processing, never manually pick a line from `feishu-llm-queue.jsonl`. Run `node .\feishu-llm-queue.mjs claim` first. It creates a filesystem lock in `feishu-llm-locks/`, skips already processed tasks, and returns one claimed task. After replying in Feishu, run `node .\feishu-llm-queue.mjs complete <task_id> "<short result>"`. If a worker fails before replying, run `node .\feishu-llm-queue.mjs release <task_id>` or let the 10-minute stale lock timeout expire. This makes multiple workers safe.
- For higher concurrency, run `scripts/feishu-codex-dispatcher.mjs` as a background process. It polls the queue, claims tasks, and starts up to `FEISHU_CODEX_CONCURRENCY` independent `codex.cmd exec` workers. Default concurrency is 2; increase gradually to 3-5 after confirming response quality and machine/network stability. Use `FEISHU_CODEX_MODEL=gpt-5.4` by default for this user's Feishu bot; do not use bare `gpt-5`, because the relay may not expose that slug.
- The listener skips near-duplicate pending tasks from the same sender/chat within 3 minutes, so repeated test clicks do not flood the queue.
- Every knowledge-base answer must include a `参考来源` section with source document titles and Feishu links. Do not answer sales/product questions with uncited claims.

Start dispatcher from a configured work directory:

```powershell
$out = Join-Path (Get-Location) 'codex-dispatcher.log'
$err = Join-Path (Get-Location) 'codex-dispatcher.err.log'
$env:FEISHU_CODEX_CONCURRENCY='2'
$env:FEISHU_CODEX_MODEL='gpt-5.4'
Start-Process -FilePath 'node.exe' -ArgumentList '.\feishu-codex-dispatcher.mjs' -WorkingDirectory (Get-Location) -RedirectStandardOutput $out -RedirectStandardError $err -WindowStyle Hidden
```

Check queue and active locks:

```powershell
node .\feishu-llm-queue.mjs list
Get-Content .\codex-dispatcher.log -Tail 80
```

## Semantic Summary Index Workflow

For product, competitor, sales-speech, solution, and "advantages/application scenarios" questions, do not rely on raw keyword matching alone. Use a two-layer retrieval workflow:

1. Program builds or refreshes the app/bot-visible wiki index.
2. Codex or another approved LLM pre-extracts a semantic summary index for each readable document. This must be based on the document body/content, not only the title or wiki path:
   - title
   - URL
   - wiki path
   - document type
   - 3-8 sentence summary
   - product models and aliases, such as `RSC-64RS`, `RSC64RS`, `C64RS`
   - customer/project names
   - competitor names
   - application scenarios
   - advantages, limitations, parameters, and sales talking points
   - useful exact keywords
3. User question is normalized by the LLM into structured intent:
   - product/model
   - question type, such as competitor comparison, application scenario, parameter, customer case, quote, SOP
   - must-have keywords
   - optional keywords
4. LLM reads the semantic summary index and chooses truly relevant candidate documents by meaning and intent. Programmatic keyword/model filtering may be used only as a cheap pre-filter when the index is too large for one LLM context.
5. Program reads the full content of the LLM-selected top documents and preserves source URLs.
6. LLM writes the final answer from the full document content:
   - answer first, not just a document list
   - cite source document titles and links
   - clearly distinguish evidence from inference
   - state if authorized docs are insufficient
8. End with a feedback prompt:
   - `这个回答有帮助吗？如果不满意，请回复“不满意 + 你希望我改的方向”，我会转交郤冠楠的 Codex 继续优化。`

If the user replies "不满意", "不对", "答非所问", or provides correction feedback, create a handoff item containing:

- original question
- bot answer
- user feedback
- selected source links
- message id / chat id for traceability only

Then forward it to the owner/Codex workflow for improvement. Do not broaden Feishu permissions or perform write operations because of this feedback.

Important: a Feishu listener script cannot directly invoke this Codex desktop conversation by itself. For fully automatic LLM search/rerank/answer, attach an approved LLM service/API. For Codex-only operation, use a task queue or owner-forwarding flow so Codex can create/update the semantic summary index and review/improve answers.

## Full Wiki Scan

List full node tree, titles/paths/types only:

```powershell
node .\scripts\list-wiki-space.mjs <space_id> .\nodes.json 5000
```

Enrich node edit times for history classification:

```powershell
node .\scripts\enrich-wiki-node-times.mjs .\nodes.json .\nodes-enriched.json
node .\scripts\resume-enrich-wiki-node-times.mjs .\nodes.json .\nodes-enriched.json
```

If the first command times out, use the resume command.

## Simulation Reorganization

Use simulation first when asked to reorganize a knowledge base without touching originals:

```powershell
node .\scripts\create-sales-full-simulation.mjs .\nodes.json <target_codex_space_id> 1400
node .\scripts\resume-sales-full-simulation.mjs .\nodes.json .\sales-full-simulation-result.json <target_codex_space_id>
```

This creates a new simulation root in the target wiki space and shortcut nodes pointing to source nodes. It does not move or delete original nodes.

## Source Knowledge-Base Reorganization

Only do this when the user explicitly asks to operate in the source knowledge base.

Corrected structure script:

```powershell
node .\scripts\reorganize-sales-corrected.mjs .\nodes-enriched.json <source_space_id> .\sales-source-corrected-result.json
node .\scripts\resume-sales-corrected.mjs .\nodes-enriched.json .\sales-source-corrected-result.json <source_space_id>
```

It creates functional roots:

- `00_原始文档`
- `01_销售运营与流程规范`
- `02_客户服务与项目交付`
- `03_产品培训与售前资料`
- `04_经销商与渠道管理`
- `05_销售团队会议与培养`
- `06_库存物资与商务模板`
- `99_待归类`

It creates `历史文档` under each functional root and places shortcuts with edit time before `2026-01-01` there.

Move original top-level nodes under `00_原始文档` only after confirming permissions:

```powershell
node .\scripts\move-top-nodes-to-original.mjs .\nodes-enriched.json .\sales-source-corrected-result.json <source_space_id>
```

If Feishu returns `permission denied: no source parent node permission`, ask the user to grant the app/bot group manager permission on the source wiki root.

## OAuth

Prefer tenant/app identity plus resource authorization. Use OAuth only when the user explicitly needs personal-user identity.

OAuth scripts:

```powershell
node .\scripts\feishu-oauth.mjs login
node .\scripts\feishu-oauth.mjs whoami
node .\scripts\feishu-oauth.mjs status
```

OAuth callback setup is fragile; a fixed HTTPS callback service is better than temporary local callbacks.
