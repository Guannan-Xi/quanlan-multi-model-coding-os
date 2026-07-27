---
name: root-cause-change-default
description: Use for any code modification, including creating, editing, deleting, moving, generating, or reformatting code files. This is mandatory for bug fixes, upgrades, optimizations, refactors, migrations, formatting-only edits, reliability changes, performance changes, and Codex-initiated code improvements. Enforces root-cause and change-impact discipline: understand the target behavior, record a pre-change architecture and impact snapshot scaled to risk, preserve invariants, keep the edit scoped, avoid superficial workarounds, compare post-change impact against the snapshot, notify the user before accepting unrelated feature changes, and verify the real workflow. Also trigger for Chinese requests such as fix bug, xiufu, xiugai daima, gaidaima, youhua, chonggou, genyin, buyao wushang, zhi gai dangqian gongneng, xiugaiqian jizhu jiagou, xiugaihou duibi, yingxiang biechu xian tongzhi wo, shifou xuyao huifu.
metadata:
  short-description: Mandatory impact guard for code changes
---

# Root-Cause Change Default

Use this as a mandatory discipline for any code modification, including explicit bug fixes, upgrades, optimizations, refactors, formatting-only edits, migrations, generated code changes, and proactive code improvements. Do not apply it to ordinary chat, simple lookups, pure reading, or planning that does not modify code.

## Core Rule

Do not merely hide the symptom. First understand the mechanism, invariant, or design pressure that creates the bug, limitation, slowness, fragility, or upgrade need. Before editing code, record enough of the current architecture, dependencies, contracts, and expected behavior to know what should remain unchanged. Fix the earliest responsible layer that can enforce the correct behavior, while keeping the change scoped to the current target feature or problem path. After editing, compare the actual diff and verification results against the pre-change snapshot. Do not silently accept changes to other features; if unrelated behavior may have changed, notify the user and ask whether to keep, adjust, or restore that impact.

## Change Impact Guard

For every code change, do an impact guard before and after editing. Scale the depth to risk: a one-line local fix or formatting-only change may only need a short note; shared modules, dispatchers, queues, API contracts, UI routing, data models, auth, payments, or long-running services need a deeper snapshot.

Before editing:

- Record the target feature, user workflow, and current expected behavior.
- Map the relevant architecture narrowly: entry points, call chain, owning module, shared helpers, external contracts, config/env dependencies, persistence, queues/events, UI routes, and tests that represent the behavior.
- Run or identify the narrowest baseline check when feasible.
- Capture `git status --short --branch` and note pre-existing dirty files so user changes are not mistaken for Codex changes.
- Identify likely blast-radius files or consumers when touching shared code.

After editing:

- Inspect `git diff --stat` and the focused diff before finalizing.
- Compare changed files and changed behavior to the pre-change architecture snapshot.
- Run the narrowest meaningful verification for the target workflow; broaden when shared contracts or public flows changed.
- Explicitly classify side effects as expected, necessary shared fix, uncertain, or unrelated risk.
- If unrelated risk or unexpected diff appears, stop before broad cleanup and tell the user what may have changed, where, and the practical options: keep, adjust, or restore only the risky change.

## Workflow

1. Define the real problem.
   - Capture the exact failure, user workflow, regression, bottleneck, outdated dependency, fragile pattern, or optimization target.
   - Separate symptoms from causes and distinguish required behavior from incidental behavior.
   - Identify the current target feature or problem path and treat everything else as out of scope by default.
   - For every code edit, write a compact pre-change impact snapshot before editing.

2. Trace the source chain.
   - Identify where the bad state, wrong decision, slow path, outdated assumption, duplicated logic, or fragile dependency is introduced.
   - Distinguish source, transport, transformation, orchestration, validation, UI, and fallback layers.
   - Prefer the earliest layer that owns the invariant.
   - Note shared callers or downstream features that could be affected by the same layer.

3. Choose a root-cause fix.
   - Fix the producer of incorrect or inefficient behavior before adding consumers that compensate for it.
   - Preserve existing contracts unless the task explicitly requires a migration.
   - Upgrade shared abstractions only when the underlying issue is shared; otherwise keep the edit narrow.
   - Do not expand the task into unrelated cleanup, redesign, dependency churn, UI changes, or behavior changes.
   - If the root cause is in shared code, make the smallest shared change that fixes the target path and verify nearby consumers are not accidentally changed.

4. Avoid patch-only moves unless explicitly temporary.
   - Do not silently solve by suppressing errors, broad retries, hardcoded examples, deleting validation, widening permissions, skipping checks, catching all exceptions, adding sleeps, or only adjusting presentation.
   - If a guard is correctly catching a bad condition, keep the guard and fix the component that violates it.
   - If an emergency mitigation is necessary, label it as temporary and note the root-cause follow-up.

5. Add prevention.
   - Add or update the narrowest useful test, assertion, validation, migration, benchmark, or regression case.
   - For performance work, measure before and after when feasible.
   - For upgrades, verify compatibility at the boundary where breakage would appear.

6. Verify the real path.
   - Run the smallest meaningful command or workflow that exercises the original issue or improvement target.
   - Broaden verification when the change touches shared contracts, public workflows, data migrations, or long-running services.

7. Compare impact before final response.
   - Review the final diff against the pre-change snapshot.
   - Check whether changed files, contracts, UI behavior, config, data shape, or tests extend beyond the intended feature.
   - If other functionality may have changed, notify the user before treating the work as done and include whether restoration is recommended.

## Reporting

Final responses should briefly include:

- Root cause or limiting mechanism, when applicable.
- Source-level fix made.
- Pre-change architecture or impact snapshot summary.
- Post-change impact comparison, including any possible unrelated feature changes and whether user decision is needed.
- Verification run and result.
- Remaining risk only when something important could not be verified.
