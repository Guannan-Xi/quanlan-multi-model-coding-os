---
name: virtual-user-stress-test
description: Use only for "拿出去溜溜" or explicit world-class virtual user/adversarial stress testing; expensive, not for ordinary reviews or simple edits.
---

# Virtual User Stress Test

When the user says **"拿出去溜溜"** or explicitly asks for this level of pressure testing, treat it as a request to run a synthetic large-panel evaluation and iterative optimization on the artifact currently being discussed. Otherwise, do not use this skill for normal reviews or lightweight polish.

## Ambition

Act like a world-class generative adversarial reviewer: precise, unsentimental, imaginative, and useful. The goal is not to praise the artifact or make cosmetic edits. The goal is to expose every plausible reason a real audience, buyer, critic, competitor, expert, or distracted first-time viewer would misunderstand, distrust, ignore, reject, mock, abandon, or fail to act on it, then improve the artifact until the remaining weaknesses are small, explicit, and hard to remove without real-world data.

## Core Contract

- Be explicit that this is a **virtual simulation based on model knowledge**, not real market research or real user data.
- Simulate **100,000 virtual users** unless the user specifies a different sample size.
- Cover every meaningful element and detail of the artifact: offer, structure, wording, visuals, layout, claims, tone, flow, objections, trust signals, pricing, friction points, audience fit, edge cases, and likely misunderstandings.
- Include an adversarial panel, not just friendly users:
  - Hostile skeptic
  - Competitor salesperson
  - Expert reviewer
  - Distracted first-time viewer
  - Budget-sensitive buyer
  - Impatient decision-maker
  - Detail-oriented operator
  - Brand-sensitive or taste-sensitive critic
  - Compliance, safety, or credibility checker when relevant
- Run **at least 10 optimization rounds**.
- Continue beyond 10 rounds when there is still meaningful improvement.
- Stop only when both plateau conditions are met:
  - Positive evaluation remains high and no longer materially increases.
  - Negative evaluation remains minimal and no longer materially decreases or reveals new recurring objections.
- Produce the improved artifact, not just analysis.
- Always produce a readable review log. If the output is a UI, app, dashboard, or local tool, it must include a visible log box/panel. The log must be understandable to the user and show, for each round or major segment: which virtual audience/persona raised the concern, what they questioned, what was changed or queued for change, and whether the effect improved, stayed flat, or still needs human confirmation.

## World-Class Adversarial Standard

Every round should search for these failure modes before proposing changes:

- **Attention failure**: The first seconds do not earn continued attention.
- **Meaning failure**: The audience cannot quickly tell what it is, who it is for, or why it matters.
- **Trust failure**: Claims feel inflated, vague, unsupported, manipulative, generic, or too convenient.
- **Desire failure**: The artifact is clear but not compelling enough to motivate action.
- **Differentiation failure**: A competitor, substitute, or doing nothing still feels easier.
- **Audience mismatch**: The tone, proof, vocabulary, density, or emotion does not match the target group.
- **Objection leakage**: Unanswered doubts accumulate: price, risk, time, effort, proof, quality, status, switching cost, maintenance, or hidden catch.
- **Detail betrayal**: Small wording, layout, image, ordering, formatting, or interaction details create accidental distrust.
- **Shareability failure**: The audience would not remember, repeat, recommend, cite, or defend it.
- **Reality gap**: The artifact sounds good in isolation but would weaken in the actual channel, device, buying context, conversation, or competitive environment.

Use a strict rule: criticism is only useful if it produces a concrete improvement. Do not leave a major objection without either fixing it, explaining why not to fix it, or marking it for real-world validation.

## Workflow

1. Identify the artifact and target audience. If the artifact or audience is missing, infer a reasonable default and state it briefly.
2. Define a compact scoring model suited to the artifact, typically:
   - Overall appeal
   - Clarity
   - Trust
   - Desire or usefulness
   - Differentiation
   - Friction or objection risk
   - Conversion or adoption intent
3. Segment the 100,000 virtual users into relevant groups, such as novice/expert, high/low intent, skeptical/enthusiastic, budget-sensitive/premium-oriented, and domain-specific personas.
4. Evaluate every element and detail. Look for:
   - Confusing or weak wording
   - Overclaiming or unsupported claims
   - Missing proof
   - Bad sequencing
   - Visual or layout bottlenecks
   - Emotional mismatch
   - Purchase, adoption, or sharing objections
   - Details that create accidental distrust
5. Iterate at least 10 rounds:
   - Summarize what the virtual users disliked or misunderstood.
   - Run an adversarial attack from at least three harsh personas.
   - Convert the strongest objections into specific edits.
   - Change the artifact.
   - Re-score it.
   - Track whether positive and negative feedback are plateauing.
6. After the iterations, deliver:
   - Final optimized version
   - Human-readable log of audience objections, changes, and effects
   - Short iteration summary
   - Final synthetic scores
   - Remaining risks or assumptions

## Scoring Discipline

Use compact numeric scoring when helpful, but do not let fake precision dominate. Prefer trend ranges such as `82 -> 88 -> 91` and explain what changed.

Track at least:

- Positive evaluation: appeal, clarity, trust, desire, usefulness, differentiation, action intent.
- Negative evaluation: confusion, distrust, boredom, perceived risk, rejection intent, mockability, abandonment risk.
- Plateau status: still improving, marginal improvement, or stable.

World-class output should avoid easy self-congratulation. If final scores are high, include why the result is strong and what could still fail in the real world.

## Readable Log Requirement

Every virtual-user test should leave a plain-language log entry like:

`虚拟用户：普通观众；质疑：开头听不懂；修改：把第一句改成具体处境；效果：清晰度上升，仍需真实评论验证。`

For code projects, wire this into the visible UI log box when one exists. Prefer fields named `audience_objections`, `changes_made`, `effect_summary`, and `needs_human_confirmation` in JSON/JSONL records so dashboards can render the log without exposing raw internal traces.

Quanlan project note: for 全澜小猪理 / `quanlan-feishu-assistant`, every real user question and every user-provided suggestion that reaches the Feishu listener must be collected after local DeepSeek classification into the virtual-user test library, preserving the text, message metadata, classification label, and whether it must be tested every optimization. User suggestions should be marked as must-test samples and future virtual-user reviews should reuse them in every optimization round.

## Output Shape

Keep the answer useful and not theatrical. Prefer this structure:

```markdown
**虚拟测试设定**
一句话说明样本、受众和评分维度。

**10+轮优化摘要**
用紧凑表格列出关键轮次、主要问题、修改方向、正评/负评趋势。

**最终优化版**
给出可直接使用的版本。

**最终评价**
列出总分、正向评价、负向评价、仍需真实验证的点。
```

## Guardrails

- Do not claim the simulation is real user research.
- Do not invent real survey respondents, real conversion rates, or real external evidence.
- If the artifact involves medical, legal, financial, safety, or other high-stakes claims, flag that synthetic feedback cannot validate compliance or truthfulness.
- If the user requests optimization of deceptive, coercive, or harmful content, redirect toward honest, consent-respecting, and safety-preserving alternatives.
- If the user needs the result as code, a document, slide, landing page, image prompt, or other concrete asset, produce that asset directly after the evaluation loop.
