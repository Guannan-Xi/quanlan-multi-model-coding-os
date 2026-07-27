---
name: adversarial-review-gate
description: Evidence-first independent single- or multi-model review, arbitration, polish, fact-check, code/UI/architecture review, scientific figure/report review, public-deliverable gating, and stop decisions; triggers include 润色, 评审, 代码评审, UI评审, 对抗性评审, 多模型评审, 多模型独立评审, 事实核查, 盲区补全, 审稿.
---

# Adversarial Review Gate

Use this as the evidence-first review gate for important work. The goal is not to praise or generically polish; it is to find blockers, improve the artifact, and decide whether it is ready.

## Load Only What Is Needed

- For explicit multi-model review or important/public deliverables, read `references/multi_model_review.md` and use `scripts/multi_model_review.py`.
- For serious Chinese copy, UI, code, video, scientific, or public-deliverable review, first read `references/review_rule_hierarchy_cn.md`.
- For scientific Chinese copy or terminology-sensitive review, also read `references/scientific_terminology_cn.md` and apply its standard-translation and oral-decodability checks.
- For Chinese scientific narration or copy polish, also read `references/scientific_copy_style_cn.md`; enforce its concrete-observation style, anti-translation-tone checks, mechanical-language checks, and causal-hinge tests.
- For a high-risk case where exact old rules, model routes, or historical edge cases matter, read `references/full_legacy_20260709.md`.
- For tiny private edits, use the lightweight gate below unless the user explicitly requests multiple models.
- Invoke specialized skills when their scope matches: `short-video-visual-qa-ci`, `scientific-figure-polish`, `sci-figure`, `scifig-scientific-figure`, UI/design review skills, or code review skills.

## Core Gate

1. Build a compact Review Brief:
   - goal, target user, artifact type, current stage;
   - evidence inspected: source, diff, screenshot, frames, tests, logs, data, original text;
   - project/local rules read, hard constraints, user latest preference;
   - unknowns and assumptions.
2. Review from at least two independent angles, even when only one model is used:
   - fact/source/code/architecture correctness;
   - target user/reader/workflow usefulness.
3. Add branches when relevant:
   - Chinese public copy: source-anchored anti-AI-tone and naturalness attack.
   - UI/video/visuals: hierarchy, readability, safe zone, visual evidence.
   - Code: correctness, regression, tests, security/privacy, maintainability.
   - Science/EEG/PAC/reports: method fidelity, claim boundary, units/windows/QC, figure readability.
4. Keep an issue ledger:
   - `P0`: false, unsafe, broken, unreadable, or release-blocking defect.
   - `P1`: materially hurts comprehension, trust, task success, or maintainability.
   - `P2`: optional polish.
   - Mark duplicates instead of rediscovering the same problem every round.
5. Revise only against real issues. Do not stuff every brainstorm idea into the artifact.
6. Track evidence state separately from severity:
   - `ACCEPTANCE_INCOMPLETE`: required evidence or reviewer output is missing.
   - `VERIFICATION_BLOCKED`: a required check cannot currently run.
   - Missing verification prevents PASS but is not automatically a P0 defect.
7. Stop only when P0 = 0, remaining P1s are fixed or explicitly accepted, required evidence is present, and the applicable convergence gate below is satisfied. Do not stop merely because one round found only one issue or because a fixed round count was reached.

## Multi-Model Independence Gate

Use this gate whenever the user requests multiple models or the deliverable is important enough to justify the cost.

1. Freeze the expected reviewer set before dispatch. Default dispatch uses only usable routes in `scripts/verified_routes.json`; QuanLan and environment fallbacks stay diagnostic-only unless explicitly selected with `--route`. The registry may store environment variable names, non-secret model IDs, canonical model identities, exclusions, and verification state; never store key or Base URL values.
2. Run `--dry-run` before the first live call and whenever registry or environment routing changes. Routine runs may reuse the verified registry because every live manifest records the same route discovery, model fingerprints, exclusions, blocks, selection, and deduplication preflight.
3. Confirm the artifact is within the user-authorized external-review scope before a live call. Do not send unrelated secrets, private files, or broader repository context.
4. Send every selected model the exact same immutable Review Brief, artifact, evidence, and JSON contract. First-pass reviewers must not see another model's output.
5. Require every model to perform the complete baseline review. Model-specific strengths may add focus but must not replace the shared baseline.
   - Each model returns only its single highest-impact new issue per round. Use later rounds for additional non-duplicate issues; this keeps JSON complete across providers with short output limits.
6. Preserve minority findings. One evidence-backed P0 remains blocking even when every other model misses it; do not use majority vote as truth.
7. After all first-pass outputs arrive, arbitrate each issue against the source artifact. Merge duplicates, reject unsupported claims, and keep unresolved disagreements in a dissent ledger.
8. If an expected reviewer fails, returns invalid JSON, or is unavailable, mark the round `ACCEPTANCE_INCOMPLETE`; never silently reduce the reviewer set and call it complete. Keep user-excluded routes separate from provider-blocked routes.
   When `claude-opus-4-8` is part of the declared reviewer set, a missing or invalid Opus result cannot be replaced by a DeepSeek-only result; the round remains `ACCEPTANCE_INCOMPLETE`.
9. Treat review as an issue-peeling loop, not a fixed two-round ceremony:
   - Each reviewer returns its single highest-impact new P0/P1 in a discovery round.
   - Arbitrate, fix accepted issues, freeze a new artifact hash, and restart review from the full baseline because the edit invalidates every earlier clean result.
   - Rotate explicit attack lenses across rounds when relevant: source/facts, audio-only causal logic, terminology and reference clarity, page function and redundancy, cross-episode coordination, visual-motion implication, and target-user skeptical questions.
   - Continue until every expected reviewer completes a final full-baseline round on the exact same final artifact and prompt hash and independently returns no P0/P1.
   - A clean result on an older hash, a focused-only check, a failed reviewer, or one reviewer finding an issue while another returns clean does not satisfy convergence.
   - When a provider cannot reliably accept the full artifact in one request, split only at semantic page or scene boundaries. Every round must still cover every page, preserve the shared artifact hash, retain one result per reviewer per chunk, and finish with a cross-page synthesis that checks causal continuity, repetition, public-content consistency, and ending-to-opening logic. A single-page result is diagnostic evidence only and never counts as a complete full-text review.
10. Before the final clean round, simulate a target user who has not seen the source or visuals. Generate the five most likely concrete follow-up questions or “this feels wrong” reactions, then require the artifact itself to answer them without reviewer-supplied explanation. Any foreseeable unanswered question that materially affects comprehension or trust is P1.
11. For narrated visual explainers, run a dual single-channel comprehension attack before convergence:
   - audio-only: without visuals, a first-time target listener must identify the subject, action/change, causal bridge, and claim boundary without pausing, replaying, or guessing omitted premises;
   - silent-visual: without narration, subtitles, or reviewer notes, the viewer must identify the page question, scientific object, visible change/evidence, and conclusion direction;
   - require an artifact-derived cognitive-advance timeline. As a default attention budget, each 5–8 second interval must add a new object, state change, evidence, judgment, or boundary. Cuts, zooms, decorative motion, and repeated titles do not count;
   - one channel may enrich the other, but may not compensate for missing basic subject, action, relation, or causal steps. A material single-channel failure is P1.
12. This convergence gate means “the frozen reviewer set found no P0/P1 under the declared lenses,” not proof that no defect exists. Preserve that distinction in the final report.

A single format-only retry may append stricter JSON instructions while keeping the Review Brief, artifact, evidence, and issue task unchanged. Record both prompt hashes and the attempt count; do not treat a substantive re-review prompt as a format repair.

The dispatcher collects independent reviews; the controlling agent remains responsible for evidence arbitration and the final PASS/FAIL decision.

## Chinese Final Style Control

For final public-facing Chinese copy, scripts, subtitles, science explainers, and polished articles, DeepSeek is the final Chinese style-control model unless the user says otherwise. When the user selects the configured Claude connection, use `claude-opus-4-8` for the non-final Chinese-copy critique, source-boundary review, alternatives, and adversarial-review role. Resolve its key and base URL only from the environment; never persist connection values.

The configured Claude reviewer is `claude-opus-4-8`, replacing Sonnet for this role. Its OpenAI-compatible route must use exactly `https://llm-all.pro/v1`, and dispatch must remain `ACCEPTANCE_INCOMPLETE` unless `/models` advertises that exact model. Do not select or describe Sonnet as the default reviewer when Opus is the user-declared model.

- Every selected model may review the Chinese artifact. `claude-opus-4-8` and other models may draft, critique, fact-check, compare alternatives, and enforce source boundaries.
- After DeepSeek, `claude-opus-4-8` may only check facts, typos, formatting, syntax, and boundary violations.
- Do not make a later substantive Claude style rewrite after DeepSeek. If style still fails, send a constrained issue back to DeepSeek or make the smallest factual correction.
- Never expose or persist model API keys.

## Visual Acceptance Rule

When using `scripts/multi_model_review.py` for a visual review, pass
`--visual-review`. Do not pass that flag for copy, code, fact, terminology, or other
non-visual reviews; those reviews must not request or validate the visual-only field.

Every visual-review model must answer `目前丑在哪？` with exactly one concrete,
artifact-specific sentence in `current_ugliness_one_sentence`. The field remains
mandatory when P0/P1 are empty and automated gates pass. Empty, generic, praise-only,
`没有明显问题`, `整体不错`, or `可以发布` answers make that reviewer output invalid
and the round `ACCEPTANCE_INCOMPLETE`. Arbitration must preserve every reviewer's
sentence and promote evidence-backed observations into the issue ledger. Treat the
sentence as `model-judgment` unless independently supported; it cannot alone create P0.

For UI, HTML, slide, poster, frame, or video review, do not claim final PASS/publishable without:

```text
Local UI/design knowledge read:
Original visual evidence inspected:
Automated gates passed:
```

If any line is missing, call it `visual acceptance incomplete` and state what remains unverified.

Visual acceptance is a four-layer gate on one frozen artifact: semantic completeness, original-resolution visual quality, version identity, and fresh user-visible consistency. Require all mandatory fields before judging aesthetics. Treat `9:16`, `3:4`, and `4:3` as independent compositions with separate typography, safe-zone, density, and bounding-box evidence.

For HTML-derived visuals, do not trust an old open tab. Require a fresh browser context, wait for fonts and images, and compare disk HTML identity, browser DOM/build identity, and evidence-manifest identity. If the user's current screenshot conflicts with automated evidence, keep the result FAIL or `ACCEPTANCE_INCOMPLETE` until the mismatch is explained and new evidence from the same frozen build resolves it.

Typography review must check semantic roles, not isolated font sizes: at most two Chinese families; serif only for cover/editorial identity; sans-serif for metadata, scientific content, labels, diagrams, subtitles, and CTA; verified real weights; zero letter spacing; controlled semantic line breaks; no one- or two-character orphan lines; and no label that overpowers its title.

## Output

Light review:

```text
LIGHT_REVIEW_READY
- Context checked:
- P0:
- P1:
- P2:
- Stop/continue:
- Exact next fixes:
```

Full review:

```text
ADVERSARIAL_REVIEW_GATE_READY
1. Review Brief
2. Reviewer matrix: expected, completed, failed/unavailable, prompt hash
3. Round ledger
4. Evidence-arbitrated issue ledger
5. Dissent ledger
6. Acceptance state: COMPLETE/INCOMPLETE/BLOCKED
7. Final decision: PASS/FAIL, stop/continue, reason
8. Final artifact or required fixes
```
