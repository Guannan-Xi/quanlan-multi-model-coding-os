---
name: quanlan-command-runner
description: Use for XGN/QuanLan Windows coding work when commands would otherwise require fragile PowerShell quoting, inline Python, Unicode/JSON handling, route checks, GLM worker packets, grep/read-structure, benchmark probes, or handoff/status writing. Prefer this skill before ad-hoc multi-line PowerShell.
---

# QuanLan Command Runner

Use this skill to keep PowerShell as a thin launcher. Complex inspection, JSON/UTF-8 parsing, GLM packet execution, route checks, and handoff writing should go through the fixed Python runner.

## Core Rule

Prefer:

```powershell
python C:\Users\XGN\.codex\tools\quanlan-runner\qlrun.py <command> <args>
```

Avoid ad-hoc PowerShell for complex logic:

- no Bash here-doc such as `python <<'PY'`
- no `cat <<EOF`
- no shell redirection for file edits
- no long inline scripts in `python -c`
- no repeated quoting/encoding experiments after one failure

If a command needs more than one line of logic, use `qlrun.py` or a temporary project script.

## Runner Path

```text
C:\Users\XGN\.codex\tools\quanlan-runner\qlrun.py
```

## Common Commands

Read code structure without dumping whole files:

```powershell
python C:\Users\XGN\.codex\tools\quanlan-runner\qlrun.py read-structure --file D:\path\main.js
```

Search safely with Unicode and path handling:

```powershell
python C:\Users\XGN\.codex\tools\quanlan-runner\qlrun.py safe-grep --root D:\path\project --pattern minimax
```

Check JSON with UTF-8/BOM tolerance:

```powershell
python C:\Users\XGN\.codex\tools\quanlan-runner\qlrun.py json-check --file D:\path\config.json
```

Check current model routes:

```powershell
python C:\Users\XGN\.codex\tools\quanlan-runner\qlrun.py route-check
```

Run a compact GLM worker packet:

```powershell
python C:\Users\XGN\.codex\tools\quanlan-runner\qlrun.py glm-packet --task .ai\glm-task.md --mode json --risk low
```

Write a compact handoff/status in the current workspace:

```powershell
python C:\Users\XGN\.codex\tools\quanlan-runner\qlrun.py handoff-write --dir . --target "..." --slice "..." --glm "used glm-5.2 partial" --verification "..."
```

## When To Fall Back

Use direct shell only for simple one-liners:

- `rg`
- `Get-ChildItem`
- `Get-Content` of small files
- `git status`
- `node --check`
- targeted test commands

After one shell syntax or encoding failure, switch to `qlrun.py`. After two failures on the same operation, safe-stop or write a handoff.

## Interaction With Other Skills

- `xgn-coding-operating-system`: use this runner before complex shell/Python snippets.
- `resource-budget-manager`: use this runner for bounded checks with short timeouts.
- `gpt55-headroom-glm-workforce`: use `glm-packet` as the preferred GLM launcher; GLM stays direct to `https://jisu.wbizh.top/v1`.
- `feishu-docs-ops` and model-connection work: use `safe-grep`, `json-check`, and purpose-built project scripts instead of hand-written PowerShell.

## Output Discipline

Keep runner output compact and machine-readable when possible. Do not print secret values. For environment variables, report configured/empty and route URLs only.
