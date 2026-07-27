---
name: adversarial-review-gate
description: Use for any important task that needs review, polishing, brainstorming, fact-checking, code review, UI/visual review, architecture review, release acceptance, scientific/research polishing, PAC/EEG figure review, biomedical/neuroscience report polishing, figure captions, methods/results wording, or high-quality public deliverable. Must trigger when the user says 润色, 文案润色, 语言润色, 口播润色, 字幕润色, 脚本润色, 中文润色, 科研润色, 图注润色, UI评审, 代码评审, 对抗性评审, 多模型评审, 事实核查, 盲区补全, 审稿, or asks when to stop iterating. Builds a knowledge-grounded Review Council from the user's maintained knowledge base, then runs blindspot brainstorming, multi-role adversarial review, revision, and ARS/BrainstormGain stopping criteria. When suitable, dispatch independent reviewer roles as parallel subagents instead of doing every role serially in one thread.
---

# Adversarial Review Gate

This skill turns the user's local knowledge base plus model reviewers into a high-quality review council. It is meant for work where taste, correctness, evidence, and iteration all matter.

For the consolidated Chinese rule hierarchy, including the global adversarial review rule and its UI, code, and language-polish subrules, read `references/review_rule_hierarchy_cn.md` before important Chinese copy, UI, code, video, scientific, or public-deliverable reviews.

Use it for any important review task, including:

- Chinese copy, scripts, subtitles, titles, articles, brand language, science communication, public wording;
- fact-checking, terminology, source fidelity, scientific/medical/technical explanation;
- code review, architecture review, implementation acceptance, tests, security/privacy review;
- UI/visual/layout review, screenshots, charts, report figures, cards, slides, posters, video frames;
- scientific/research polishing, figure captions, methods/results wording, PAC/EEG charts, QC figures, and customer-facing biomedical or neuroscience reports;
- product/design/strategy brainstorming where the user worries their thinking is incomplete.

For tiny edits or private scratch work, run a lightweight version. For release-facing, customer-facing, scientific, code, UI, or high-risk work, run the full gate.

---

## 1. Core idea: Knowledge Base + Review Council

A review is only as good as the standards it reads. Before judging, build a small **Review Council** from the user's own knowledge base and the artifact's evidence.

The council has three layers:

1. **Knowledge Base** — local rules, taste, terminology, design standards, runbooks, examples, prior lessons.
2. **Reviewer Roles** — fact judge, editor, user/reader, UI designer, code reviewer, QA, domain specialist.
3. **Stopping Metrics** — BrainstormGain for idea discovery and ARS/MGR for review saturation.

## Chinese Final Control Gate

For Chinese public-facing wording, especially short-video scripts, subtitles, oral narration, science explainers, and polished articles, DeepSeek is the final Chinese style control model unless the user explicitly says otherwise.

- GPT may draft, critique, fact-check, compare alternatives, and enforce source boundaries.
- DeepSeek must do the final Chinese naturalness / anti-AI-taste / oral-script polish pass.
- GPT must not perform a later substantive style rewrite after DeepSeek.
- After DeepSeek, GPT may only run factual-boundary checks, typo/format checks, syntax checks, or reject a line that overclaims, invents facts, violates user taste, or breaks scientific boundaries.
- If rejection is needed, either send the constrained issue back to DeepSeek for revision or make the smallest factual correction without changing DeepSeek's overall Chinese style.
- Do not expose or persist model API keys in prompts, files, reports, logs, or user-facing summaries.

Review failure: mark P0/P1 if a Chinese deliverable claims to be final-polished but GPT made the last substantive Chinese style rewrite after DeepSeek.

Chinese copy issues learned from user feedback:

- Treat "sounds smooth" as insufficient. The line must sound like a Chinese speaker would naturally say it in the target medium.
- Do not let GPT perform the final Chinese polish after DeepSeek. GPT's final role is gatekeeper, not stylist.
- If a line feels like AI translation or fake oral language, send it back to DeepSeek with concrete objections; do not let GPT secretly rewrite the style.
- Concrete banned/problem patterns for review: "会跟着变化", "两件事都会变慢", "会影响身体很多方面", "海马里的反应会不会接近", "有一定关系", "底层机制是什么", "信息量有点高", "我们直接进入", numbered mechanical transitions such as "第一篇/第二篇/第三篇" when the user wants natural hooks.
- For scientific scripts, do not create a cleaner narrative framework, shared theme, or "this episode is actually about..." if the source only supports a progress/news brief.
- Audience baseline for QuanLan science scripts: science/engineering senior undergraduates and graduate students, not PhD specialists in that subfield. Prefer wording they can understand on first hearing. Avoid dissertation-style abstraction terms in the main oral sentence, including `神经表征`, `语义表征`, `神经活动结构`, `神经活动空间`, `低维神经几何`, `neuron population`, or `prefrontal neural geometry`. If a source-required term must appear, translate it immediately into a concrete observation such as `大脑处理词义时的活动模式`, `两类活动模式更容易区分`, or `训练后重叠减少`.
- Do not use strained metaphors or cleverness unless the source/image clearly supports the metaphor and it improves comprehension.
- Do not over-correct into casual speech. For QuanLan science videos, the target is professional and easy to understand, not chatty. Flag wording that sounds like a casual vlog when the artifact is a scientific progress brief.
- Preserve accurate scientific terms when they are already audience-friendly enough. Do not replace terms such as `皮层旋转波`, `tau 病理`, `双任务`, `语义空间`, or `轴突连接` with looser phrases like `神经波`, `脑病`, `聊的五件事`, or other vague casual wording.
- Dates in public-facing scripts and HTML must match the actual publish/release date requested by the user. Review both spoken copy and on-screen fields such as `issue`, `publish_date`, cover date, and metadata.
- For neuroscience oral scripts, avoid object-storage or crude clinical shorthand unless the source uses it. Flag phrases such as `分开存放`, `直接看人`, `共享相似`, `脑病`, and `抢神经元` when they make the science sound imprecise or awkward. Also flag over-abstract specialist wording such as `神经表征`, `语义表征`, `神经活动结构`, and `神经活动空间` when simpler wording can carry the meaning. Terms such as `基于小鼠模型`, `tau 蛋白病理`, and `争用同一批神经元` may stay when the sentence has already established the experiment/model and observed comparison.
- A good polished sentence should be professional, precise, and still understandable on first hearing. It should not feel like a textbook translation, a marketing slogan, a casual vlog, or a clever analogy trying too hard.
- Global anti-repetition rule: polishing must not repeat the same information function in smoother words. For any public copy, article, slide, UI page, script, report, or CTA, label each sentence/paragraph/page/module by its main information function: greeting, background, scope entry, question, object, method, finding, explanation, example, conclusion, or action. Adjacent units must not perform the same function unless the later unit clearly moves to a deeper information level. Common failures: opening states the scope and the next paragraph restates the same scope; title asks a question and the first sentence repeats it; summary says the point and body paragraph repeats it in other words; page description, card, and button all repeat the same function; ending repeats the previous conclusion without moving to takeaway or action; "in other words" introduces no new explanation. Review failure: mark P1 when adjacent units repeat function without new information, when two consecutive openings delay entry into substance, or when title/lead/first line compete for the same attention slot. Fix by keeping the more specific sentence, deleting empty setup, and layering scope -> concrete question -> object/method/finding.

Do not replace the user's taste with generic AI taste. Extract the user's taste from local knowledge, examples, prior artifacts, and explicit instructions.

---

## 2. Knowledge lookup before review

Read the smallest useful set of local knowledge before strong judgment.

### Always check

- Current global/workspace `AGENTS.md` instructions.
- Project docs directly related to the artifact: `README`, `DESIGN.md`, `VIS`, `术语规范.md`, `SOP`, `质量门控`, `验收清单`, architecture docs, test docs.
- Existing examples: accepted screenshots, previous releases, reference copy, UI patterns, tests, nearby code.
- The actual evidence being reviewed: source file, rendered screenshot, HTML, video frame, diff, test output, logs, or source excerpt.

### Project rules and assets precedence

Project-level standards and assets override generic reviewer taste. Before a serious review, check whether the current project has local rules or assets that define the intended target:

- local `AGENTS.md`, `.codex/`, `.claude/`, `README`, `DESIGN.md`, `VIS`, `术语规范.md`, `SOP`, `质量门控`, `验收清单`;
- architecture notes, API/data contracts, test plans, release plans, lint/test configs, schema files, fixtures, accepted snapshots;
- brand/design assets, templates, prior approved screenshots, reference copy, canonical examples, machine-readable specs;
- nearby code/tests/components when reviewing code or UI.

If relevant project assets exist but were not inspected, say so in the Review Brief and do not claim final acceptance. If project assets conflict with general knowledge-base taste, follow the project assets unless they contradict the user's newest instruction or create a safety/factual issue.

### Recurrence control

Do not let the same problem appear round after round.

- Maintain stable issue IDs in the issue ledger.
- Mark repeated findings as `duplicate`, not `new`.
- At the start of each later round, verify that previous P0/P1 fixes actually worked before searching for fresh issues.
- Ask reviewers to find new risk or failed fixes, not restate old findings.
- When a P0/P1 pattern recurs across sessions or artifacts, write a short stable rule to the project's `recurring_defect_patterns.md` when available, or to the user's knowledge base if it is cross-project.
- A review that rediscovers a known recurring defect without checking the prior pattern is itself incomplete.

### Where to look for XGN / QuanLan work

Use narrow lookup. Do not scan all drives.

Prefer these locations when relevant:

- `D:\QuanLanKnowledgeBase\`
- `D:\QuanLanKnowledgeBase\learning-notes\design\`
- `D:\QuanLanKnowledgeBase\source-repos\ui-design-guidelines\`
- `D:\Quanlan\全澜脑科学视频号\`
- project folders such as `13_机器可读规范`, `07_制作流程SOP`, `08_验收清单`, `03_HTML动效模板`, `04_章节脚本`.

If the right knowledge file is missing, say what was missing and continue with current instructions and visible evidence.

### Extract a Review Brief

After reading local knowledge, summarize it before reviewing:

```text
Review Brief
- Goal:
- Target user:
- Hard rules:
- Project rules/assets read:
- Prior recurring defects checked:
- Taste/style rules:
- Terminology/design/code constraints:
- Evidence inspected:
- Unknowns / assumptions:
```

This prevents generic AI review.

### UI / video delivery evidence gate

For UI, HTML, screenshot, slide, poster, short-video, or rendered-frame work, a final "done", "PASS", "publishable", or "accepted" claim requires all three evidence lines:

```text
Local UI/design knowledge read:
Original visual evidence inspected:
Automated gates passed:
```

If any line is missing, mark the result as `visual acceptance incomplete` and say what remains unverified. Source-only review can guide implementation, but it cannot be final visual acceptance.

---

## 3. Blindspot Brainstorm phase

Use this phase when the user wants missing angles, says their thinking may be incomplete, asks for brainstorm, or the task is strategic/creative/high-impact.

Brainstorm is not review. It expands the search space before drafting or judging. Mark brainstorm outputs as **ideas, not facts** until verified.

### Steps

1. Read local knowledge and constraints first.
2. Ask GPT-5.5 or the final-owner role for boundaries: what is safe, forbidden, risky, or unknown.
3. Ask GLM-5.2 or generation role for alternative angles, phrasings, implementation options, or design directions.
4. Ask Claude/Fable5 or reader/editor role for user blind spots, fatigue points, taste issues, and likely objections.
5. Ask the domain/fact/code/UI role for hidden risks the user did not mention.
6. Cluster ideas:
   - `Must use`
   - `Consider`
   - `Park for later`
   - `Reject / conflicts with goal`
   - `Needs verification`
7. Feed only `Must use` and selected `Consider` items into the draft or review. Do not stuff every idea into the artifact.

### BrainstormGain

Use this to know when brainstorming has saturated.

Idea value:

```text
A = 30  Must consider
B = 10  Useful but optional
C = 3   Small hint
D = 0   irrelevant / conflicts with goal
```

Multipliers:

```text
New angle = 1.0
Variant of known angle = 0.4
Duplicate = 0.1
Actionable = 1.0
Directional = 0.5
Vague = 0.1
```

Formula:

```text
BrainstormGain = sum(Value × Novelty × Actionability)
```

Stop brainstorming when:

```text
BrainstormGain < 15% of first brainstorm round
AND new A ideas = 0
AND new B ideas <= 2
```

Then move to drafting/review. Do not brainstorm forever.

---

## 4. Model and reviewer roles

Use real models when available. If unavailable, simulate the role and label it.

### Parallel subagent mode

When the artifact is important and reviewer roles are independent, use parallel subagents instead of serially simulating every role in one thread.

Use parallel subagents for:

- code review + security/privacy + test coverage review;
- UI/layout review + accessibility + copy/reader review;
- fact/source review + terminology review + anti-AI editor;
- architecture review + QA/release acceptance;
- blindspot brainstorming where multiple angles can be explored independently.

Do not use parallel subagents when:

- the task is tiny, private scratch work, or a simple local edit;
- reviewers need strict sequential context from a previous reviewer;
- external writes, secrets, or sensitive data would be exposed unnecessarily;
- the cost/latency overhead is larger than the review value.

Merge subagent outputs into one issue ledger. Deduplicate repeated issues before calculating ARS/MGR. Label any simulated role if a real model or subagent was unavailable.

### GPT-5.5 — final owner / fact and architecture judge

Use for:

- facts, source fidelity, science/medical/legal/technical boundaries;
- architecture, acceptance, release gate;
- P0/P1 classification;
- final PASS/FAIL.

Ask it to separate true P0 problems from style preferences.

### GLM-5.2 — generation / concrete revision / implementation

Use for:

- Chinese rewriting;
- producing alternative candidates;
- applying reviewer feedback;
- concrete code implementation when exact changes are specified.

Do not let it be the final judge for facts, safety, architecture, or science.

When a real GLM-5.2 reviewer/generation fold is needed, use the QuanLan model-env helper rather than ad-hoc API code:

```powershell
python D:\QuanLanKnowledgeBase\tools\model-env\quanlan_model_call.py --profile glm --prompt-file <prompt> --output-file <output>
```

The `glm` profile is resolved by `D:\QuanLanKnowledgeBase\tools\model-env\quanlan_model_env_resolver.py`. Its preferred route for adversarial-review generation/revision is:

- API key env var: `ZCODE_GLM_TRIAGE_API_KEY`
- Base URL env var: `ZCODE_GLM_TRIAGE_BASE_URL`
- Model env var: `ZCODE_GLM_TRIAGE_MODEL`
- Current base URL: resolve at runtime from `ZCODE_GLM_TRIAGE_BASE_URL`.
- Current model: resolve at runtime from `ZCODE_GLM_TRIAGE_MODEL`.

Never paste or print the key in prompts, reports, receipts, diffs, or review outputs. If the route is unavailable, mark the GLM-5.2 fold as unavailable/incomplete and continue with a labeled simulated role only when the task can safely proceed.

### Claude / Fable5 — reader/editor/design feel

Use for:

- reader/user fatigue;
- naturalness and anti-AI tone;
- taste, rhythm, copy feel;
- UI/UX critique and design taste;
- exact replacement sentences.

Do not let it override verified facts, required terminology, tests, or source truth.

### Role palette

Pick roles that match the task:

- Fact judge
- Domain expert
- Target reader/user
- Anti-AI editor
- UI designer / visual reviewer
- Accessibility reviewer
- Code reviewer
- Security/privacy reviewer
- QA/test reviewer
- Product owner / business reviewer

### DeepSeek reviewer route

When a real DeepSeek reviewer is needed for adversarial review, QNACR, Chinese logic review, wording review, or independent L1-L3 attack rounds, use the QuanLan model-env helper instead of ad-hoc API code:

```powershell
python D:\QuanLanKnowledgeBase\tools\model-env\quanlan_model_call.py --profile deepseek --prompt-file <prompt> --output-file <output>
```

The `deepseek` profile is resolved by `D:\QuanLanKnowledgeBase\tools\model-env\quanlan_model_env_resolver.py`. Its current preferred route is:

- API key env var: `DEEPSEEK_CLAUDECC_API_KEY`
- Base URL env var: `DEEPSEEK_CLAUDECC_BASE_URL`
- Model env var / override: `DEEPSEEK_CLAUDECC_MODEL` or `quanlan_model_overrides.json`
- Current base URL: resolve at runtime from `DEEPSEEK_CLAUDECC_BASE_URL`.
- Current model: resolve at runtime from `DEEPSEEK_CLAUDECC_MODEL` or the local override file.

Never paste or print the key in prompts, reports, receipts, diffs, or review outputs. If the route is unavailable, mark the DeepSeek fold as unavailable/incomplete and continue with a labeled simulated role only when the task can safely proceed.

---

## 5. Core loop: boundary -> brainstorm -> draft -> attack -> revise -> gate

### Round 0 — boundary setting

Before generating a candidate, set boundaries.

For copy/facts:

- safe claims;
- too-strong claims;
- required terms;
- forbidden wording;
- source-fidelity risks.

For code:

- acceptance criteria;
- architecture constraints;
- risk areas;
- required tests;
- no-go changes.

For UI:

- product goal;
- target user;
- local design constraints;
- visible evidence needed;
- likely P0 layout/readability risks.

### Optional Round B — blindspot brainstorm

Run when missing angles matter. Cluster ideas before using them.

### Round 1 — candidate

Ask the generation/implementation role to produce the first candidate.

- Copy: short, concrete, term-stable.
- Code: minimal diff, tests or test plan.
- UI: concrete layout/style changes plus screenshot/render evidence when possible.
- Strategy/product: explicit assumptions and options.

### Round 1 Attack — adversarial council

At minimum use two attacks:

- user/editor/design attack;
- fact/code/architecture/source attack.

Each attack must output:

```text
P0:
P1:
P2:
Exact fixes:
What would make you reject this:
```

For language polishing, especially Chinese summaries, textbook/chapter interpretation, scientific abstracts, scripts, subtitles, page copy, and public-facing copy, add a third mandatory attack:

- source-anchored anti-AI-polish attack.

This attack checks whether the rewrite invented a cleaner logic than the source actually provides. Treat this as source fidelity, not style preference.

```text
Source anchor table:
- sentence:
- source support: exact quote / section heading / paragraph id / none
- support level: explicit / compressed / reader aid / unsupported
- claim strength changed: no / stronger / weaker / unclear
- invented structure risk: none / possible / yes

Structural hallucination check:
- Did the polish add a frame such as "核心逻辑是...", "不是A而是B", "作者想让你...", "顺着...看", "从X到Y", or "真正回答的是..."?
- If yes, is that frame explicitly present in the source wording, headings, or section order?
- If not explicit, mark P0 for scientific/educational/source-facing copy, or P1 for low-risk private notes.

Anti-AI-taste check:
- Does the sentence sound smooth because it hides missing evidence behind abstract words?
- Does it use explanatory scaffolding instead of the source's actual organization?
- Does it make a reader believe the source has a clearer argument than it actually has?
```

### Round 2 — revise from attacks

Feed the candidate and attacks back to the generation/implementation role:

- fix P0 first;
- fix high-value P1;
- preserve stable good parts;
- do not add new facts, mechanisms, examples, dependencies, or visual elements unless needed;
- do not let style improvements break truth.

### Round 2 Attack — hidden problem search

Ask reviewers not to repeat old issues. Look for:

- new problems introduced by revision;
- hidden fact/logic drift;
- remaining AI/PPT/report tone;
- invented source logic, invented author intention, or "helpful" reading routes not present in the source;
- remaining UI/code risk;
- whether previous fixes really worked.

### Final Gate

The final owner returns:

```text
PASS / FAIL
P0 count:
Unresolved P1 count:
ARS / MGR:
Reason to stop or continue:
Final required changes, if any:
```

Only proceed to release, HTML, deployment, external write, or final answer when the gate passes.

---

## 6. ARS stopping metric

Stop by evidence, not by a fixed number of rounds.

### Issue record

```text
IssueID:
Page/file/component:
Type: F/T/S/L/R/H/V/C/Q
Severity: P0/P1/P2
Description:
Newness: new / refined / duplicate
Actionability: exact / directional / vague
Weight:
Fixed: yes/no
```

### Issue types

```text
F = fact error
T = terminology error
S = source fidelity / requirement drift
L = logic or causality
R = reader/user comprehension
H = human tone / anti-AI style
V = visual/layout/accessibility
C = code correctness/architecture
Q = tests/QA/release evidence
```

### Weights

```text
P0 = 100
P1 = 25
P2 = 5

F fact = 1.5
T terminology = 1.4
S source fidelity = 1.4
C code correctness/architecture = 1.4
L logic/causality = 1.3
Q tests/QA = 1.2
R reader/user comprehension = 1.0
V visual/layout/accessibility = 0.9
H human tone/anti-AI style = 0.8

exact fix = 1.0
directional = 0.6
vague = 0.2

new = 1.0
refined = 0.5
duplicate = 0.1
```

Formula:

```text
IssueWeight = SeverityBase × TypeMultiplier × Actionability × Newness
RoundGain = sum(IssueWeight)
ARS = RoundGain / RoundGain_round1
MGR = RoundGain / RoundGain_previous
```

Stop when all are true:

```text
P0 = 0
Final gate = PASS
Unresolved P1 <= 2
ARS < 0.10
MGR < 0.25
At least 80% of new issues are P2/style/preference
```

Continue when any is true:

```text
New P0 appears
New fact/term/source/code issue appears
Two or more reviewers raise the same P1
Revision introduces a new problem
UI screenshot shows clipping, bad break, overlap, or unreadable text
Tests fail or evidence missing
Final gate = FAIL
```

Hard cap: 5 review rounds. If still not converged, stop and surface the conflict. The likely issue is unclear requirements, missing source material, or a human decision.

---

## 7. Family-specific gates

### A. Chinese copy / science communication

Use `chinese-polish-risk-words` when available.

Rules:

- Keep facts, scope, uncertainty, and technical terms.
- Prefer short, concrete Chinese.
- Do not invent examples, numbers, mechanisms, or stronger causes.
- Do not invent source structure, author intention, chapter logic, reading route, or explanatory framework. Phrases such as `本章不是...而是...`, `作者想让你...`, `核心逻辑是...`, `本质上...`, `顺着...看`, `从...到...`, and `真正回答的是...` are high-risk unless the source explicitly says or structures it that way.
- Require a source anchor for every key sentence in source-facing polish: exact quote, section heading, paragraph id, figure/table, or a clear label `reader aid, not source claim`. Unsupported source-facing frames must be removed, not made smoother.
- Avoid cheap phrases: `一口气讲清`, `颠覆认知`, `本质就是`, `底层逻辑`, `秒懂`, `狠狠拿捏`.
- For spoken short-video scripts, flag mechanical scaffolding as an explicit review defect: repeated setup/closing phrases such as `现在开始` / `追踪完毕`, directory-style narration such as `第一篇...第二篇...第三篇...`, repeated section openers like `第N篇，X`, and filler endings like `第N篇结束`. Prefer content-driven transitions that follow the idea being explained.
- Check whether a tired reader can understand it without losing accuracy.

Evidence-staircase gate for science/news/research scripts:

- Target comprehension level: science/engineering senior undergraduate or graduate student outside the paper's narrow subfield. If a sentence requires PhD-level domain training to parse on first hearing, mark it as a review defect even if it is technically accurate.
- A polished scientific sentence must preserve the evidence order: `study subject/model -> task/intervention/measurement -> observed result -> bounded interpretation`.
- Flag P1, or P0 for public source-facing copy, when a sentence jumps straight to abstract conclusions such as `语义表征并非完全分离`, `呈现相似的神经活动结构`, `大脑重新分配资源`, `神经活动空间中分得更开`, `减少干扰`, `菌群与 tau 病理存在关联`, or `代谢物促进 tau 聚集` without stating the experiment/model and what was actually observed.
- Do not turn observed pattern changes into intentional brain strategy. Prefer `研究者观察到训练后两类活动模式更容易区分` over `大脑会重新分配资源`.
- Keep model boundaries visible. For mouse, organoid, cell, in vitro, computational, or metabolite-screening evidence, say the boundary before the result if the next sentence might sound like a human clinical conclusion.
- Separate evidence layers instead of stitching them into one causal chain: animal intervention, metabolite association, and model/seed assay results must each say what it can and cannot support.
- Dissertation-style abstraction terms should not carry the main oral sentence. Avoid `神经表征`, `语义表征`, `神经活动结构`, `神经活动空间`, `相关分子`, and `促进` unless the sentence also says the concrete observation in plain words. Default replacements: `大脑处理词义时的活动模式`, `两类任务的活动模式`, `活动模式更相似/更容易区分`, `候选代谢物`, `在模型实验中推动/增加`.
- Review output should include `missing_evidence_step`, `overstrong_causality`, `model_boundary_missing`, and `term_before_setup` when these problems appear.

For textbook chapters, papers, abstracts, and any source interpretation, language polishing must include these gates:

```text
source_anchor_table: present | missing
unsupported_frame_count: <number>
invented_author_intent_count: <number>
not_A_but_B_claims_checked: pass | fail
claim_strength_preserved: true | false
evidence_staircase_checked: pass | fail
model_boundary_checked: pass | fail
final_decision: pass | revise | reject
```

For neuroscience:

- `neural circuit` = `神经环路`.
- `closed-loop / feedback loop` = `闭环 / 反馈回路`.
- Do not write `神经回路` for neural circuit.
- Do not reduce behavior to only movement/action.
- Do not turn “participates in” into “determines”.

### B. Code review

Ground review in the codebase:

- read relevant AGENTS.md, README, architecture docs, test config, nearby code;
- identify exact files/symbols;
- distinguish correctness, security, maintainability, performance, and style;
- require tests or a reason tests are not possible;
- prefer the smallest safe patch over broad rewrites.

P0 examples:

- data loss, security exposure, auth bypass, privacy leak;
- broken public API or production path;
- failing tests in touched behavior;
- contradiction with project architecture or user instruction.

### C. UI / visual review

Use visible evidence. Do not claim final visual acceptance without screenshots, rendered frames, or a live URL.

Read relevant design/brand docs and inspect:

- hierarchy;
- color/contrast;
- typography;
- spacing/alignment;
- brand fit;
- target-device readability;
- accessibility;
- interaction states;
- screenshot or Playwright evidence.

P0 examples:

- important text clipped or too small;
- logo/brand broken;
- mobile target unreadable;
- CTA broken or misleading;
- unsupported capability shown as available;
- visual claim contradicts product/source truth.

### D. Scientific research figures and reports

Invoke `scientific-figure-polish` when the artifact involves scientific/research polishing, biomedical or neuroscience report wording, figure captions, methods/results/QC explanation, PAC/EEG charts, PSD plots, time-domain traces, heatmaps, statistical plots, or publication-style Matplotlib figures.

When the input is structured table data such as `.xlsx`, `.xls`, `.csv`, `.tsv`, pasted tables, DataFrame-like exports, or similar tabular/structured data and the user wants publication-style charts, statistical comparison figures, captions, or a traceable figure/report workflow, also invoke `sci-figure` as the plotting workflow specialist.

When the user asks for a full scientific figure package, journal-style audit, multi-panel composition, figure export package, figure claim ledger, or submission-readiness review, invoke `scientific-figure-suite` as the heavy scientific-figure workflow router.

When the user asks to create a conceptual scientific schematic, mechanism diagram, graphical abstract, pathway/workflow illustration, or grant roadmap figure, invoke `scifig-scientific-figure`. Do not use this image-generation-oriented skill for PAC/EEG data-derived plots unless the user explicitly asks for a schematic or graphical abstract.

The scientific branch is a specialized gate inside the global review. It must run before final PASS/FAIL when a public or customer-facing scientific artifact is in scope.

Scientific Review Brief must add:

```text
Scientific question:
Data/source inspected:
Method/QC facts:
Figure evidence inspected:
Claim boundary:
```

Required attacks:

- scientific fact/source attack: checks method fidelity, units, windows, preprocessing, statistics, and claim strength;
- target reader attack: checks whether a customer can understand what the figure shows and what remains uncertain;
- figure/layout attack: checks axes, legends, colorbars, annotations, compression, and whether labels cover peaks or evidence.

P0 examples:

- the report turns an exploratory or noisy result into a confirmed neural/clinical mechanism;
- the figure omits units, windows, channel inclusion, QC status, or color scale needed to interpret the result;
- PAC/EEG plots use a misleading frequency band, color scale, preprocessing description, or low-pass/high-pass condition;
- before/after QC figures change axes or scaling in a way that hides artifacts or creates artificial improvement;
- annotations, labels, legends, or compression hide heatmap peaks, spectral peaks, waveforms, or colorbars;
- customer-facing text includes internal attempts, debug history, or irrelevant exploratory branches.

Acceptance rule:

```text
PASS only if:
- scientific-figure-polish was applied for public/customer-facing scientific artifacts; deem it unnecessary only for private, tiny, or non-scientific edits;
- sci-figure was applied when structured data plotting/statistical figure generation was in scope;
- scientific-figure-suite or scifig-scientific-figure was applied only when its heavier figure-package or schematic-generation scope matched the request;
- evidence and limits are stated without overclaiming;
- figure labels, units, windows, color scales, and captions are sufficient for the target reader;
- P0 count = 0.
```

### E. Short-video visual branch

Use this branch for vertical short videos, Reels/Shorts/TikTok-like clips, video covers, title cards, subtitle-heavy scenes, storyboard frames, and any review asking whether text is too large, too small, crowded, off-safe-zone, or publishable.

For publishable or near-publishable video work, invoke `short-video-visual-qa-ci` as the specialized gate. The global adversarial review owns the final PASS/FAIL, but it must not approve the video without original-resolution visual evidence.

Do not treat platform advice as one universal law. Platform safe zones and UI overlays change by placement, caption mode, ad format, and app version. Use current official platform docs when exact placement is business-critical; otherwise mark the values below as default 1080x1920 review thresholds.

Short-video Review Brief must add:

```text
Format / platform:
Canvas:
Evidence inspected: original frames / video / screenshot / contact sheet only
Must-read text:
Primary visual:
Safe-zone assumption:
Audio/subtitle sync in scope: yes/no
```

Short-video copy hook review reserve:

When reviewing or polishing oral scripts, captions, title cards, or page-by-page video narration, test whether each opening hook uses an appropriate form rather than defaulting to stiff questions or numbered announcements. Available forms include direct question, counterintuitive statement, everyday example, common-belief challenge, contrast / before-after, specific scene, result-first lead, boundary-first lead, method hook, stakes hook, definition hook, continuation hook, and list / catalog hook for directory pages.

Hook selection rules:

- Do not force questions. A hook can be a question, a sourced counterintuitive statement, a plain scene, a result-first sentence, or a boundary-first sentence.
- Do not force sequence labels. "First/second/third" is acceptable only when the user asks for a catalogue style; otherwise prefer content-specific hooks or light transitions.
- Do not make every paper share one artificial theme. For progress/news briefs, it is acceptable that the studies are simply separate recent findings.
- Use plain setup before technical terms. Let the listener understand the situation before hearing terms such as hippocampus, tau pathology, low-dimensional neural geometry, or cortical topography.
- Prefer flat, everyday Chinese over clever phrasing. Examples of acceptable shapes: "同时做两件事时，为什么会互相干扰？"; "这项研究没有直接看人，而是在小鼠模型里看..."; "研究者记录了...".
- If the hook is a metaphor, verify that it is supported by the source or the visual. Otherwise mark it as forced cleverness.
- Professional-easy balance: do not make the script too casual while removing AI taste. Prefer `今天的内容速览`, `皮层旋转波`, `双任务`, `tau 病理`, `神经活动模式` over vague casual phrasing such as `今天聊的五件事`, `神经波`, `脑病`, or `一个一个往下看` when the piece is a neuroscience progress brief.
- Directory page rule: a directory page should provide real information, not just "look at the titles"; but it should sound like an information guide, not a chatty preview. It may name the five topics compactly while leaving time for the audience to read the visual directory.
- Date consistency rule: for cover/opening/date-bearing pages, check both oral copy and on-screen date fields. If the user says "today", use the concrete current date from the environment and update all visible/data date fields that drive the HTML.

The hook must be anchored in the source, study question, or a plain everyday observation. It must not invent grand logic, fake causality, author intention, or clever analogies. Flag P1/P0 when hooks contain fake naturalness such as "will follow changes", "many aspects", "both things become slow", "has a certain relationship"; sudden expert terms before context; animal/model results phrased as human conclusions; or empty suspense such as "the answer may surprise you" without concrete content.

Chinese hook anti-patterns from user feedback: "会跟着变化", "两件事都会变慢", "肠道菌群会影响身体很多方面", "海马里的反应会不会接近", "信息量有点高，我们直接进入", "今天要聊的五件事", "神经波", and mechanical transitions like "第一篇，X。第二篇，Y。第三篇，Z。" Treat them as P1 unless the surrounding context clearly makes them natural and technically accurate.

Default 1080x1920 visual thresholds:

- body subtitles: preferred 46-64 px; P0 if must-read text is below 42 px or unreadable at phone preview size;
- key labels: preferred 34-44 px; P0 if evidence labels needed for comprehension are below 34 px;
- hook/title: preferred 80-120 px; P1/P0 if above 150 px or occupying more than about 25% of screen height and it suppresses the subject;
- CTA/action prompt: preferred 52-76 px; P1 if it feels like an ad layer that steals the shot before the message is understood;
- text block density: at most 2 main subtitle lines plus 1 small label in ordinary shots;
- Chinese line length: prefer 8-14 characters per line; split or rewrite above 16 characters unless the frame is intentionally text-led;
- total text height: usually <= 18%-22% of screen height; opening title may reach about 25% only when it is the designed focal point;
- horizontal margins: at least 64 px; use 60-100 px as normal design padding;
- conservative safe areas: top 220-280 px, bottom 420-670 px, right 140-200 px, left 60-100 px when platform overlay risk is unknown;
- spacing between independent focal elements: at least 24 px;
- contrast: WCAG 4.5:1 for normal text; large decorative title may use 3:1 only if original-resolution review remains legible.

Code-stage visual gates should run before final visual review whenever the artifact is generated from HTML, CSS, canvas, slides, templates, or a video renderer. Implement the smallest available automated checks for:

- minimum font sizes and maximum text lines/Chinese characters per line;
- bounding-box collisions between title, subtitle, static caption, dynamic subtitle, CTA, logo, chart labels, and main visual;
- safe-zone intrusion for platform top/bottom/right overlays;
- main visual width/area ratio and title height ratio;
- required scrim/dimming behind text when an image-heavy background crosses the text area;
- forbidden filler CTA or repeated template phrases;
- source HTML/frame/video hash consistency so render, screenshots, and final video come from the same current artifact.

If a code-stage gate is feasible but missing, list it as a P1 process defect. If the gate exists and fails, do not bypass it with visual taste judgment; fix the producer or the layout rule.

Readability attacks must include the phone-preview test:

```text
At phone preview size and normal viewing distance, can a viewer read the must-read text in about 0.8-1.0 seconds?
Does the viewer see the subject/action/product before decorative text?
Does text remain readable when the frame is paused, compressed, and viewed with platform UI overlays?
```

Common P0 failures:

- contact sheet only, with no original-resolution frame/video inspection for a publish decision;
- must-read subtitle, title, label, logo, or CTA is below threshold, clipped, low contrast, or OCR/manual review cannot read it;
- platform overlay or reserved right/bottom area covers key text, face, product, chart, logo, or CTA;
- title/subtitle/logo/key visual/chart/data labels collide, including during transitions;
- a frame has multiple visual masters: oversized text, subject, chart, and CTA all compete at once;
- text is made to fit by shrinking below threshold instead of rewriting, splitting, or changing scene structure;
- Chinese mojibake, replacement characters, broken punctuation, or unnatural line breaks are visible;
- the visual implies a scientific/product/source claim not supported by the script or evidence.

Adversarial reviewer roles for this branch:

- visual hierarchy reviewer: checks whether the first-view signal is the right one;
- phone readability reviewer: checks size, contrast, line breaks, density, and safe-zone risk;
- platform overlay reviewer: checks top/bottom/right UI interference under the stated platform assumption;
- script-image consistency reviewer: checks whether the frame explains the current sentence rather than merely matching the topic;
- motion collision reviewer: samples transition midpoints when animation exists.

Acceptance rule:

```text
PASS only if:
- the three evidence lines are present for UI/video/HTML work;
- original-resolution evidence was inspected;
- feasible code-stage visual gates passed or missing gates are explicitly listed as residual risk;
- P0 count = 0;
- must-read text passes size/readability/safe-zone checks;
- the frame has one dominant message and one dominant visual;
- any remaining P1 is documented as acceptable for the specific platform/use case.
```

---

## 8. Output format

Full review:

```text
ADVERSARIAL_REVIEW_GATE_READY

1. Review Brief
- Goal:
- Target user:
- Local knowledge read:
- Evidence inspected:
- Hard rules:
- Taste/style rules:
- Unknowns:

2. Brainstorm ledger, if used
| idea | class | novelty | actionability | gain | decision |

3. Round ledger
| round | RoundGain | ARS | MGR | P0 | unresolved P1 | decision |

4. Issue ledger
| id | page/file | type | severity | issue | newness | actionability | weight | fix |

5. Final decision
- PASS / FAIL:
- Stop / continue:
- Reason:

6. Final artifact or required fixes
- If PASS: final version / next action.
- If FAIL: required changes only.
```

Lightweight review:

```text
LIGHT_REVIEW_READY
- Context checked:
- P0:
- P1:
- P2:
- Stop/continue:
- Exact next fixes:
```

---

## 9. Prompt snippets

### Brainstorm blind spots

```text
Read the local knowledge and boundaries first. Do not draft yet. List blind spots the user may have missed. Mark each idea as Must use / Consider / Park / Reject / Needs verification. Do not treat ideas as facts.
```

### Ask GLM to revise from attacks

```text
Here is the candidate and attack feedback. Fix P0 first, then high-value P1. Do not add new facts, examples, mechanisms, dependencies, or visual elements. Preserve stable good parts. Output only the revised artifact.
```

### Ask Claude/Fable5 to attack copy/UI

```text
Do not praise generally. Attack from the target user's perspective. Identify where they stop, misunderstand, feel fatigue, or notice AI/PPT tone. Give exact replacement text or visual changes. Do not change facts or required terms.
```

### Ask GPT-5.5 final gate

```text
Act as final gate, not a co-writer. Separate true P0 issues from style preference. Check facts, terminology, source fidelity, unsupported causal strength, tests/evidence, and release readiness. Return PASS/FAIL and only required changes.
```
