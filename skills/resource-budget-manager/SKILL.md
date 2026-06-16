---
name: resource-budget-manager
description: Always-on resource and API bandwidth governor for QuanLan? coding work. Trigger for programming tasks, multi-worker GLM/consultant orchestration, Headroom usage, Browser validation, stuck-turn recovery, large-project auto-slicing, or when Codex/GLM/Python/Node/PowerShell processes may overload the machine. Prevents freezes by dynamically limiting workers, enforcing timeouts, compressing worker results, and switching to safe-stop when resource or tool-route risk is detected.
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

Known QuanLan? failure mode: Headroom/OpenAI-compatible relay can log `Responses relay tool sanitizer` and drop Codex Desktop-only tools such as `codex_app`, Browser, web/tool search, Node REPL, or patch helpers. If this is observed, do not keep attempting control-plane actions through that route.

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
direct GLM implementation workers: 1-3
direct GLM reviewer: 0-1
Browser validation: max 1
Project service restarts: max 2 per slice
```

Escalate only when boundaries are independent and resources are healthy:

```text
Healthy small/medium task: 1-2 workers
Healthy large task: 2-3 workers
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

Direct GLM savings policy: when Codex/GPT-5.5 has already read the repo and defined a small packet, prefer `gpt55-headroom-glm-workforce` over legacy mediated workers. GLM should return compact code/diff/JSON only; Codex applies, tests, and accepts or rejects.


Spend model calls by value:

- Use scripts/rg/AST/local commands for deterministic search and counting.
- Use Codex/GPT for architecture, integration, acceptance, and ambiguous tradeoffs.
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

## QuanLan? route policy

Global default should remain Headroom for ordinary coding conversations so large contexts save tokens.

Control-plane/skill-optimizer tasks should use the direct bypass route in a fresh/reloaded Codex thread because Headroom may drop desktop tools.

Use:

```text
python C:\Users\QuanLan?\.codex\scripts\codex-route-switch.py direct
python C:\Users\QuanLan?\.codex\scripts\codex-route-switch.py headroom
python C:\Users\QuanLan?\.codex\scripts\codex-route-switch.py status
```

Do not switch the global route to direct and leave it there after control-plane work. Return to Headroom when done unless the user explicitly asks otherwise.
