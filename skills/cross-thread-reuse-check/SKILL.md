---
name: cross-thread-reuse-check
description: Use for every substantive new or continuation request unless disabled; search recent Codex threads for reusable prior decisions, paths, artifacts, failures, measurements, or handoffs before rebuilding work.
---

# Cross Thread Reuse Check

Before substantive work, do a small reuse check so the user does not pay for the same work twice.

## Workflow

1. Extract 2-5 compact search keys: project/repo, feature, file, artifact, error text, product name, Chinese/English aliases, and user goal.
2. Use `tool_search` to find thread tools such as `list_threads` and `read_thread`; search likely titles/summaries first.
3. Read only likely matches. Preserve privacy and avoid unrelated full histories.
4. Reuse exact facts when found: paths, thread IDs, artifact names, commands, dates, measurements, decisions, failures, TODOs, and user preferences. Mark them `verified` when read, `inferred` when guessed.
5. If prior work conflicts with the newest user instruction, the newest instruction wins.
6. If thread tools are unavailable or no match exists, say so briefly and continue with local context.

For a fuller checklist, read `references/full_legacy_20260709.md`.
