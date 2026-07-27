---
name: root-cause-bugfix
description: Use whenever the user asks to fix a bug, repair a failure, solve repeated errors, stop recurring crashes, or fix something from the source/root cause instead of applying superficial workarounds. Also use for any code modification when no more specific code-impact skill is available, including creating, editing, deleting, moving, generating, or reformatting code files. Mandatory for code changes: inspect the target behavior, capture a pre-change architecture and impact snapshot scaled to risk, preserve invariants, keep the edit scoped, avoid patch-only fixes, compare post-change impact against the snapshot, notify the user before accepting unrelated feature changes, and verify the real workflow. Trigger for Chinese requests such as fix bug, xiufu bug, genyin xiufu, cong yuantou xiufu, buyao toutong yi tou jiaotong yi jiao, buyao wushang, xiugai daima, gaidaima, youhua, chonggou, xiugaiqian jizhu jiagou, xiugaihou duibi, yingxiang biechu xian tongzhi wo.
---

# Root Cause Bugfix

When the user asks to fix a bug, treat the goal as eliminating the cause, not merely making the current symptom disappear.

When any code file will be created, edited, deleted, moved, generated, or reformatted and no more specific code-impact skill is available in the current runtime, also apply this skill as the mandatory code impact guard.

## Mandatory Code Impact Guard

For every code change, perform a before/after impact check. Scale depth to risk: a one-line local fix or formatting-only edit can have a compact note; shared modules, dispatchers, queues, API contracts, UI routing, data models, auth, payments, or long-running services need a deeper snapshot.

Before editing:

- Capture `git status --short --branch` and note pre-existing dirty files.
- Record the target feature, user workflow, and expected behavior.
- Map the relevant architecture narrowly: entry points, call chain, owning module, shared helpers, external contracts, config/env dependencies, persistence, queues/events, UI routes, and tests.
- Identify likely blast-radius files or downstream consumers when touching shared code.
- Run or identify the narrowest baseline check when feasible.

After editing:

- Inspect `git diff --stat` and the focused diff before finalizing.
- Compare changed files and behavior against the pre-change snapshot.
- Run the narrowest meaningful verification for the target workflow; broaden when shared contracts or public flows changed.
- Classify side effects as expected, necessary shared fix, uncertain, or unrelated risk.
- If unrelated behavior may have changed, tell the user what may have changed and ask whether to keep, adjust, or restore that impact.

## Required Workflow

1. Reproduce or inspect the exact failure path first.
   - Preserve the concrete error, command, message id, input, stack trace, file path, or user workflow that exposes the bug.
   - If the failure cannot be reproduced locally, identify the closest observable evidence before editing.
   - For non-bug code changes, inspect the target behavior and record the pre-change impact snapshot before editing.

2. Trace the source chain.
   - Find where the bad state, bad data, wrong link, wrong decision, race, or exception is introduced.
   - Distinguish source, transport, transformation, and final guard/validator layers.
   - Prefer fixing the earliest responsible layer that can enforce the correct invariant.
   - Note shared callers or downstream features that could be affected by the same layer.

3. Avoid patching only the symptom.
   - Do not solve by only retrying, suppressing errors, widening permissions, deleting validation, hardcoding one failed example, or adding another compensating workaround unless that is explicitly the intended invariant.
   - If a guard catches the failure correctly, keep the guard and fix the producer that violates it.
   - Keep the edit scoped to the target feature unless a shared fix is required by the verified cause.

4. Add a prevention mechanism.
   - Add or update the narrowest useful test, regression case, validation, normalization, or deterministic fallback.
   - For data/link/permission bugs, verify both allowed and disallowed cases.

5. Verify the real workflow.
   - Run the smallest meaningful command that proves the original failure path or requested behavior works.
   - If the system is long-running, restart or refresh only the needed process and confirm the new code path is active.

6. Compare impact before final response.
   - Review final diff against the pre-change snapshot.
   - Check whether changed files, contracts, UI behavior, config, data shape, or tests extend beyond the intended feature.
   - If other functionality may have changed, notify the user before treating the work as done and include whether restoration is recommended.

## Reporting

In the final response, briefly include:

- Root cause or target behavior.
- Pre-change architecture or impact snapshot summary.
- Fix: what changed at the source.
- Post-change impact comparison, including possible unrelated feature changes and whether user decision is needed.
- Verification: exact command or workflow checked.
- Remaining risk: only if something could not be verified.
