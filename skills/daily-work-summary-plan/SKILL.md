---
name: daily-work-summary-plan
description: Use for 郤冠楠-related daily summaries and next-day plans across Codex/Xiaozhuli/Feishu chats; triggers 日总结, 全部对话总结, 明日计划, @郤冠楠.
metadata:
  short-description: Daily 郤冠楠-related conversation summary and next-day plan
---

# Daily Work Summary Plan

Create a brief, clear daily report whose center is **郤冠楠相关的所有对话与事项**. The report is not limited to the current Codex thread, not limited to messages where Xiaozhuli was mentioned, and not limited to work personally implemented by Codex.

## Scope

Summarize every verified conversation or event from the target date that is related to 郤冠楠 in one of these ways:

- 郤冠楠 initiated it, assigned it, decided it, implemented it, delivered it, or asked Codex/Xiaozhuli to drive it.
- 郤冠楠 participated by replying, confirming, discussing, being consulted, attending, or coordinating.
- 郤冠楠 is in the relevant group and the event is worth knowing, even if 郤冠楠 did not speak.
- The event affects 郤冠楠's next-day plan, blockers, deployments, customer/product decisions, reports, or personal assistant permissions.

Do not include unrelated system noise, unrelated private material, or facts that cannot be tied to 郤冠楠.

## Evidence Layers

Always distinguish what was actually read from what is not yet connected.

1. Codex conversations.
   - Use `list_threads` to list recent/today's Codex threads.
   - Read relevant threads with `read_thread`; prefer summaries/previews first.
   - Include all target-date threads that relate to 郤冠楠's work, plans, products, content, deployments, decisions, or assistant setup.

2. Xiaozhuli/Feishu-visible chats.
   - Default event file: `D:\Quanlan\Codes\Python\quanlan-feishu-assistant\feishu-daily-chat-events.jsonl`.
   - Include owner-sent messages as "郤冠楠主导" when they drive decisions, assignments, implementation, delivery, or follow-up.
   - Include owner-sent messages as "郤冠楠参与" when they are replies, confirmations, discussions, attendance, consultation, or coordination without substantive ownership.
   - Include `owner_mentioned=true` as "别人找郤冠楠/需要关注" unless 郤冠楠 clearly becomes the driver.
   - Include `owner_in_chat=true` and `owner_participation=owner_group_observed` as "郤冠楠在群里但未参与、但值得知道的事".
   - `owner_in_chat` can come from sender/mention evidence, configured `FEISHU_OWNER_CHAT_IDS`, or Feishu chat-member lookup when permission allows.
   - If the event file does not exist or has no target-date records, explicitly say "飞书聊天覆盖未接入/当天无记录", and do not silently omit this layer.

3. Documents and exported chat logs.
   - Feishu OAuth can support document reading only when the app has the required user docx scopes and the user has authorized them.
   - OAuth does not automatically grant full Feishu client "what the user can see" chat history.
   - Full private/group chat history requires bot-visible events, permitted message APIs, or user-provided/exported chat logs.
   - Never claim full historical chat coverage unless the source was actually read.

## Privacy Rule

Owner private content may be used only when the instruction comes from 郤冠楠's private chat or from an explicit local Codex instruction in this workspace. Group chats and other users' private chats must not borrow 郤冠楠's OAuth or private sources.

## Feishu Daily Report Document

- If writing to a Feishu daily report document, read the heading-level rule document first: `https://quanland.feishu.cn/wiki/DbIRwkx2ai1blEk8VDscsDh6nqg`.
- If the rule document cannot be read due to permission, do not guess heading hierarchy. Send the report to the user and report that document writing was skipped or needs permission.
- The daily report document is a workbench: keep the top "传送门" and synced blocks first, then keep only the latest one week of daily reports in the main document.
- Insert daily reports under the level-3 heading `【日报】`, newest first. Do not append reports to the document tail.
- Reports older than one week should be archived into a child document named "日报历史记录".
- Do not blindly prepend reports to the absolute top if that pushes the "传送门" or synced blocks down.

## Report Shape

Produce the report in Chinese. Keep it short: normally 20-35 lines total, 3-5 bullets per section, and only include the most important facts. Put details, evidence paths, and technical caveats only when they change what 郤冠楠 should do next.

```text
【郤冠楠相关对话与工作总览】YYYY-MM-DD

一、今日重点
1. 已读取：...
2. 未接入/无记录：...

二、郤冠楠主导推进
1. ...

三、郤冠楠参与/需要知道
1. ...

四、群聊/私聊摘要
1. ...

五、卡点/风险
1. ...

六、明日计划：YYYY-MM-DD
09:00-09:30 ...

七、明日验收标准
1. ...
```

## Practical Constraints

- Prefer 4-7 next-day plan blocks.
- Daily reports are executive summaries, not logs. Do not list every Codex thread unless it is one of the day's main outcomes or blockers.
- Collapse related items into one bullet. For example, combine "OAuth, permissions, dashboard model" into "小猪理权限和日报链路".
- Mark conflicts clearly, for example "与 X 冲突，需要改期/代办".
- Separate verified facts from assumptions when needed.
- Keep the message short enough for Feishu chat.
- Do not print secrets, tokens, `.env` values, or `.feishu-user-token.json`.

## Send Command

Save the final report to a UTF-8 text file, then run:

```powershell
powershell -ExecutionPolicy Bypass -File "C:\Users\XGN\.agents\skills\daily-work-summary-plan\scripts\send_daily_report.ps1" -ReportFile "<report.txt>"
```

With explicit recipient and daily report document:

```powershell
powershell -ExecutionPolicy Bypass -File "C:\Users\XGN\.agents\skills\daily-work-summary-plan\scripts\send_daily_report.ps1" -ReportFile "<report.txt>" -Target "<open_id_or_user_id_or_email_or_chat_id>" -DailyReportDoc "<docx_url_or_document_id>"
```

## Verification

After sending/writing, report whether the Feishu API returned a message id and whether document insertion/archive succeeded. Do not claim delivery or document writing if the command failed.
