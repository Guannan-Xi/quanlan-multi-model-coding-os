---
name: root-cause-bugfix
description: Use for bug/failure/crash repair, repeated errors, source/root-cause fixes, or fallback code-impact work; avoid superficial workarounds, preserve invariants, verify the real workflow, and flag unrelated side effects.
---

# Root Cause Bugfix

When the user asks to fix a bug, repair a failure, stop a recurring error, or fix from the source, eliminate the cause instead of hiding the symptom.

## Bugfix Loop

1. Reproduce or identify the exact failure and expected behavior.
2. Trace where the bad state, wrong decision, missing invariant, fragile dependency, or slow path is introduced.
3. Fix the earliest layer that owns the invariant while keeping scope to the target path.
4. Do not use patch-only moves such as suppressing errors, skipping validation, broad retries, hardcoded samples, sleeps, or catch-all exceptions unless clearly temporary.
5. Add the narrowest useful prevention: test, assertion, validation, migration, benchmark, or regression check.
6. Verify the real workflow and compare changed files against the intended impact.

For any code/prompt/config edit, also follow `root-cause-change-default`. For high-risk cases, read `references/full_legacy_20260709.md`.
