---
name: quanlan-coding-operating-system
description: "Primary global dispatcher for QuanLan/XGN programming work. Trigger for every coding, debugging, implementation, refactoring, testing, deployment fix, project continuation, stuck-thread recovery, or multi-service task. Coordinates cross-thread reuse, context budgeting, task slicing, direct GLM module workers, Headroom checks when relevant, verification, and handoff."
---

# QuanLan Coding Operating System

This is the top-level dispatcher for QuanLan/XGN coding work. Use it before acting on any programming-related request.

It does not replace the lower-level skills. It decides how to combine them.

Default worker policy update: prefer `gpt55-headroom-glm-workforce` for bounded low-risk implementation/test/review packets. Do not route through worker Code by default when the user wants GPT-5.5 as architect and direct GLM as the cheap module worker.

For skill optimization, heartbeat inspection, cross-thread notification, Browser/control-plane work, use `skill-optimizer-control-plane` and a direct-route fresh thread when available. Ordinary coding threads should default back to Headroom.

## Always-on routing

For every programming-related request:

1. Use `cross-thread-reuse-check` briefly unless the user explicitly disables lookup.
2. Use `large-project-task-slicer` to choose one bounded slice.
3. Use `context-budget-guard` to set scope, files, verification, and stop condition.
4. Use `resource-budget-manager` to choose safe worker counts, timeouts, route/channel, and downgrade rules.
5. Use `quanlan-command-runner` before ad-hoc complex PowerShell, inline Python, JSON/UTF-8 handling, route checks, GLM packet launching, benchmark probes, or handoff/status writing.
6. Use `xgn-multi-model-coding-os` as the default multi-model router.
7. Use `gpt55-headroom-glm-workforce` for bounded code/test/diff worker packets.
8. Use `handoff-before-compaction` before stopping, interruption, risky continuation, or context growth.
9. Use `headroom` as the default token-saving route; check health only when routing, proxy health, stuck thinking, or Headroom itself is relevant.

## Role split

Codex/GPT owns:

- requirements interpretation
- architecture and contracts
- task slicing
- worker packet design
- integration review
- final acceptance
- user-facing explanation

direct GLM module workers own:

- bounded implementation packets
- bounded code review packets
- localized tests or scripts
- mechanical refactors inside allowed files

GLM workforce-first rule:

- Every non-trivial slice should launch at least one GLM packet unless a hard skip condition applies.
- For independent subtasks, prefer 2 GLM workers by default and 3 when healthy.
- Allow 4 only for short, independent, low-risk outputs with healthy resources.
- Codex/GPT should spend its slow calls on architecture, packet design, review, integration, and final judgment.
- If skipping GLM, record: skipped reason, why GPT/Codex direct is cheaper, and what would have been delegated.
- Quality gate: GLM drafts can be parallel, but Codex merge/acceptance must be serial, reviewed, diff-inspected, verified, and recorded.

External workers must not own architecture, broad scope, final acceptance, or unrelated refactors.

## Work mode selection

Choose the smallest mode that fits:

### Mode A: tiny coding task

Use when the change is one obvious edit or a read-only inspection.

- Codex may implement directly.
- Still use GLM for a reviewer/checklist if the output is reusable.
- Skip GLM only for tiny no-reuse edits and record the three skip fields when the slice is non-trivial.

### Mode B: small bounded bugfix

Use when there is one module or 1-3 files.

- Codex defines the slice.
- Use one direct GLM worker minimum; use two if test/report/checklist can run independently.
- Codex reviews the diff/result and validates.

### Mode C: medium feature/repair

Use when frontend/backend/tests or multiple independent modules are involved.

- Codex defines contracts first.
- Launch 2-3 direct GLM workers by default if file boundaries are independent.
- Integrate after the worker wave.

### Mode D: large project recovery

Use when inheriting stuck threads, multi-project work, deployment, or browser validation.

- Old threads are read-only sources.
- New work proceeds in slices.
- Launch GLM workers in waves of 2-3 by default; allow 4 only for short independent outputs. Do not use 5-6 unless the user explicitly asks and resources are verified healthy.
- Write or update a handoff at the end of each slice, then continue automatically when safe.





## Thread scheduling modes

Do not let every project thread run full-speed at the same time. Assign each active thread one mode:

```text
active-main    exactly one main development thread
active-verify  at most one verification/observer thread
queued         waiting; no autonomous work except reading handoff/backlog
read-only      reference only; never edits or starts services
```

Default limits:

- Only 1 `active-main` at a time.
- Only 1 `active-verify` at a time.
- Other project threads should be `queued` or `read-only`.
- A queued thread may accept instructions but should not start long work until promoted.

If several threads are running, prefer this order:

1. User-facing output/product polish as `active-main`.
2. Model/service health check as `active-verify`.
3. Already-fixed or lower-risk UI work as `queued`.

Record the mode in handoff.

## Backlog discipline

Large work must use a backlog instead of relying on chat memory.

Preferred files:

```text
CODEX_BACKLOG.md
CODEX_HANDOFF.md
```

If writing inside the real project is not appropriate, place them in the Codex workspace for that thread.

Each backlog item should include:

```text
Goal:
Scope:
Allowed files:
Verification:
Worker strategy:
Auto-executable: yes/no
Blockers / stop conditions:
```

## Target boundary rule

Automatic slice chaining may continue only inside the current high-level target.

If the task changes from a bugfix to product polish, from one project to another, or from verification to deployment, create or update backlog and start a new target slice. Do not silently merge the new target into the old chain.

Examples:

- B-image fallback bugfix -> finished bugfix target.
- "Polish culture content to viral quality" -> new product-polish target/backlog.
- Model-library dedupe -> finished data integrity target.
- Real image/TTS provider probes -> new provider-readiness target.

## Non-blocking external worker policy

worker participates in the strategy but must not stall Codex.

Timeout defaults:

```text
reviewer: 90 seconds
small worker: 180 seconds
large worker: 300 seconds
```

A worker attempt is useful only if it returns at least one of:

- specific review conclusion
- concrete file changes
- validation results
- precise risk or failing line/function

If an external worker times out, asks an interactive question, returns no useful result, or leaves a runaway process:

1. record the attempt in handoff,
2. clean up the process if safe,
3. continue the slice in Codex,
4. do not retry the same packet unless the user explicitly asks.


## Extreme optimization rules

These rules are based on failures observed in the inherited self-media, EEG, and cyber-office threads.

### Route/API discovery before guessing

Do not guess API endpoints or action names after the first miss.

- First miss: inspect route/action dispatch code with targeted search.
- Use exact route definitions or handler branches before the next call.
- Prefer a small Python route-discovery script over repeated Invoke-WebRequest guesses.
- Record discovered endpoints in the handoff so later slices do not rediscover them.

### Verification ladder

Use the cheapest proof first:

1. Static/syntax check.
2. Direct helper/function monkeypatch check.
3. Local API call with known route.
4. Browser/DOM validation.
5. Full workflow.
6. Deployment/remote validation.

Do not jump to full workflow when a monkeypatch or route-level check proves the slice.

### Browser validation discipline

- Write Playwright/DOM validation to a temporary `.cjs` or `.js` file.
- Do not embed browser scripts in PowerShell here-strings.
- Use unique ports and separate stdout/stderr logs.
- Always clean up temporary server processes.
- Validate a single UI assertion per slice before expanding.

### direct GLM worker reliability

- Prefer `C:\Users\XGN\.codex\scripts\glm-module-worker.py` for bounded code/test/diff packets.
- Use cache, metrics, strict output modes, and risk-based model routing.
- If GLM returns noisy output once, shrink the packet or let Codex finish the slice.
- Do not route through worker Code; this strategy has removed worker workers.

### Handoff as cache

Handoff is not just a final report. Use it as a cache for:

- discovered endpoints/actions
- known bad commands
- validation scripts that worked
- route names and payload shapes
- why external workers were used or skipped


## Shell execution policy on Windows

For Windows coding work, avoid making PowerShell carry complex logic.

- Prefer `quanlan-command-runner` and its fixed runner:

```powershell
python C:\Users\XGN\.codex\tools\quanlan-runner\qlrun.py <command> <args>
```

- Use PowerShell for simple inspection commands only.
- Use Python scripts for long prompts, JSON, UTF-8 text edits, worker execution, and multi-step orchestration.
- Prefer `qlrun.py` commands such as `read-structure`, `safe-grep`, `json-check`, `route-check`, `glm-packet`, and `handoff-write` before writing one-off shell scripts.
- Prefer the Python GLM helper: `C:\Users\XGN\.codex\scripts\glm-module-worker.py`.
- Never use Bash here-doc syntax such as `python <<'PY'` or `cat <<EOF` in PowerShell.
- Switch away from PowerShell after two quoting/encoding/tooling failures in the same slice.

## Automatic slice chaining

Default behavior for large tasks is automatic continuation, not manual stop-after-each-slice.

After a slice finishes, Codex should automatically start the next slice when all are true:

- The current slice verification passed or produced a clearly parked external blocker.
- The next slice is implied by the current high-level target, backlog, or handoff.
- The next slice stays in the same project and same high-level objective. If it changes target, create/update backlog and re-slice first.
- Resource health is acceptable: no obvious runaway process, memory pressure, or repeated tool timeouts.
- The next slice can be described with Scope / Files / Verification / Stop when.

Before starting the next slice, update the handoff briefly, then continue without asking the user.

Stop and ask the user only when:

- The next step changes product direction or architecture.
- A deployment, data deletion, credential change, paid API use, or destructive operation is needed.
- The work crosses into a different project not covered by the original goal.
- Two consecutive slices fail verification for different root causes.
- A command/tool times out twice on the same operation.
- The implementation would exceed the hard limits for a safe slice and cannot be split.
- direct GLM workers are unavailable and the task explicitly depends on external worker review.

## Automatic large-task loop

Use this loop for user requests such as "run until done", "auto continue", "fix completely", "do not ask me for every slice", or when the user clearly wants a large task completed autonomously:

1. Build or read the task backlog.
2. Pick the highest-priority next slice.
3. State a one-line slice header.
4. Execute with the selected Worker strategy.
5. Verify narrowly.
6. Update handoff.
7. If safe, continue to the next slice automatically.
8. Stop only on completion or a stop-and-ask condition.

Keep user updates concise during the loop. Do not wait for the user to say "continue" between safe slices.

## Default slice contract

Before substantial edits, state or internally enforce:

```text
Scope: <one observable outcome>
Files: <likely 1-4 primary files>
Verification: <1-3 checks>
Stop when: <clear condition>
Non-goals: <what is parked>
Worker strategy: <reviewer / 1 worker / 2-3 workers / skipped with reason>
```

## Hard limits

Default per slice:

- one main outcome
- one project
- preferably 1-4 primary files
- at most 2 service restarts
- at most 1 browser validation pass before reassessing
- no deployment unless it is the explicit slice
- no broad refactor during bugfix slices

Create a handoff and stop/re-slice when:

- the issue turns into another issue
- browser validation fails for two different reasons
- more than 4 primary files become necessary
- a command times out twice
- the user repeatedly says continue after interruptions
- the turn becomes mostly waiting/log polling

## Stuck-thread inheritance

When continuing work from stuck conversations:

1. Read only the recent summary and any handoff.
2. Do not continue the old long turn directly.
3. Select one first slice.
4. Apply direct GLM worker strategy for that slice when a bounded packet is useful; otherwise keep the slice Codex-only.
5. Save or update a compact handoff, then automatically continue to the next safe slice unless a stop-and-ask condition is met.

## Handoff format

Use this compact shape:

```text
Current target:
Changed files:
Verified:
Still failing:
Next first command:
Do not redo:
Workers used/skipped:
```

## Reporting style

Keep user updates short. Report:

- selected slice
- worker strategy
- changed files
- verification results
- next safe step

Do not flood the user with full logs unless the exact log text is the deliverable.

## Control-plane routing rule

Some Codex Desktop capabilities are control-plane tools, not ordinary coding tools: thread management (`codex_app.*`), Browser/in-app validation tools, web/tool search, and Node REPL helpers. If a task depends on these tools, verify that the current route exposes them before entering a long reasoning or automation loop.

Current known failure mode on XGN Windows setup: Headroom/OpenAI-compatible relay may sanitize unsupported Responses tools and drop Codex Desktop-only tools. Symptoms include stuck thinking, inability to inspect/send messages to threads, or Browser validation never starting.

For stuck-thread recovery, heartbeat inspection, or cross-thread coordination:

- Prefer doing the control-plane action in a Codex session that has native desktop tools available.
- If only shell is available, report that thread-tool inspection is unavailable instead of pretending to inspect threads.
- Do not launch long worker/Browser/thread-management chains through a route that has just logged dropped `codex_app`, Browser, web_search, or Node REPL tools.
- Keep the fix loop bounded: one health check, one diagnosis, one proposed skill/config change.

## Resource/API budget policy

For coding work, call `resource-budget-manager` before worker waves, Browser validation, service restarts, or recovery of stuck threads.

Use the observed XGN bottlenecks as defaults:

- If Headroom optimized context is still above about 25k tokens, split the turn or write handoff before adding workers.
- If Headroom logs dropped desktop tools, do not attempt thread/Browser/control-plane actions through that route.
- Keep GLM/consultant worker waves at 1-3 by default; 4 is an exceptional cap, not the norm.
- Require structured worker summaries; do not import full worker logs into Codex context.
- Browser validation is a scarce resource: one pass, then reassess.
- Prefer deterministic local scripts for route discovery, log counting, duplicate detection, and API probing.

### Throughput formula

Maximize:

```text
useful verified slices per hour
```

not:

```text
number of concurrent model calls
```

A worker wave is successful only if Codex can integrate and verify it without growing the context beyond the next slice boundary.

