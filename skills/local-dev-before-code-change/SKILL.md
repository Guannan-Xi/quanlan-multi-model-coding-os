---
name: local-dev-before-code-change
description: Global guard for code/script/config/prompt/production-behavior edits; work on local dev when available, do not modify production-only targets or push/deploy without explicit confirmation, and verify locally.
metadata:
  short-description: Guard code edits with local-dev and online-push confirmation
---

# Local Dev Before Code Change

Use this guard for any task that may modify code, scripts, configs, deployment files, code-used prompts, or production behavior.

## Required Workflow

1. Identify the local development target: repo, dev branch, dev server, test app, staging/dev config, or local user config.
2. If only an online/production target exists, stop before editing and ask the user whether to proceed.
3. Change only the local target unless the user explicitly approves another target.
4. Do not push, deploy, sync, or overwrite online/production without explicit confirmation in the current conversation.
5. Preserve unrelated local changes.
6. After edits, run the narrowest meaningful local verification and report any blocker.
7. Ask whether the user wants the change pushed, deployed, or applied online when such a step exists.

For uncommon deployment edge cases, read `references/full_legacy_20260709.md`.
