# XGN Multi-Model Coding OS

> **Stop spending your best model on boilerplate.**
>
> XGN Multi-Model Coding OS is a Codex strategy pack that turns one expensive coding assistant into a small, disciplined model organization: GPT-5.5 thinks and verifies; Headroom compresses context; GLM writes bounded code modules; Gemini supplies domain knowledge; Grok checks live evidence; DeepSeek polishes Chinese and audits logic.

## The one-sentence pitch

**Use the strongest model for judgment, cheaper models for bounded work, and Headroom for every token-heavy hop.**

This pack is for teams who want high-performance AI coding without letting cost, context bloat, or model hallucination run the show.

## What problem does it solve?

Most AI coding workflows waste money in three ways:

1. **Expensive models write repetitive code** they do not need to write.
2. **Cheap models are given too much authority** and start making architecture decisions.
3. **Context grows until every turn becomes expensive, slow, and fragile.**

XGN Multi-Model Coding OS cuts through that:

```text
GPT-5.5 / Codex = architect, executor, verifier, final judge
Headroom        = universal token-saving compression gateway
GLM             = low-cost bounded code/test/diff workforce
Gemini          = world/domain knowledge consultant
Grok            = real-time search and evidence retriever
DeepSeek        = Chinese polish and logic-review consultant
```

The goal is not “more model calls”. The goal is:

```text
more verified useful changes per expensive GPT-5.5 call
```

## Why this is different

### 1. Strong model stays in charge

GPT-5.5/Codex owns:

- repository reading
- architecture
- shell commands and tests
- integration
- final acceptance
- user-facing decisions

External models produce bounded inputs. They do not get the steering wheel.

### 2. Every worker has a job description

GLM does not research. Gemini does not write production patches. Grok does not make final decisions. DeepSeek does not touch files.

That separation is the whole point: each model is used where its cost/performance ratio is strongest.

### 3. Headroom is the default compression layer

All helpers default to:

```text
http://127.0.0.1:8787/v1
```

So ordinary GPT, GLM, Gemini, Grok, and DeepSeek calls can route through Headroom when your local Headroom proxy is running.

### 4. It is measurable

The GLM worker records cache hits, latency, prompt/output size estimates, model choice, and status:

```text
~/.codex/metrics/glm-worker-runs.jsonl
~/.codex/metrics/model-consultant-runs.jsonl
```

You can optimize with data instead of vibes.

## Architecture

```mermaid
flowchart TD
    U["User goal"] --> C["Codex / GPT-5.5 architect"]
    C --> H["Headroom token compression"]
    C --> R{"Route missing capability"}
    R -->|bounded code/test/diff| G["GLM workforce"]
    R -->|domain knowledge| GM["Gemini consultant"]
    R -->|live docs/facts| GR["Grok evidence retriever"]
    R -->|Chinese polish/logic| DS["DeepSeek reviewer"]
    G --> C
    GM --> C
    GR --> C
    DS --> C
    C --> V["Codex verifies: diff, tests, browser, shell"]
    V --> C
    C --> O["Integrated result"]
```

## Included skills

| Skill | Purpose |
|---|---|
| `xgn-multi-model-coding-os` | Main multi-model router and strategy brain |
| `gpt55-headroom-glm-workforce` | GPT-5.5 architect + Headroom + GLM code workforce |
| `resource-budget-manager` | Limits concurrency, timeouts, worker waves, context bloat |
| `skill-optimizer-control-plane` | Thread/skill/control-plane route policy |
| `xgn-coding-operating-system` | Coding slice, handoff, backlog, verification workflow |
| `headroom` | Headroom usage and repair guidance |


## Included scripts

| Script | Purpose |
|---|---|
| `glm-module-worker.py` | Direct GLM bounded code worker with cache, metrics, model routing, batch, strict output modes |
| `model-consultant.py` | Gemini/Grok/DeepSeek consultant helper |
| `codex-route-switch.py` | Optional Codex base-url route switch helper |

## Install

### 1. Clone or download

```powershell
git clone <YOUR_REPO_URL> xgn-multi-model-coding-os-pack
cd xgn-multi-model-coding-os-pack
```

### 2. Install files into Codex

```powershell
.\install.ps1
```

### 3. Configure keys

Copy the template:

```powershell
Copy-Item .\env.template.ps1 .\env.local.ps1
notepad .\env.local.ps1
```

Fill in your own keys, then run:

```powershell
.\env.local.ps1
```

Restart Codex Desktop or open a new terminal so environment variables are inherited.

### 4. Verify

```powershell
.\VERIFY.ps1
```

## Environment variables

All model helpers default to Headroom:

```text
*_BASE_URL=http://127.0.0.1:8787/v1
```

Required variables:

```text
GLM_API_KEY
GLM_MODEL
GLM_BASE_URL

KNOWLEDGE_MODEL_KEY
KNOWLEDGE_MODEL_ID
KNOWLEDGE_MODEL_BASE_URL

SEARCH_MODEL_KEY
SEARCH_MODEL_ID
SEARCH_MODEL_BASE_URL

POLISH_MODEL_KEY
POLISH_MODEL_ID
POLISH_MODEL_BASE_URL
```

Never commit real keys. Use `env.local.ps1`, which is ignored by git.

## Quick usage

### GLM code worker

```powershell
python $HOME\.codex\scripts\glm-module-worker.py --template
python $HOME\.codex\scripts\glm-module-worker.py --task task.md --mode code --auto-model --risk low
```

Strict diff mode:

```powershell
python $HOME\.codex\scripts\glm-module-worker.py --task task.md --mode diff --auto-model --risk medium
```

Batch mode:

```powershell
python $HOME\.codex\scripts\glm-module-worker.py --batch-dir .\.ai\glm-tasks --parallel 2 --mode code --auto-model --risk low
```

Metrics:

```powershell
python $HOME\.codex\scripts\glm-module-worker.py --metrics-summary
```

### Gemini knowledge consultant

```powershell
python $HOME\.codex\scripts\model-consultant.py --role knowledge --template
python $HOME\.codex\scripts\model-consultant.py --role knowledge --prompt knowledge.md
```

### Grok real-time search/evidence

```powershell
python $HOME\.codex\scripts\model-consultant.py --role search --template
python $HOME\.codex\scripts\model-consultant.py --role search --prompt search.md
```

### DeepSeek Chinese polish + logic review

```powershell
python $HOME\.codex\scripts\model-consultant.py --role polish --template
python $HOME\.codex\scripts\model-consultant.py --role polish --prompt polish.md
```

## Model routing philosophy

Use this decision ladder:

```text
1. Local deterministic tools first: rg, tests, logs, AST, project docs.
2. GPT-5.5/Codex for architecture, integration, verification, final decision.
3. GLM for bounded code/test/diff packets.
4. Gemini for world/domain knowledge gaps.
5. Grok for live facts, docs, errors, source-backed checks.
6. DeepSeek for Chinese polish and logic review.
7. Headroom for token-heavy model calls by default.
```

## GLM risk routing

```text
mechanical -> glm-4.7
low        -> glm-5
medium     -> glm-5.1
high       -> glm-5.2
```

Example:

```powershell
python $HOME\.codex\scripts\glm-module-worker.py --task task.md --auto-model --risk low --mode code
```

## When not to use workers

Keep GPT-5.5/Codex in direct control for:

- security/auth/payment/data deletion
- migrations with data-loss risk
- unclear architecture
- broad refactors
- final acceptance
- anything where reviewing a worker output costs more than writing it directly

## Packaging for a team

This repo is designed to be shared safely:

- no real API keys
- env template only
- install script copies skills/scripts into `~/.codex`
- verify script checks presence and helper templates
- metrics/cache are local and ignored

## Suggested repository description

> A Codex strategy pack for high-leverage multi-model coding: GPT-5.5 as architect, Headroom as token compressor, GLM as code workforce, Gemini as knowledge consultant, Grok as search retriever, and DeepSeek as Chinese logic/polish reviewer.

## License

Choose a license before publishing. MIT is a simple default for internal tooling, but confirm with your team.

