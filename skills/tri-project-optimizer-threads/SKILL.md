---
name: tri-project-optimizer-threads
description: Start/coordinate three optimization Codex threads for 全澜小猪理, QL脑电分析平台, and 自媒体小猪理; keep scope to local Quanlan/XGN repos.
---

# Three Project Optimizer Threads

Create three separate Codex threads, one per target project, so the user can direct optimization work independently.

## Default Projects

Use these three projects unless the user explicitly overrides them:

- 全澜小猪理: `D:\Quanlan\Codes\Python\quanlan-feishu-assistant`
- QL脑电分析平台: `D:\Quanlan\Codes\Python\quanlan-analyser`
- 自媒体小猪理: `D:\Quanlan\Codes\Python\xgn-assistant`

Treat `D:\Quanlan\Codes\Python` as the default local root. If these paths do not exist, search that root shallowly before looking anywhere else.

## Setup Workflow

1. Use `$token-efficient-workflow`.
2. Use `$quanlan-code-workspace` for local project discovery and path rules.
3. Resolve each project path with shallow checks only:
   - Start from the default paths above.
   - Check known mappings from `$quanlan-code-workspace`.
   - Search `D:\Quanlan\Codes\Python` by folder name, git remote, or recently used project clues if needed.
   - Do not read whole repositories during setup.
4. Create exactly three Codex threads with `create_thread`, one for each project.
5. Prefer a project target when the saved project/workspace root is available. Otherwise create projectless threads and include the resolved path in the prompt.
6. Each new thread should wait for the user's specific optimization instructions after a light readiness check.
7. Return all thread IDs in the final response and clearly map each ID to its project.

## Self-Optimizer Startup

When the user asks to start their self-optimizers, send a follow-up prompt to each project thread. The thread should perform a shallow readiness check first, then start the known optimizer entry if it exists. It must report the command used, whether it is a daemon/background process or a one-shot queue/validation run, and any immediate error.

Each self-optimizer is expected to run an evolution loop:

1. Observe runtime bugs, user feedback, and external/internal research signals.
2. Classify and deduplicate issues by area and severity.
3. Refresh role-play reviews for the project's real outside-facing users.
4. Write a guarded patch plan with safe actions and human-confirmation boundaries.
5. Run narrow tests or existing validators.
6. Update the formal release only through the project's guarded idle-release path.
7. Email the packaging / release optimization log to `399467826@qq.com`.
8. Include virtual-user / role-play test details in both the readable email summary and a JSONL detail file.
9. Store learning memory so repeated feedback turns into future rules and regressions.

Known startup entries:

- 全澜小猪理: from `D:\Quanlan\Codes\Python\quanlan-feishu-assistant`, start `powershell -ExecutionPolicy Bypass -File start-self-optimizer.ps1`; the wrapper runs `self-optimizer.mjs`, watches runtime logs, records user feedback into `feishu-optimization-actions.jsonl`, writes `self-optimizer-events.jsonl` / `self-optimizer-issues.jsonl` / `self-optimizer-patch-plan.json` / `self-optimizer-memory.json`, reuses `feishu-realtime-optimizer.mjs`, and performs guarded idle upgrades through existing project logic.
- QL脑电分析平台: from `D:\Quanlan\Codes\Python\quanlan-analyser`, start `powershell -ExecutionPolicy Bypass -File start-self-optimizer.ps1`; the wrapper runs `work\self_optimizer.js`, scans runtime/log failures, maintains `outputs\eeglab-mne-dev\assets\realtime_optimizer\self_optimizer_queue.jsonl`, writes evolution events/issues/patch plan/memory in the same realtime optimizer folder, refreshes EEG role-play optimization material, and uses `work\promote_release_if_idle.ps1` for idle formal-release updates.
- 自媒体小猪理: from `D:\Quanlan\Codes\Python\xgn-assistant`, start `run_self_optimizer.bat`; the wrapper runs `self_optimizer.py`, scans runtime/log failures, records user feedback, writes evolution events/issues/patch plan/memory under `modes\culture\outputs\self_optimizer`, runs the audience role-play optimizer when available, and packages idle formal-release updates through `tools\channel_manager.py`.

Email notification:

- All three self-optimizers send packaging/release optimization report files to `399467826@qq.com`.
- The email body and attachment must be human-readable Chinese summaries, not raw JSON dumps.
- Each report must include virtual-user test details: virtual user, test focus, observed issues, conclusion, recommendation, and whether human confirmation is needed.
- Detailed virtual-user records are also saved as `self-optimizer-roleplay-detail.jsonl` or `self_optimizer_roleplay_detail.jsonl` in each project's optimizer output folder.
- SMTP config defaults to `D:\Quanlan\Codes\Python\xgn-assistant\modes\culture` and reads `config\运行开关.json` plus `smtp_password.txt`.
- Never print SMTP authorization codes. Log only success/failure metadata.

Startup guardrails:

- Do not invent optimizer commands. If the known entry is missing, search shallowly for existing `optimizer`, `upgrade`, `audience_test`, `release`, or `channel` files and ask for confirmation.
- Do not reset, clean, or revert files.
- Do not print secrets.
- For long-running daemons, prefer the project's `start-self-optimizer.ps1` or `run_self_optimizer.bat` wrapper and write logs to the project's existing log/state convention when available.
- For one-shot queue/validation tools, run the existing script once, summarize the output, and leave the project thread ready for follow-up optimization work.

## Thread Prompt Template

Use a concise initial prompt like this, adapted per project:

```text
你是这个项目的优化待命线程：{PROJECT_NAME}。

请使用 $token-efficient-workflow；如果这是 Quanlan/XGN 本机代码项目，也使用 $quanlan-code-workspace。
项目路径线索：{PROJECT_PATH_OR_UNKNOWN}

先只做轻量待命准备：
1. 确认当前工作目录、git status --short --branch、项目入口/README/关键配置的最小线索。
2. 不要修改文件，不要跑耗时任务，不要清理或重置任何状态。
3. 用简短中文回复：你已待命、你看到的项目路径/分支/脏区摘要、下一步需要我给什么优化目标。
```

## Safety

- Never reset, clean, delete, or revert files while setting up standby threads.
- Never print secrets from `.env`, key files, Feishu auth caches, browser profiles, or local config.
- If project identity is ambiguous, create the thread anyway but label the path as unknown and ask that thread to wait for confirmation.
- If fewer than three threads can be created, report which ones succeeded and why the rest failed.
