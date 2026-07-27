# Multi-Model Review Runtime

Use this reference only for explicit multi-model review or important/public deliverables.

## Runtime Contract

- Discover connection fields from environment variables. Never copy secret values into this skill, prompts, manifests, or chat output.
- Treat one model exposed through multiple relay channels as one reviewer by default.
- Freeze the reviewer set before dispatch and send one immutable prompt to all reviewers.
- Keep first-pass reviews isolated. Perform evidence arbitration only after all responses return.
- A failed or unavailable expected reviewer makes the round incomplete; it does not erase completed reviews.
- Do not use majority vote. Evidence decides whether a finding survives arbitration.

## Environment Routes

The dispatcher first loads `scripts/verified_routes.json`. This machine-local registry records only route IDs, environment variable names, protocol/adapter choices, optional non-secret model IDs or canonical identities, JSON-mode support, verification time, and excluded/blocked status. It never stores API key or Base URL values.

Use registered routes directly on routine runs. Re-probe and update the registry when an environment field, model, provider, or relay changes. A usable fallback may replace an unavailable non-registry discovery route, but it never replaces an unavailable verified route. An explicitly requested route is never silently removed by model deduplication.

For `openai` and `anthropic` registry routes, record `api_key_env`, `base_url_env`, and either `model_env` or a non-secret `model_id`. For a `quanlan-helper` registry route, record `profile` plus either `model_env` or `model_id`; do not require or record key/Base URL environment fields because the existing helper resolves those values at call time. The helper profile is mandatory and is passed unchanged to `quanlan_model_call.py`.

Default dispatch always uses only the usable verified-registry tier. QuanLan, canonical, and known environment fallbacks remain visible in the route report but are not sent the artifact unless explicitly selected with `--route`. An unavailable verified route keeps ownership of its route ID, so a same-named fallback cannot hide the failed expected reviewer.

On XGN's machine, DeepSeek review and Chinese style control must use the verified `deepseek-official` route through `http://127.0.0.1:8882/v1`. Health must report upstream `api.deepseek.com`; the local relay reads the official upstream fields `POLISH_MODEL_KEY`, `POLISH_MODEL_DIRECT_BASE_URL`, and `POLISH_MODEL_ID`. Never select or silently fall back to `DEEPSEEK_CLAUDECC_*`.

Before declaring a configured local reviewer unavailable, first repair its local service state when the service is owned by the workflow: if its health endpoint is closed, empty, or fails its upstream identity check, restart the documented local relay/service once, then run the same health check again. Dispatch only after the retry succeeds. Record the failed health check and the successful or failed post-restart check without recording credentials. Do not substitute another provider or relay while the required route is unhealthy.

Normalize route IDs to lowercase hyphen form when loading them. Accept only letters, digits, and hyphens after normalization; reject path separators and other unsafe characters because route IDs are also used in result filenames.

After registry entries, the dispatcher reuses these existing QuanLan helpers as fallbacks:

```text
D:\QuanLanKnowledgeBase\tools\model-env\quanlan_model_env_resolver.py
D:\QuanLanKnowledgeBase\tools\model-env\quanlan_model_call.py
```

It checks the text profiles `deepseek`, `glm`, `gemini`, `grok`, and `minimax`. The resolver owns profile precedence, user/machine/process environment lookup, defaults, and local overrides. The dispatcher consumes only status and model identity; the existing caller resolves secret values at call time. Do not duplicate those profile rules inside this skill.

Override the default QuanLan helper location with `QUANLAN_MODEL_ENV_DIR` when the local knowledge base is mounted elsewhere.

Prefer canonical route groups for new connections not owned by the QuanLan resolver:

```text
REVIEW_MODEL_<ID>_PROVIDER
REVIEW_MODEL_<ID>_API_KEY
REVIEW_MODEL_<ID>_BASE_URL
REVIEW_MODEL_<ID>_MODEL
```

`<ID>` is a stable reviewer name such as `CLAUDE` or `DEEPSEEK`. A route is usable only when all four fields are present. Provider values containing `anthropic` or `claude` use the Anthropic Messages protocol; other values use OpenAI-compatible Chat Completions.

As a fallback, the dispatcher also recognizes these existing groups without changing them:

```text
ANTHROPIC_{API_KEY|AUTH_TOKEN|BASE_URL|MODEL}
OPENAI_{API_KEY|BASE_URL|MODEL}
DEEPSEEK_CLAUDECC_{API_KEY|BASE_URL|MODEL}
GLM_{API_KEY|BASE_URL|MODEL}
LLM_ALL_HEADROOM_LANE_<N>_{API_KEY|BASE_URL|MODEL}
```

Missing fields remain missing. Do not invent a model ID, Base URL, provider, or fallback from another profile.

## Commands

Inspect route status without showing values:

```powershell
python scripts/multi_model_review.py --list-routes
```

Validate selection and model deduplication without spending quota:

```powershell
python scripts/multi_model_review.py --dry-run --require-min-reviewers 2
```

Dry-run always prints the complete safe report, even when the required reviewer count is not met. Its exit code remains non-zero when the preflight is incomplete.

Run a live review only after the artifact is authorized for external review:

```powershell
python scripts/multi_model_review.py `
  --artifact path/to/artifact.txt `
  --brief path/to/review-brief.txt `
  --output path/to/review-output `
  --allow-external
```

Use repeated `--route <id>` arguments to freeze a smaller explicit reviewer set. Do not use `--keep-duplicate-models` unless testing relay reliability rather than seeking independent model judgment.

Add `--visual-review` only for UI, HTML, image, video-frame, slide, poster, or other
visual-artifact reviews. It enables the mandatory `current_ugliness_one_sentence`
checkpoint. Text, copy, code, fact, and terminology reviews must omit the flag.

## Saved Evidence

The output directory contains:

```text
manifest.json
reviews/<route-id>.json
```

The manifest records route IDs, completion state, duplicate-channel decisions, latency, and the shared prompt hash. It does not record keys, Base URLs, or full prompt content.

The prompt hash covers both system and user prompts. Route reports expose only a model fingerprint, not the raw environment model value. The final invalid attempt retains a hash and character count by default; an earlier response is never attributed to a later empty or failed attempt. Use `--save-raw-invalid-responses` only when local diagnostic retention is explicitly acceptable.

The default output budget is 8000 tokens and applies unchanged to both attempts. Override it with `--max-tokens`; a format retry never silently expands the requested budget.

Reviewer counts, worker counts, timeout, token budget, and maximum input size must all be finite and greater than zero. Invalid values fail during CLI parsing before route discovery or any external call.

Read artifact and brief files with a `max-input-chars + 1` character bound before constructing the prompt, then check the complete wrapped prompt against the same limit. Missing files, decoding failures, and oversized inputs must fail without an external call or traceback.

Each reviewer returns only its highest-impact new issue in a discovery round. Run another round after arbitration to collect the next non-duplicate issue. If accepted findings change the artifact, invalidate all earlier clean results and restart the full baseline on the new artifact hash. Continue issue peeling without a fixed round limit until every frozen reviewer completes a final full-baseline round on the same artifact and prompt hash and independently returns no P0/P1.

Keep the complete review JSON under 900 characters and apply the field budgets embedded in the shared prompt. This limit is part of the cross-provider contract because some verified relays truncate longer completions even when they accept a larger token parameter.

Before that final clean round, run the declared target-user skeptical-question lens: produce likely concrete follow-up questions from the artifact alone, then treat any foreseeable question that the artifact cannot answer without reviewer explanation as a candidate P1. A route failure, a clean result on an older hash, or a focused-only check keeps acceptance incomplete.

## Arbitration

Build the final issue ledger from model outputs using these fields:

```text
canonical_issue_id
severity
claim
source_evidence
reported_by
trigger
impact
proposed_fix
arbitration: accepted/rejected/unresolved
reason
```

Merge semantically duplicate findings but retain `reported_by`. Reject findings that cannot be reproduced or anchored to evidence. Preserve unresolved disagreements in the dissent ledger and state what evidence would resolve them.

## Failure Semantics

- `unavailable`: required environment fields are missing.
- `failed`: transport, authentication, timeout, or provider failure.
- `invalid_response`: the model did not return the required JSON contract.
- `excluded`: the user intentionally removed the route from the expected set.
- `blocked`: connection metadata exists, but live verification currently fails; keep it out of the active set without pretending it was user-excluded.
- Any of these states makes the round `ACCEPTANCE_INCOMPLETE` when the route was expected.
- Do not retry broadly. The dispatcher allows at most one constrained retry for transient transport failure or invalid JSON; otherwise report the route status and continue collecting evidence from completed reviewers.
