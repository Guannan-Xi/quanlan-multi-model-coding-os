---
name: gpt55-headroom-glm-workforce
description: "QuanLan/XGN coding strategy skill: GPT-5.5/Codex is the architect and verifier, Headroom compresses model context, and GLM is the default-first bounded workforce for small code/test/diff/report/script drafts. Use to save GPT calls while preserving Codex review and verification."
---

# GPT-5.5 Architect + Headroom Context Saver + GLM Module Workforce

This skill uses `Codex/GPT-5.5 -> Headroom` for architect work and `Codex local helper -> GLM direct` for bounded implementation help.

Target architecture:

```text
Codex / GPT-5.5 = architect, repository reader, shell runner, debugger, integrator, reviewer, final editor
GLM direct jisu = default-first bounded module/code/test/diff/report/script draft workforce
Legacy workers   = removed from this strategy
```


## Headroom token-saving integration

Default XGN cost-saving route for ordinary coding:

```text
Codex Desktop -> Headroom -> GPT-5.5 architect/integrator
Codex local helper -> https://jisu.wbizh.top/v1 -> GLM endpoint -> bounded module draft
```

Use Headroom to reduce GPT/Codex context cost. GLM helper bypasses Headroom by default via `GLM_BASE_URL=https://jisu.wbizh.top/v1` because the current Headroom upstream/key route returns 401 for the jisu GLM key. Codex must avoid forwarding the full conversation to GLM. Codex must extract a compact worker packet first.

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


## GLM-workforce-first savings policy

Default posture: GLM is the bounded workforce, not an optional reviewer. Use GLM aggressively for bounded low-risk production work to save GPT-5.5/Codex calls and improve wall-clock speed through parallel drafts.

For every non-trivial coding/product slice, Codex should create at least one compact GLM packet before writing substantial generated content itself, unless a hard skip condition applies. Prefer GLM for:

- small helper functions, adapters, parsers, validators
- unit tests, smoke tests, API probe scripts, static-analysis scripts
- configuration checks, JSON/schema validation helpers
- localized UI/component snippets and copy-safe diffs
- report drafts, button/test matrices, handoff summaries, risk checklists
- Chinese text quality gates when DeepSeek is not necessary
- repetitive transformations where Codex already knows the contract

Codex should skip GLM only when at least one hard condition is true:

- security/auth/payment/secret/deployment/deletion/data-loss logic is involved
- architecture or public contract is still unclear
- the change spans tightly coupled files and a compact packet would omit essential context
- real-time evidence is required first, so Grok/search must answer before coding
- the task is truly tiny, under about 5 minutes, and produces no reusable draft/checklist/test/report
- GLM failed/noised once for the same packet and shrinking is not worth it

When GLM is skipped, record all three fields in handoff/status:

```text
GLM skipped reason:
Why GPT/Codex direct is cheaper:
What would have been delegated to GLM:
```

Do not use "Codex is faster" as a generic skip reason. It is valid only for tiny no-reuse edits.

Required handoff fields for worker usage:

```text
GLM used/skipped:
GLM model/risk:
Worker packet type: code|diff|test|report|script|matrix|review
Accepted output: yes/no/partial
Verification:
```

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



## Recommended default strategy after route benchmark

Benchmark result, using healthy GLM direct route `https://jisu.wbizh.top/v1`:

```text
6 independent small packets with glm-5 serial: 38.324s total, 6/6 success, avg 6.387s each
Estimated Codex/GPT direct generation for the same tiny set: about 15-30s, but spends GPT output/reasoning bandwidth
Expected GLM parallel 2: about 19-25s wall-clock
Expected GLM parallel 3: about 13-18s wall-clock
```

Therefore optimize for verified useful slices per GPT high-value call, not raw serial speed.

Default dispatch:

```text
1 tiny no-reuse edit under about 5 minutes: Codex may do it directly; record the three skip fields.
1 non-trivial bounded slice: use 1 GLM worker minimum.
2 independent bounded subtasks: use GLM parallel 2 by default.
3 independent bounded subtasks: use GLM parallel 3 by default when machine/network are healthy.
4-6 independent bounded subtasks: use GLM parallel 3; allow parallel 4 only after resource preflight is healthy and outputs are short.
High-risk, security/auth/payment/deletion/migration, unclear architecture, or real-time evidence gaps: Codex/GPT owns it; GLM may only draft tests/checklists if safe.
```

Acceptance rule:

```text
GLM-workforce-first is both a bandwidth and speed strategy.
Use GLM to create multiple bounded drafts in parallel while Codex reads, verifies, and integrates.
Skip GLM only for hard skip conditions or tiny no-reuse edits.
```

Status/handoff must still record:

```text
GLM used/skipped:
GLM model/risk:
Worker packet type:
Accepted output: yes/no/partial
Verification:
Latency note: serial|parallel-2|parallel-3|skipped-Codex-faster
```

## Resource-budget integration

Use with `resource-budget-manager`:

```text
Default: 1 GLM worker minimum for any non-trivial small slice unless hard-skipped
Medium independent work: 2 GLM workers by default
Healthy independent work: 3 GLM workers by default
Exceptional short independent work: 4 GLM workers hard cap
Timeout target: 60-180 seconds per GLM call
```

Do not launch redundant GLM calls for the same question; use cache for repeats. If one GLM packet fails, shrink or replace that packet; do not stop other independent GLM workers that are still useful.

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

## Quality gate for extreme bandwidth mode

Extreme GLM concurrency must not lower the final merge bar.

Hard rules:

- GLM may draft many things in parallel, but GLM never has merge authority.
- Codex must review every GLM output against the real repo before applying it.
- Codex must inspect the final diff after applying any GLM-derived change.
- Codex must run the cheapest relevant verification before accepting the slice.
- High-risk work may use GLM only for checklists/tests/review notes, not implementation.
- If two GLM outputs conflict, Codex chooses one or rewrites; do not blend blindly.
- If a GLM output invents APIs, paths, dependencies, or hidden business rules, reject it and record the failure.
- If verification fails after applying GLM output, revert or patch only the GLM-derived change and re-verify.

Acceptance gate:

```text
Accepted GLM output = Codex reviewed scope + inspected diff + ran verification + recorded result.
```

Parallelism is allowed only up to Codex's ability to review immediately. Do not queue a pile of unreviewed GLM drafts that grows context or hides defects.

## Local helper script

Optional helper:

```powershell
python C:\Users\XGN\.codex\scripts\glm-module-worker.py --task task.md --model glm-4.5
```

Preferred Windows launcher through QuanLan runner:

```powershell
python C:\Users\XGN\.codex\tools\quanlan-runner\qlrun.py glm-packet --task task.md --mode json --risk low
```

Environment variables:

```text
GLM_API_KEY       required
GLM_BASE_URL      optional, default https://jisu.wbizh.top/v1
GLM_MODEL         optional, default glm-4.5
```

The helper prints raw GLM output to stdout. Codex remains responsible for applying and verifying it.

## Relationship to removed legacy workers

Prefer `gpt55-headroom-glm-workforce` for bounded code/test/diff generation. Legacy worker worker skills have been removed.

Do not route through legacy worker tools. Use Codex/GPT-5.5 plus Headroom, GLM, Gemini, Grok, and DeepSeek roles instead.


## Extreme throughput upgrades

The helper `C:\Users\XGN\.codex\scripts\glm-module-worker.py` supports cost/performance controls for squeezing API bandwidth while keeping Codex as the verifier.

### Caching

Default: cache enabled.

```powershell
python C:\Users\XGN\.codex\scripts\glm-module-worker.py --task task.md
python C:\Users\XGN\.codex\scripts\glm-module-worker.py --task task.md --no-cache
```

Cache key includes base URL, model, mode, temperature, max tokens, and task prompt. Use cache for retries, repeated workers, and stuck-turn recovery. Disable cache only when intentionally sampling a new answer.

Cache path:

```text
C:\Users\XGN\.codex\glm-cache
```

### Metrics

Default: metrics enabled.

```powershell
python C:\Users\XGN\.codex\scripts\glm-module-worker.py --metrics-summary
```

Metrics path:

```text
C:\Users\XGN\.codex\metrics\glm-worker-runs.jsonl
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
python C:\Users\XGN\.codex\scripts\glm-module-worker.py --batch-template
python C:\Users\XGN\.codex\scripts\glm-module-worker.py --batch-dir .\.ai\glm-tasks --parallel 2 --mode diff --auto-model --risk low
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

1. Is the task bounded and low/medium risk? Use one GLM worker minimum.
2. Can it be split into independent draft/test/report/checklist packets? Use parallel 2-3.
3. Are there 4 short independent packets and resource preflight is healthy? Use parallel 4.
4. Do 2-5 subtasks share context? Use batch prompt or batch-dir.
5. Is the task tiny and no-reuse? Codex may skip GLM and record the three skip fields.
6. Did one GLM output fail once? Shrink/replace that packet or let Codex cover only that packet; do not retry the same prompt repeatedly.

Optimization target:

```text
verified useful changes per hour / GPT-5.5 high-value call
```

not raw model calls.
