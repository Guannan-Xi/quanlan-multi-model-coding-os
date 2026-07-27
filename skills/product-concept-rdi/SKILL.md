---
name: product-concept-rdi
description: >
  Turn product concepts/PPTs/papers/competitor clues into Feishu-ready RDI inputs; trigger for 产品概念到研发输入包, 概念设计, 需求管理, 关键约束参数, image2.
---

# Product Concept To RDI

Use this skill to guide XGN from a loose product concept to a Feishu-ready RDI package. The goal is not to replace designers or engineers; it is to produce clear inputs they can act on.

## Non-Negotiables

- Treat Feishu Docs as the requirements master: RDI master doc, requirement traceability matrix, customer questions, review logs, and version records live there.
- Treat the local knowledge base as methods/templates/cases storage, not the live requirements master. Canonical path: `C:\Users\XGN\Documents\Codex\2026-07-06\https-mp-weixin-qq-com-s\outputs`.
- For knowledge lookup that affects product/technical judgment, ask both Gemini and Grok through the QuanLan model helper and compare their answers. Do not invent a "dual model review" if either call failed.
- For key drawings, concept visuals, product structure illustrations, visual evidence cards, or explainable mechanism diagrams, use image2 / `gpt-image-2` first. If image2 is unavailable, say so and use a labeled fallback only for non-final drafts.
- Preserve evidence boundaries: classify facts as `customer given`, `source/literature`, `company capability`, `derived`, `assumption`, or `to confirm`.
- Do not convert customer reference parameters into final product specifications unless the source and validation condition are explicit.
- Keep first versions bounded. Separate `must do`, `defer`, and `explicitly not do`.

## Standard Workflow

Guide the user one step at a time. If the user asks to continue, move to the next unfinished step and produce a concrete artifact.

1. **Inherit context**
   - Read the current local KB pages when relevant:
     - `outputs/topics/product_concept_to_rdi_workflow.md`
     - `outputs/product_concept_rdi_package_template.md`
     - `outputs/topics/rdi_toolchain_feishu_docs.md`
     - `outputs/topics/rdi_tool_selection_matrix.md`
   - Reuse known case context before rebuilding. For the cardiac contractility example, inherit thread `019f3c04-a5d5-7a73-ba80-3c7b72c0e717` and local case files when available.

2. **Frame the concept**
   - Output a one-sentence product definition.
   - Identify target user, scenario, scientific/business question, first-version goal, and explicit exclusions.
   - Ask at most one concise question only if a missing decision blocks progress.

3. **Build evidence**
   - Extract inputs from PPT, papers, manuals, competitor pages, meeting notes, and existing company capabilities.
   - For external or uncertain knowledge, run both through the skill wrapper:
     ```powershell
     python C:\Users\XGN\.agents\skills\product-concept-rdi\scripts\model_query.py --profile gemini --prompt-file <prompt.md> --output-file <gemini.md>
     python C:\Users\XGN\.agents\skills\product-concept-rdi\scripts\model_query.py --profile grok --prompt-file <prompt.md> --output-file <grok.md>
     ```
   - Use the same prompt for both. Summarize agreement, disagreement, useful blind spots, and unsupported claims.
   - Never print API keys or secret values.

4. **Define system boundary**
   - Split software, algorithm, hardware, structure/industrial design/consumables, data/reporting, verification, and safety.
   - Write explicit exclusions before expanding features.
   - Create a system boundary diagram. Use Mermaid or diagrams.net for structural logic; use image2 when a key conceptual drawing is needed.

5. **Create requirement traceability**
   - Use IDs: `REQ-SW`, `REQ-ALG`, `REQ-HW`, `REQ-MECH`, `REQ-DATA`, `REQ-VER`, `REQ-SAF`.
   - Each row must include requirement, source, module, priority, acceptance method, risk, status, and pending confirmation.
   - Make output copy-paste ready for Feishu Docs.

6. **Create key parameter table**
   - Include value/range, unit, source type, derivation condition, affected module, confirmation status, and risk.
   - Keep unit conversions explicit. Mark derived values as derived.

7. **Generate concept visuals and model constraints**
   - For key drawings, first create a visual evidence card: purpose, source facts, forbidden claims, required labels, and output size.
   - Generate through `scripts/image2_generate.py` or another verified image2 route:
     ```powershell
     python C:\Users\XGN\.agents\skills\product-concept-rdi\scripts\image2_generate.py --prompt-file <prompt.txt> --output-file <image.png>
     ```
   - Use `--dry-run` to verify route without generating an image.
   - Treat image2 as visualization, not evidence. The drawing cannot invent mechanisms, dimensions, clinical claims, or final CAD.

8. **Package for roles**
   - Product/PM: scope, options, risks, customer questions.
   - Software: workflow, UI states, data model, API/report/export, logs, exceptions.
   - Algorithm: input/output, sampling, preprocessing, metrics, calibration, error bounds, validation data.
   - Hardware: stimulation/acquisition/sensing/sync/power/protection/communication.
   - Structure/ID/consumables: volume, interfaces, materials, cleaning/sterilization, assembly, fixed/explorable/forbidden directions.
   - R&D owner: milestones, blockers, acceptance gates, first-version exclusions.

9. **Review gate**
   - Run an adversarial review before treating the package as ready.
   - First verify old P0/P1 issues and recurring defects; do not rediscover the same issue as new.
   - Check project-level rules/assets before generic taste.
   - Final status is `draft`, `review-ready`, or `blocked`; do not claim final acceptance without evidence.

## Output Shape

Default output should be concise but usable:

```text
Step N / Current Gate
- Current artifact:
- What is confirmed:
- What is derived or assumed:
- What remains to confirm:
- Next step:
```

For a Feishu-ready package, load `references/rdi-output-guide.md`.

## Tool Routes

- Gemini/Grok text review: `scripts/model_query.py`
- QuanLan model helper fallback: `D:\QuanLanKnowledgeBase\tools\model-env\quanlan_model_call.py`
- Model environment resolver: `D:\QuanLanKnowledgeBase\tools\model-env\quanlan_model_env_resolver.py`
- Image2 helper: `scripts/image2_generate.py`
- Local KB root: `C:\Users\XGN\Documents\Codex\2026-07-06\https-mp-weixin-qq-com-s\outputs`

## Failure Handling

- If Gemini or Grok route is unavailable, record which profile failed and continue with a clearly labeled single-model or manual fallback only when the task can safely proceed.
- If image2 route is configured but real generation is untested, say "route verified, real image generation not run" instead of calling it available.
- If Feishu write is not explicitly requested, produce Feishu-ready Markdown locally; do not sync to Feishu.
