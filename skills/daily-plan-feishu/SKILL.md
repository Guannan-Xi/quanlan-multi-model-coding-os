---
name: daily-plan-feishu
description: Use for 每日计划/今日计划/明日计划/工作计划; write in 郤冠楠 voice to the configured Feishu page below 季度目标同步块 when requested.
---

# Daily Plan Feishu

Create a concise Chinese daily plan from the user's spoken or written notes, then write it as 郤冠楠 to the configured Feishu wiki page.

## Target

- Default wiki page: `https://quanland.feishu.cn/wiki/DbIRwkx2ai1blEk8VDscsDh6nqg`
- Default insertion point: near the top of the page, immediately below the top `季度目标同步块`.
- Default identity and voice: first person as `郤冠楠`; write like a practical manager planning the day, not like an assistant describing the user.
- Default date: use the current local date unless the user specifies another date.

## Workflow

1. Gather plan inputs.
   - Use only what the user provided in the current request unless they explicitly ask to include other Codex threads, Feishu chats, CRM, calendars, or previous reports.
   - If the notes are incomplete but usable, make conservative assumptions and label vague items as `待确认`.
   - Ask one concise question only when writing would be materially wrong without the answer.

2. Draft the plan.
   - Write in Chinese.
   - Prefer 5-9 action bullets total.
   - Convert scattered notes into executable work items with owner, outcome, and next action when inferable.
   - Keep the voice first-person when appropriate: `我今天重点推进...`, `我需要确认...`.
   - Do not invent meetings, customers, metrics, deadlines, or completion status.

3. Read the target Feishu page before writing.
   - Use the local Feishu tooling from `C:\Users\XGN\feishu-direct` when present; otherwise follow `$feishu-docs-ops`.
   - Inspect page metadata/content/blocks enough to confirm the target page and locate the top `季度目标同步块`.
   - If permission or API support is missing, stop before writing and return the draft plus the exact failure.

4. Insert below the top quarterly-goal synced block.
   - Do not blindly prepend to absolute page top.
   - Preserve existing top portal/synced blocks.
   - Add the newest daily plan above older daily plans in that section when the structure allows it.
   - If duplicate plan for the same date already exists, update/replace that day's block only when the user asks for an update; otherwise ask before duplicating.

5. Verify.
   - Read back the relevant page area after writing.
   - Report whether insertion succeeded and what was verified.
   - If write failed, do not claim success; provide the draft text so the user can still use it.

## Plan Shape

Use this compact shape unless the user requests another format:

```text
### 郤冠楠每日计划｜YYYY-MM-DD

今天我把重点放在 X、Y、Z 三件事上，先确保关键事项往前走，再处理跟进和收口。

1. 【重点】...
2. 【重点】...
3. 【跟进】...
4. 【确认】...
5. 【收口】...

今日验收：
- ...
- ...

待确认：
- ...
```

## Writing Rules

- Prefer concrete verbs: `确认`, `推进`, `整理`, `交付`, `复盘`, `跟进`, `验收`.
- Keep priorities visible with tags such as `【重点】`, `【跟进】`, `【确认】`, `【收口】`.
- Use `待确认` for uncertainty instead of smoothing it into a fake fact.
- Mention `郤冠楠` only in the title or when natural; the body should mostly use `我`.
- Keep the plan short enough that it can live at the top of a working Feishu page.
- Do not expose secrets, tokens, `.env` values, OAuth files, or internal script details in the plan body.

## Feishu Tooling Notes

- Prefer commands from `C:\Users\XGN\feishu-direct`.
- `feishu-docs.mjs append` can append but may not be enough for precise top insertion. For exact placement, inspect existing helper scripts in that directory for block-level insert/update examples before writing.
- Always make or preserve a local backup/readback artifact when using a block-level rewrite/update script.
- When using PowerShell with Chinese text, write drafts as UTF-8 files and pass file paths to Node scripts rather than long Chinese command arguments.
