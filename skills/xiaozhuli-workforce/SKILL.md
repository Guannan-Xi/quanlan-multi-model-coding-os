---
name: xiaozhuli-workforce
description: Start/coordinate Xiaozhuli workforce threads for 小猪理起来干活/开工/开始干活; reuse/pin project threads and prepare local service context.
---

# Xiaozhuli Workforce

Use this skill when the user expresses that Xiaozhuli should start working.

## First Check

Run `C:\Users\XGN\.headroom\headroom-status.ps1` before creating threads. If Headroom is not enabled, run `C:\Users\XGN\.headroom\start-headroom.ps1`.

## Projects

- 自媒体小猪理
  - development: `D:\Quanlan\Codes\Python\xgn-assistant`
  - release: `D:\Quanlan\Codes\Python\xgn-assistant-release`
- 全澜小猪理
  - development: `D:\Quanlan\Codes\Python\quanlan-feishu-assistant`
  - release: `D:\Quanlan\Codes\Python\quanlan-feishu-assistant\dist`
- 脑电分析平台
  - development: `D:\Quanlan\Codes\Python\quanlan-analyser-official`
  - release: `D:\Quanlan\Codes\Python\quanlan-analyser-official\outputs\eeglab-mne-release`
  - legacy/reference copy: `D:\Quanlan\Codes\Python\quanlan-analyser`
- 郤冠楠的赛博办公室
  - development: `D:\Quanlan\Codes\Python\xgn-cyber-office`
  - github: `https://github.com/Guannan-Xi/xgn-cyber-office`
  - local URL: `http://127.0.0.1:8765/`
  - relevant files include `xiaozhuli-dashboard.mjs`, `start-dashboard.cmd`, `start-xiaozhuli.ps1`, and `xiaozhuli-ui\`

## Thread Reuse And Creation

First search existing threads with `codex_app.list_threads` for these exact titles:

- `自媒体小猪理开发`
- `全澜小猪理开发`
- `脑电分析平台开发`
- `郤冠楠赛博办公室开发`

If all four exist, reuse them. Send each existing thread a short follow-up with `codex_app.send_message_to_thread`:

`小猪理起来干活了。请继续保持待命，确认项目状态、当前工作目录、本地入口 http://127.0.0.1:8765/，并等待下一条具体开发指令。不要回滚未提交改动。`

If any title is missing, create only the missing thread(s). Do not duplicate a thread whose exact title already exists.

Create four separate Codex threads with `codex_app.create_thread`. Use local project targets when the app has saved projects for these paths; otherwise use projectless targets and make the path explicit in the prompt.

Use these initial prompts:

1. 自媒体小猪理:
   `准备开发自媒体小猪理。工作目录是 D:\Quanlan\Codes\Python\xgn-assistant，发布版参考 D:\Quanlan\Codes\Python\xgn-assistant-release。本地统一入口 http://127.0.0.1:8765/。先检查项目状态、启动方式、开发/发布差异，并等待进一步开发指令。不要回滚未提交改动。`
2. 全澜小猪理:
   `准备开发全澜小猪理。工作目录是 D:\Quanlan\Codes\Python\quanlan-feishu-assistant，发布版在 dist。本地统一入口 http://127.0.0.1:8765/。先检查项目状态、启动方式、飞书/网页服务边界，并等待进一步开发指令。不要回滚未提交改动。`
3. 脑电分析平台:
   `准备开发脑电分析平台。工作目录是 D:\Quanlan\Codes\Python\quanlan-analyser-official，发布版在 outputs\eeglab-mne-release，旧参考副本在 D:\Quanlan\Codes\Python\quanlan-analyser。本地统一入口 http://127.0.0.1:8765/。先检查 dev/release/mvp 结构、启动方式、测试入口，并等待进一步开发指令。不要回滚未提交改动。`
4. 郤冠楠的赛博办公室:
   `准备开发郤冠楠的赛博办公室。工作目录是 D:\Quanlan\Codes\Python\xgn-cyber-office，GitHub 仓库是 https://github.com/Guannan-Xi/xgn-cyber-office，本地入口 http://127.0.0.1:8765/。重点查看 xiaozhuli-dashboard.mjs、xiaozhuli-ui、start-dashboard.cmd、start-xiaozhuli.ps1，先检查现状并等待进一步开发指令。不要回滚未提交改动。`

After creating missing threads, always rename them to:

- 自媒体小猪理开发
- 全澜小猪理开发
- 脑电分析平台开发
- 郤冠楠赛博办公室开发

Then pin all four threads with `codex_app.set_thread_pinned`.

Report newly created thread ids using `::created-thread{threadId="..."}` directives if thread creation was actually performed. For reused threads, report their titles and ids in normal text.

## Known Active Threads

The following threads were created on 2026-06-15 and renamed/pinned:

- 自媒体小猪理开发: `019ecb51-f0c2-75f1-8e27-852189b657b9`
- 全澜小猪理开发: `019ecb51-f748-7ae0-b9be-f0be82f61fd6`
- 脑电分析平台开发: `019ecb51-fd1e-7941-a33f-7567f85d448b`
- 郤冠楠赛博办公室开发: `019ecb52-0356-76d0-b8c6-20ab3f3903e5`

Prefer searching by exact title over trusting these ids blindly, because users may archive, rename, or recreate threads later.

## Cleanup Rules

Do not delete project directories by default. Retire old duplicates by moving them into `D:\Quanlan\Codes\Python\_retired_projects_YYYYMMDD`.

Current retained layout:

- `xgn-assistant` is the development version.
- `xgn-assistant-release` is the release version.
- `xgn-assistant-test` was retired to `D:\Quanlan\Codes\Python\_retired_projects_20260615\xgn-assistant-test`.
- `quanlan-analyser-official` is the primary brain-analysis platform.
- `quanlan-analyser` is a legacy/reference copy unless the user explicitly asks to restore it as active development.
