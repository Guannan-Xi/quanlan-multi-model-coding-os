---
name: root-cause-change-default
description: Mandatory for code/prompt/config changes, bug fixes, refactors, optimizations, migrations, and Chinese requests like 修复/修改代码/优化/重构; capture impact before editing, fix root cause, verify, and flag unrelated side effects.
metadata:
  short-description: Mandatory impact guard for code changes
---

# Root-Cause Change Default

Use this for any code, prompt, config, deployment, behavior, formatting, refactor, migration, or generated-code change.

## Core Rule

Understand the mechanism before editing. Fix the earliest responsible layer that owns the invariant, keep the change scoped, and compare the final diff against the intended workflow.

## Required Guard

Before editing:

- Identify the target feature/workflow and expected behavior.
- Map the narrow architecture: entry point, call chain, owner module, shared helpers, contracts, config/env, persistence/queues/events/UI routes, and relevant tests.
- Capture `git status --short --branch` when a repo exists and note pre-existing dirty files.
- Run or identify the narrowest baseline check when feasible.
- Name likely blast-radius files or consumers for shared code.

While editing:

- Prefer producer/root fixes over consumer workarounds.
- Preserve existing contracts unless migration is requested.
- Avoid suppressing errors, broad retries, hardcoded examples, sleeps, skipped validation, widened permissions, or catch-all fixes unless explicitly temporary.
- Do not expand into unrelated cleanup or feature changes.

After editing:

- Inspect diff/stat or equivalent changed-file list.
- Run the smallest meaningful verification; broaden for shared/public behavior.
- Classify side effects as expected, necessary shared fix, uncertain, or unrelated risk.
- If unrelated risk appears, stop and tell the user the practical options.

For high-risk shared systems, read `references/full_legacy_20260709.md`.
