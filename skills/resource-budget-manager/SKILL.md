---
name: resource-budget-manager
description: Always-on resource and API bandwidth governor for XGN coding work. Trigger for programming tasks, multi-worker GLM/consultant orchestration, Headroom usage, Browser validation, stuck-turn recovery, large-project auto-slicing, or when Codex/GLM/Python/Node/PowerShell processes may overload the machine. Prevents freezes by dynamically limiting workers, enforcing timeouts, compressing worker results, and switching to safe-stop when resource or tool-route risk is detected.
---

# Resource Budget Manager

Use this as a lightweight governor before launching workers, services, Browser validation, or long-running checks. The goal is maximum throughput without freezing the desktop session.

## Core principle

Optimize for recoverable throughput, not raw parallelism. A worker that stalls the control plane is negative throughput.

## Two-channel execution model

Separate work into two channels:

```text
Code/data channel: long code reading, implementation, log summarization, local tests. May use Headroom.
Control-plane channel: Codex thread tools, Browser/in-app validation, automations, web/tool search, desktop coordination. Must verify tool availability and avoid routes that drop desktop tools.
```

Known XGN failure mode: Headroom/OpenAI-compatible relay can log `Responses relay tool sanitizer` and drop Codex Desktop-only tools such as `codex_app`, Browser, web/tool search, Node REPL, or patch helpers. If this is observed, do not keep attempting control-plane actions through that route.

## Preflight resource check

Before a medium/large slice or worker wave, cheaply inspect:

- top Codex/python/node/powershell processes by memory
- Headroom `/livez` when Headroom is in use
- recent Headroom log tail for dropped tools or very long requests
- active service ports relevant to the slice

Do not perform heavy scanning just to check health.

## Dynamic worker limits

Default limits:

```text
Codex architect/integrator: 1
direct GLM implementation workers: 2 default for non-trivial independent work, 3 when healthy, 4 hard cap
direct GLM reviewer: 0-1, or 2 only when reviewing independent outputs
Browser validation: max 1
Project service restarts: max 2 per slice
```

Escalate only when boundaries are independent and resources are healthy:

```text
Healthy small/medium task: 2 workers
Healthy large task: 3 workers
Exceptional independent wave: 4 workers max
```

Avoid 5-6 workers unless explicitly justified by independent file ownership and low resource pressure.

## Resource pressure downgrade

Downgrade to Codex-only or 1 reviewer when any are true:

- memory is visibly pressured or a single python/node process is unusually large
- Codex Desktop renderers are already high memory/CPU
- Headroom optimized prompt remains above about 25k tokens
- recent Headroom request latency exceeds about 60s
- desktop control tools are being sanitized/dropped
- Browser validation is already running
- two projects are already active (`active-main` + `active-verify`)
- a previous worker in this slice timed out or returned no useful result

## Hard timeouts

Use bounded commands by default:

```text
simple inspection: 10-20s
local test/build command: 30-120s depending on project norm
service startup readiness: 60s
direct GLM reviewer: 90s
direct GLM small worker: 180s
direct GLM large worker: 300s
Browser validation: 120s
single auto-slice: target 20-30 minutes max
```

On timeout: record, clean up if safe, continue with a smaller strategy or safe-stop. Do not retry the same long command more than once unchanged.

## Worker result compression

Never paste full GLM/consultant logs into the Codex context unless the exact text is needed for debugging. Require this compact result shape:

```json
{
  "worker": "id",
  "status": "success|failed|timeout|partial",
  "files_changed": [],
  "summary": "one or two sentences",
  "verification": "command/result summary",
  "risks": [],
  "next": "one suggested next action"
}
```

Codex should inspect actual diffs/files directly rather than trusting long worker prose.

## API bandwidth scheduler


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
1 tiny no-reuse edit under about 5 minutes: Codex may do it directly; record hard skip fields.
1 non-trivial bounded slice: use 1 GLM worker minimum.
2 independent bounded slices: use GLM parallel 2 by default.
3 independent bounded slices: use GLM parallel 3 when resources are healthy.
4-6 independent bounded slices: use GLM parallel 3; allow 4 only for short independent outputs after resource preflight.
High-risk, security/auth/payment/deletion/migration, unclear architecture, or real-time evidence gaps: Codex/GPT owns it; GLM may only draft tests/checklists if safe.
```

Acceptance rule:

```text
GLM-workforce-first is both a bandwidth and speed strategy.
Use GLM to create multiple bounded drafts in parallel while Codex verifies and integrates.
Skip GLM only for hard risk conditions, unavailable GLM route, or tiny no-reuse edits.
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


Direct GLM savings policy: when Codex/GPT-5.5 has read enough context to define compact bounded packets, use `gpt55-headroom-glm-workforce` for small implementation/test/diff/report/script/matrix generation when packet+review is worthwhile. Route GLM workers directly to `https://jisu.wbizh.top/v1`; keep GPT/Codex, Gemini, Grok, and DeepSeek on Headroom when healthy. GLM should return compact code/diff/JSON only; Codex applies, tests, and accepts or rejects. Skip GLM only for high-risk work, unclear architecture, real-time evidence gaps, or when Codex can finish materially faster than packet+review.

GLM concurrency upgrade: for non-trivial independent work, target 2 GLM workers by default; use 3 when resource preflight is healthy and files/tasks are independent; use 4 only for short output packets with clear boundaries. Codex must continue integrating one slice at a time and must not paste full GLM logs into context.

Quality-preserving bandwidth rule: maximize GLM parallel draft production, but keep merge/acceptance serial and Codex-owned. A GLM output is accepted only after Codex reviews scope, inspects the resulting diff, runs the cheapest relevant verification, and records the result. If Codex cannot review outputs immediately, reduce parallelism before launching more workers.


Spend model calls by value:

- Use scripts/rg/AST/local commands for deterministic search and counting.
- Use `quanlan-command-runner` for fragile Windows command work. Prefer `python C:\Users\XGN\.codex\tools\quanlan-runner\qlrun.py route-check|safe-grep|json-check|read-structure|glm-packet|handoff-write` instead of multi-line PowerShell, Bash here-doc snippets, or repeated quoting/encoding experiments.
- Use Codex/GPT for architecture, integration, acceptance, ambiguous tradeoffs, and high-risk decisions; avoid spending GPT generation on bounded boilerplate when GLM can draft it.
- Use direct GLM for bounded implementation/review packets; avoid worker Code unless explicitly requested or direct GLM is unavailable.
- Use Browser only for user-visible UI/workflow proof, not as the first proof.
- Do not ask multiple models the same question unless comparing concrete alternatives.

## Circuit breaker

Enter SAFE_STOP when any occur:

- two consecutive tool failures on the same operation
- a direct GLM worker times out and the fallback is unclear
- Headroom drops required desktop/control-plane tools
- context remains too large after compression for the requested control action
- repeated user interruptions indicate the turn is not making visible progress
- the slice has expanded beyond the declared files/outcome

SAFE_STOP actions:

1. write or report a compact handoff
2. record what not to redo
3. kill only clearly-owned worker/service processes if safe
4. recommend the next short-context slice

## Project status files

For large autonomous work, prefer machine-readable checkpoints:

```text
CODEX_STATUS.json
CODEX_HANDOFF.md
CODEX_BACKLOG.md
```

`CODEX_STATUS.json` should include project, mode, current target, current slice, allowed files, last verification, next action, and stop conditions.

## XGN route policy

Global default should remain Headroom for ordinary coding conversations so large contexts save tokens.

Control-plane/skill-optimizer tasks should use the direct bypass route in a fresh/reloaded Codex thread because Headroom may drop desktop tools.

Use:

```text
python C:\Users\XGN\.codex\scripts\codex-route-switch.py direct
python C:\Users\XGN\.codex\scripts\codex-route-switch.py headroom
python C:\Users\XGN\.codex\scripts\codex-route-switch.py status
```

Do not switch the global route to direct and leave it there after control-plane work. Return to Headroom when done unless the user explicitly asks otherwise.

## GLM usage accounting

For non-trivial slices, handoff/status should include `GLM used/skipped`, model/risk, packet type, parallelism level, whether output was accepted, and verification result. If skipped, include `skipped reason`, `why GPT/Codex direct is cheaper`, and `what would have been delegated to GLM`. This makes GPT-call savings measurable and prevents silent fallback to Codex-only generation.
