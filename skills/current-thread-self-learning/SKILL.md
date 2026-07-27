---
name: current-thread-self-learning
description: "Use only for explicit current-thread autonomous learning start/stop/report requests: 去学习吧, 自主学习, 自优化, 学完了吗, 停止学习, 告诉我学到了什么."
metadata:
  short-description: Start/stop current-thread autonomous learning
---

# Current Thread Self Learning

Use this skill only when the user asks Codex to begin autonomous learning/optimization for the current conversation, or asks whether it has finished, to stop learning, or to report what it learned. Do not use it for normal research, normal code optimization, or ordinary "learn/explain this" requests.

## Intent Mapping

- Start intent: "去学习吧", "自己学习", "自主学习", "持续查阅", "持续优化", "自优化器启动", "learn by yourself", "keep learning".
- Stop/report intent: "学完了吗", "别学了", "停止学习", "告诉我学到了什么", "给我学习报告", "stop learning", "what did you learn".

## Workflow

1. Identify the current workspace or project directory.
2. If the current project has its own self-optimizer wrapper, prefer it:
   - Common wrapper names: `run_self_optimizer.bat`, `self_optimizer.py`, `run_self_optimizer.sh`.
   - Start wrapper in the background and capture stdout/stderr to a runtime log.
   - On stop/report, stop only the learning process started for this conversation if possible.
3. If no project-specific optimizer is obvious, use the bundled script:
   - Start: `python <skill_dir>/scripts/self_learning.py start --workspace <current_workspace>`
   - Stop and report: `python <skill_dir>/scripts/self_learning.py stop --workspace <current_workspace>`
   - Status/report without stopping: `python <skill_dir>/scripts/self_learning.py report --workspace <current_workspace>`
4. Do not print secrets. Never include `.env`, key files, SMTP passwords, tokens, or authorization codes in reports.
5. Always return the report path. Reports must be easy-to-read plain text, not Markdown and not JSON.

## Report Requirements

The user-facing report should be a `.txt` file and should contain:

- Learning session time range.
- What sources/files were inspected.
- What useful facts or opportunities were learned.
- What was changed, if anything.
- What is still unknown or blocked.
- Where detailed logs are stored.

Keep chat replies short: say whether learning started/stopped, whether a report was generated, and provide the report path.
