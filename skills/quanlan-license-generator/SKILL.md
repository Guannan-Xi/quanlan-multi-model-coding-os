---
name: quanlan-license-generator
description: Generate Quanlan neurorecorder/C64RS license text from local Python using machine code and optional validity days; use for license/licence requests.
metadata:
  short-description: Generate Quanlan license text
---

# Quanlan License Generator

Use this skill when a user or Feishu message asks to generate a license/licence for Quanlan neurorecorder/C64RS software from an effective identifier/machine code.

## Inputs

- Machine/effective identifier format:
  `89BB-5771-4FAD-6E2F-9110-A76A-65BA-FB06`
- Optional validity days, for example `333天`, `有效期333天`, `days 333`.
- Default validity is `365` days if no days are supplied.

## Local Tool

Preferred path is the no-GUI direct Python generator:

```text
C:\Users\XGN\.agents\skills\quanlan-license-generator\scripts\generate_license_direct.py
```

It implements the AES generation directly, enables all features by default, prints only the `b'...'` license text, and does not show windows or require UAC.

Legacy GUI tool path, kept only as fallback/manual comparison:

```text
D:\Quanlan\产品和公司资料\C64RS\license_tool\license_gen.exe
```

Do not rely on manual clipboard reading when direct generation is available.

## Command

Preferred Feishu/worker path:

```powershell
C:\Users\XGN\miniconda3\python.exe C:\Users\XGN\.agents\skills\quanlan-license-generator\scripts\generate_license_direct.py --text "请生成 89BB-5771-4FAD-6E2F-9110-A76A-65BA-FB06 有效期300天"
```

Or explicit machine code/days:

```powershell
C:\Users\XGN\miniconda3\python.exe C:\Users\XGN\.agents\skills\quanlan-license-generator\scripts\generate_license_direct.py --machine-code "89BB-5771-4FAD-6E2F-9110-A76A-65BA-FB06" --days 333
```

The script prints only the license text to stdout on success.

## Feishu Bot Handling

When integrating with `feishu-docs-ops`:

1. Detect a machine code with regex:
   `\b(?:[A-Fa-f0-9]{4}-){7}[A-Fa-f0-9]{4}\b`
2. Parse validity days if present; otherwise use 365.
3. Generate the license with `generate_license_direct.py`; do not launch the GUI tool unless explicitly debugging.
4. Reply to the original Feishu message with:
   - short confirmation including days,
   - generated licence content in a code block or plain text if Feishu strips formatting.
   - Preserve the generated content exactly, including a leading `b'...'` wrapper when the tool writes that format. Do not strip it.
5. Mention or reply to the requester by using Feishu `reply` to the original message.

Safety boundary:

- This is an owner-authorized operational action, not a knowledge-base query.
- Do not create, edit, move, or delete Feishu docs for this task.
- Do not expose app secrets or token files.
- If generation fails because `pycryptodome`/`Crypto` is missing, install/use the configured Python environment with `pycryptodome`.
- If direct generation fails, report the failure clearly instead of inventing a license.

## Notes

The direct generator is adapted from `C:\Users\XGN\Downloads\license_gen.py`. The older GUI automation scripts remain in `scripts/` only as fallback/debug tools.
