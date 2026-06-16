---
name: quanlan-multi-model-coding-os
description: "QuanLan? multi-model strategy router for coding and research: GPT-5.5/Codex as architect-verifier, Headroom as context saver, GLM as low-cost module workforce, Gemini as knowledge consultant, and Grok as real-time search/evidence retriever. Use for programming, product/domain reasoning, API/doc lookup, and cost-performance orchestration."
---

# QuanLan? Multi-Model Coding OS

Core strategy:

```text
GPT-5.5 / Codex = architect, repo reader, shell runner, verifier, integrator, final judge
Headroom        = universal context/token compression layer for GPT, GLM, Gemini, and Grok
GLM workforce   = low-cost bounded code/test/diff generator
Gemini          = world/domain knowledge consultant
Grok            = real-time search and evidence retriever
DeepSeek        = Chinese polishing and logic-review consultant
```

## Routing rule

Universal Headroom policy:

```text
Default model calls: Codex/GPT-5.5, GLM workforce, Gemini knowledge, and Grok search all route through http://127.0.0.1:8787/v1 when possible.
Bypass Headroom only for control-plane/tool-compatibility failures or if a specific model endpoint cannot be served through the Headroom upstream.
```

Environment defaults:

```text
GLM_BASE_URL=http://127.0.0.1:8787/v1
KNOWLEDGE_MODEL_BASE_URL=http://127.0.0.1:8787/v1
SEARCH_MODEL_BASE_URL=http://127.0.0.1:8787/v1
POLISH_MODEL_BASE_URL=http://127.0.0.1:8787/v1
```


Use local deterministic tools first. Then route only the missing part:

```text
Architecture / security / final acceptance -> GPT-5.5/Codex only
Long coding context -> Headroom route
Bounded low-risk code/test/diff -> gpt55-headroom-glm-workforce
Domain/background/world knowledge -> Gemini knowledge consultant
Latest docs/API/errors/prices/current facts -> Grok search retriever
Chinese polishing / logic review / argument clarity -> DeepSeek polish reviewer
```

Do not ask several models the same broad question. Ask narrow role-specific questions and return compact structured outputs.

## Model helpers

GLM code workforce:

```powershell
python C:\Users\QuanLan?\.codex\scripts\glm-module-worker.py --task task.md --mode code --auto-model --risk low
```

Gemini knowledge consultant:

```powershell
python C:\Users\QuanLan?\.codex\scripts\model-consultant.py --role knowledge --template
python C:\Users\QuanLan?\.codex\scripts\model-consultant.py --role knowledge --prompt knowledge.md
```

Grok search/evidence retriever:

```powershell
python C:\Users\QuanLan?\.codex\scripts\model-consultant.py --role search --template
python C:\Users\QuanLan?\.codex\scripts\model-consultant.py --role search --prompt search.md
```

DeepSeek Chinese polish and logic reviewer:

```powershell
python C:\Users\QuanLan?\.codex\scripts\model-consultant.py --role polish --template
python C:\Users\QuanLan?\.codex\scripts\model-consultant.py --role polish --prompt polish.md
```

Metrics:

```powershell
python C:\Users\QuanLan?\.codex\scripts\glm-module-worker.py --metrics-summary
python C:\Users\QuanLan?\.codex\scripts\model-consultant.py --role knowledge --metrics-summary
```

## Required output contracts

Gemini knowledge output should be compact JSON-like:

```json
{
  "domain_facts": [],
  "assumptions": [],
  "risks": [],
  "design_options": [],
  "recommended_constraints": [],
  "unknowns_requiring_search": []
}
```

DeepSeek polish output should identify logic issues and improve Chinese expression without changing intent:

```json
{
  "polished_text": "...",
  "logic_issues": [],
  "ambiguities": [],
  "risk_words": [],
  "structure_suggestions": [],
  "confidence": "low|medium|high"
}
```

Grok search output should include sources when available:

```json
{
  "query": "...",
  "answer": "...",
  "sources": [{"title": "...", "url": "...", "relevance": "..."}],
  "confidence": "low|medium|high",
  "last_checked": "..."
}
```

## Cost-performance policy

Optimize for:

```text
verified useful slices per GPT-5.5 high-value call
```

Default decision ladder:

1. Use `rg`, local files, tests, logs, AST, and project docs first.
2. Use Gemini only for domain knowledge gaps, not code generation.
3. Use Grok only for real-time facts or source-backed claims.
4. Use DeepSeek for Chinese polish and logic review when the deliverable is prose, product reasoning, or user-facing Chinese.
5. Use GLM for bounded implementation/test/diff packets.
6. Codex/GPT-5.5 integrates, verifies, and decides.
7. Cache and metrics must guide future routing.

## Safety limits

- Gemini and Grok do not edit files.
- GLM does not edit files directly.
- GPT-5.5/Codex must review all external-model outputs.
- For security/auth/payment/data deletion/migrations, GPT-5.5 owns the implementation or at least the critical review.
- Do not import long consultant transcripts into Codex context; summarize and keep sources/risks only.

