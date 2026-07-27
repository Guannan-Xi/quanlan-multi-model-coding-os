---
name: local-dev-before-code-change
description: Global default skill. Use for every task in any conversation that may modify code, scripts, configs, deployment files, prompts used by code, or production behavior. Requires working against a local development version when available, asking before modifying if no local development version can be found, and asking after changes whether to push or deploy the change to the online/production version.
metadata:
  short-description: Guard code edits with local-dev and online-push confirmation
---

# Local Dev Before Code Change

Use this skill as a global guardrail for every code-modifying task in every project and conversation.

## Required Workflow

1. Before editing code, identify the local development target.
   - Prefer the existing local repository, dev branch, dev server, test app, or staging/dev configuration.
   - If multiple plausible targets exist, choose the one that clearly matches the user's request and mention the assumption briefly.

2. If no local development version can be found, stop before changing files and ask the user whether to proceed with the modification anyway.
   - Keep the question direct.
   - Do not modify online/production-only code until the user confirms.

3. Make changes only in the local development target unless the user explicitly approves another target.
   - Do not push, deploy, sync, or overwrite online/production files as part of the edit.
   - Preserve unrelated local changes.

4. After modifying code, run the local development version or the narrowest meaningful local verification.
   - Use the repo's dev command, local server, test script, smoke test, lint, or direct script execution as appropriate.
   - If running the local dev version is impossible, report the exact blocker and the closest verification that did run.

5. After changes and verification, ask the user whether they want the change pushed, deployed, or applied to the online version.
   - Do not push or deploy without the user's explicit confirmation in the current conversation.
   - In the final response, include the confirmation question whenever code was changed.

## Final Response Pattern

For code changes, keep the close-out concise:

- local development target used
- files changed
- verification run and result
- remaining risk, if any
- ask the user, in their language, whether to push, deploy, or apply the change to the online version
