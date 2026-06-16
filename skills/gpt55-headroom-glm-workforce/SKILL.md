---
name: gpt55-headroom-glm-workforce
description: "QuanLan? coding strategy skill: GPT-5.5/Codex is the architect and verifier, Headroom compresses GPT context, and direct GLM acts as a bounded module workforce for low-risk code/test/diff drafts without worker Code. Use for programming tasks where the goal is to maximize verified slices per GPT call."
---

# GPT-5.5 Architect + Headroom Context Saver + GLM Module Workforce

This skill uses `Codex -> Headroom -> GLM` worker routing for bounded implementation help.

Target architecture:

```text
Codex / GPT-5.5 = architect, repository reader, shell runner, debugger, integrator, reviewer, final editor
Direct GLM API   = cheap bounded module/code/test/diff draft worker
worker Code      = removed from this strategy
```


## Headroom token-saving integration

Default QuanLan? cost-saving route for ordinary coding:

```text
Codex Desktop -> Headroom -> GPT-5.5 architect/integrator
Codex local helper -> Headroom -> GLM endpoint -> bounded module draft
```

Use Headroom to reduce GPT/Codex context cost. GLM helper also defaults to Headroom via `GLM_BASE_URL=http://127.0.0.1:8787/v1`, but Codex must still avoid forwarding the full Headroom-expanded conversation to GLM. Codex must extract a compact worker packet first.

Recommended flow:

1. Keep global Codex route on Headroom for ordinary coding threads.
2. Codex reads/searches the repo and forms a small slice.
3. Codex prepares a compact GLM task file with only the relevant snippets/contracts.
4. GLM returns code/diff/JSON.
5. Codex reviews the result against the real repo, applies only safe edits, and runs local verification.

Do not use GLM as a second long-context reader. The point is:

```text
Headroom saves GPT context tokens.
GLM saves GPT generation/reasoning calls for bounded boilerplate.
Codex preserves correctness by integrating and testing.
```

### Compact GLM packet budget

Target packet size:

```text
small helper/test: 200-800 words
localized module: 800-1800 words
upper bound: about 3000 words unless user explicitly accepts cost/noise
```

Include:

- objective
- exact API/behavior contract
- 1-3 relevant code excerpts
- allowed file/path scope
- expected output format
- validation Codex will run

Exclude:

- whole files when a function excerpt is enough
- unrelated logs
- full previous conversation
- Headroom summaries unless directly relevant
- broad architecture debate


## Mandatory control rule

Codex must not give GLM autonomous repo control. GLM is only a text/code generator.

Codex owns:

- architecture and scope
- reading project files
- deciding allowed files
- preparing compact context
- invoking local shell/tests
- applying or rejecting patches
- final verification and user report

GLM may produce:

- a single function/class/module draft
- a small unified diff
- localized tests
- repetitive boilerplate
- refactor suggestions for a bounded file range
- compact review notes for a bounded snippet

GLM must not be asked to:

- inspect the whole repo by itself
- choose architecture
- run shell commands
- edit files directly
- perform multi-step autonomous debugging
- manage Codex threads, Browser, automations, or control-plane tools

## When to use

Use this skill when all are true:

1. The task is programming-related.
2. Codex can define a small bounded packet.
3. The packet can be solved from a compact context excerpt.
4. The risk of a wrong draft is lower than the cost of spending GPT-5.5 generation on boilerplate.

Good packets:

- implement one pure helper function
- generate tests for an already-understood API
- write a small component from a clear prop contract
- produce repetitive type/interface mappings
- convert an existing pattern to one more file
- draft a migration script from a precise spec

Avoid GLM when:

- security/auth/payment/data-loss logic is involved
- public architecture is still unclear
- the change spans many coupled files
- the correct behavior depends on hidden project conventions not included in the prompt
- Codex would need more time to review the GLM output than to write it directly

## Resource-budget integration

Use with `resource-budget-manager`:

```text
Default: 0-1 GLM worker per small slice
Medium independent work: 1-2 GLM workers
Hard cap: 3 GLM workers only when contexts are independent and outputs are small
Timeout target: 60-180 seconds per GLM call
```

Do not launch redundant GLM calls for the same question. If GLM fails or returns noisy output once, Codex should finish the slice directly or shrink the packet.

## Prompt contract

Send GLM only the minimum needed context:

```text
You are a direct GLM module worker. Codex/GPT-5.5 is the architect and final integrator.
Do not redesign architecture. Do not claim to run commands. Do not edit files directly.

Return only one of:
1. unified diff, or
2. complete replacement for the requested function/file section, or
3. compact review JSON.

Overall objective:
<one sentence>

Codex-owned decisions:
<interfaces, constraints, style, invariants>

Existing context:
<relevant excerpts only>

Your bounded task:
<specific implementation/test/review goal>

Allowed files or snippet:
<paths/snippets>

Validation Codex will run:
<commands/checks>

Output format:
<unified diff | code block | JSON summary>
```

## Required GLM result shape for summaries

When not returning a diff/code block, require:

```json
{
  "worker": "glm-module",
  "status": "success|failed|partial",
  "summary": "one or two sentences",
  "files_touched_or_suggested": [],
  "risks": [],
  "validation_claim": "none; Codex must run validation",
  "next": "one suggested next action"
}
```

## Integration checklist

Before applying GLM output, Codex verifies:

- output stays inside allowed scope
- no architecture or API drift
- no invented dependencies unless explicitly allowed
- style matches surrounding code
- edge cases and error handling are acceptable
- tests/build/lints are run when practical
- final diff is inspected by Codex

If GLM returns a patch, Codex should prefer applying it through a safe patch tool or manual edit, then inspect the actual diff. Never trust a GLM success claim without local verification when verification is available.

## Local helper script

Optional helper:

```powershell
python C:\Users\QuanLan?\.codex\scripts\glm-module-worker.py --task task.md --model glm-4.5
```

Environment variables:

```text
GLM_API_KEY       required
GLM_BASE_URL      optional, default https://open.bigmodel.cn/api/paas/v4/
GLM_MODEL         optional, default glm-4.5
```

The helper prints raw GLM output to stdout. Codex remains responsible for applying and verifying it.

## Relationship to removed legacy workers

Prefer `gpt55-headroom-glm-workforce` for bounded code/test/diff generation. Legacy worker worker skills have been removed.

Do not route through worker Code. Use Codex/GPT-5.5 plus Headroom, GLM, Gemini, Grok, and DeepSeek roles instead.


## Extreme throughput upgrades

The helper `C:\Users\QuanLan?\.codex\scripts\glm-module-worker.py` supports cost/performance controls for squeezing API bandwidth while keeping Codex as the verifier.

### Caching

Default: cache enabled.

```powershell
python C:\Users\QuanLan?\.codex\scripts\glm-module-worker.py --task task.md
python C:\Users\QuanLan?\.codex\scripts\glm-module-worker.py --task task.md --no-cache
```

Cache key includes base URL, model, mode, temperature, max tokens, and task prompt. Use cache for retries, repeated workers, and stuck-turn recovery. Disable cache only when intentionally sampling a new answer.

Cache path:

```text
C:\Users\QuanLan?\.codex\glm-cache
```

### Metrics

Default: metrics enabled.

```powershell
python C:\Users\QuanLan?\.codex\scripts\glm-module-worker.py --metrics-summary
```

Metrics path:

```text
C:\Users\QuanLan?\.codex\metrics\glm-worker-runs.jsonl
```

Each row records model, task hash, cache hit, status, seconds, prompt/output chars, and estimated tokens. Use this to optimize for verified slices per hour, not raw worker count.

### Model routing

Use `--auto-model --risk <level>` when Codex wants the helper to select a cheaper/faster model:

```text
mechanical -> glm-4.7
low        -> glm-5
medium     -> glm-5.1
high       -> glm-5.2
```

Recommended selection:

- `mechanical`: rote mappings, renames, repetitive boilerplate.
- `low`: simple helpers/tests with explicit contracts.
- `medium`: localized implementation needing some code reasoning.
- `high`: tricky bounded logic; still not architecture/security/payment/data-loss decisions.

If `--model` is passed, it overrides routing.

### Strict output modes

Use strict modes to reduce Codex review tokens:

```powershell
--mode diff   # only unified diff
--mode code   # only requested code
--mode json   # only compact JSON
--mode free   # default, follows prompt
```

Prefer `diff` for file patches, `code` for snippets, and `json` for review/classification. Avoid prose unless it is the deliverable.

### Batch mode

Use batch mode when 2-5 subtasks share the same context or are independent files with similar contracts.

```powershell
python C:\Users\QuanLan?\.codex\scripts\glm-module-worker.py --batch-template
python C:\Users\QuanLan?\.codex\scripts\glm-module-worker.py --batch-dir .\.ai\glm-tasks --parallel 2 --mode diff --auto-model --risk low
```

Rules:

- Batch only independent subtasks or shared-context repetitive tasks.
- Do not batch unrelated architecture questions.
- Keep outputs short and machine-separable.
- Codex must inspect each output before applying.

### Parallel worker pool

Hard cap: `--parallel 4`.

Recommended:

```text
1 worker: default, uncertain task, shared files, or current machine pressure unknown
2 workers: healthy resources and independent files
3 workers: clearly independent, short outputs, Codex can review immediately
4 workers: exceptional; only after resource preflight is healthy
```

Never let parallel GLM workers edit files directly. They write output files only; Codex applies or rejects.

### Throughput decision ladder

For each coding slice:

1. Can Codex finish faster than preparing a GLM packet? If yes, skip GLM.
2. Is there repetitive or localized code generation? Use one GLM worker.
3. Do 2-5 subtasks share context? Use batch prompt or batch-dir.
4. Are files independent and resources healthy? Use parallel 2-3.
5. Did GLM output fail once? Shrink the packet or finish in Codex; do not retry the same prompt repeatedly.

Optimization target:

```text
verified useful changes per hour / GPT-5.5 high-value call
```

not raw model calls.
