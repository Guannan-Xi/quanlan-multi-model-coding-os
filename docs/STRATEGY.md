# Strategy Brief

## The sharp version

XGN Multi-Model Coding OS is a cost-performance architecture for Codex: it prevents your most expensive model from wasting attention on low-value generation, while preventing cheaper models from making decisions they are not qualified to make.

## Roles

- GPT-5.5/Codex: judgment, execution, verification.
- Headroom: token compression for model calls.
- GLM: bounded code/test/diff production.
- Gemini: domain and world knowledge.
- Grok: live evidence and sources.
- DeepSeek: Chinese polish and logic review.

## Design principle

> Expensive models decide. Cheap models draft. Search models cite. Polish models clarify. Codex verifies.

## Success metric

```text
verified useful slices per GPT-5.5 high-value call
```

## Anti-goals

- Maximizing raw model calls.
- Letting workers own architecture.
- Copying full conversations into every model.
- Trusting search without sources.
- Accepting code without local verification.
