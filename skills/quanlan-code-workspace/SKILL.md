---
name: quanlan-code-workspace
description: Use for local Quanlan/XGN code work; triggers include 我的代码库, D盘代码, quanlan-analyser, quanlan-feishu-assistant, xgn-assistant, 小猪理, GitHub projects.
---

# Quanlan Code Workspace

The user's main local code root on this Windows machine is:

`D:\Quanlan\Codes\Python`

Always check this root first when the user asks to work on their code, Quanlan projects, GitHub repos, or "my codebase" on this computer.

## Known Projects

- `quanlan-feishu-assistant`: `D:\Quanlan\Codes\Python\quanlan-feishu-assistant`
  - GitHub remote: `https://github.com/Guannan-Xi/quanlan-feishu-assistant.git`
  - Includes `.env`, `.feishu-permission-browser`, `node_modules`, Feishu scripts, dashboard files, logs, queues, and local auth/cache material.
- `quanlan-analyser`: `D:\Quanlan\Codes\Python\quanlan-analyser`
  - GitHub remote: `https://github.com/Guannan-Xi/quanlan-analyser.git`
  - Migrated from Codex workspace `eeglab-mne-1`.
  - May have local modifications in `outputs\eeglab-mne-mvp\app.js`, `index.html`, and `styles.css`.
- `xgn-assistant`: GitHub remote exists as `https://github.com/Guannan-Xi/xgn-assistant.git`.
  - Likely local folder: `D:\Quanlan\Codes\Python\很有脑子的小猪理`.
  - Verify with `git remote -v` before editing.

## Workflow

1. Use `$token-efficient-workflow` too when available.
2. Start with shallow checks:
   - `Get-ChildItem -LiteralPath 'D:\Quanlan\Codes\Python' -Force`
   - `git remote -v`
   - `git status --short --branch`
3. Prefer the mapped project path over Codex dated workspace copies.
4. Preserve `.env`, key files, browser auth caches, and untracked runtime state unless the user explicitly asks to clean or rotate them.
5. Never print secrets. Report only whether key/config files exist.
6. Before editing, inspect `git status` and avoid reverting user changes.

