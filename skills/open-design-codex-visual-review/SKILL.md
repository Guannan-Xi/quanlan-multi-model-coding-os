---
name: open-design-codex-visual-review
description: "Global default for UI work: visual critique, screenshots/URLs, frontend visual QA, layout/style changes, prototypes, dashboards/pages, wireframes, and DESIGN.md."
metadata:
  short-description: Open Design visual critique and prototype workflow for Codex
---

# Open Design + Codex Visual Review

## Global UI routing rule

For XGN, this skill is the default companion for **any UI-related operation**. Trigger it automatically for:

- visual design review / UI critique / screenshot review;
- frontend layout, spacing, typography, color, component polish, responsive design;
- dashboard, landing page, admin/customer page, workflow page, or form redesign;
- wireframe, high-fidelity prototype, HTML artifact, PPT/PDF visual output;
- DESIGN.md creation or update;
- before-and-after UI comparison;
- frontend implementation planning where visual quality matters.

Codex remains the final judge: Open Design provides design-system structure, critique, artifacts, and visual-review framing; Codex checks product correctness, implementation risk, and whether the proposed changes fit the codebase.

For pure backend/API/data tasks with no UI surface, do not invoke Open Design.


Use this skill when XGN wants Codex to call Open Design for visual design critique, UI/UX review, prototype generation, or design-system handoff.

## UX aesthetics workflow

This skill must not jump straight to a verdict. For UX / visual critique, follow this order:

1. Read the product goal, target user, and visible evidence first.
2. Read local design knowledge and local/project design-system constraints, especially `D:\QuanLanKnowledgeBase\learning-notes\design\UX_AESTHETICS_CATALOG_CN.md`, `DESIGN.md`, brand docs, screenshots, and existing component patterns when available.
3. Inspect visual hierarchy, color, typography, imagery, whitespace, alignment, brand character, readability, and accessibility before proposing changes.
4. Separate "usable" from "good usability" from "aesthetic and professional"; do not call a UI excellent just because it works.
5. If evidence is missing, ask for or produce screenshots, URLs, or exported frames before judging aesthetics.
6. Return prioritized fixes, not vague praise or taste-only commentary.
7. Keep improvements compatible with the current product goal and design system; do not turn personal preference into a hard rule.

Before substantial visual critique, extraction, generation, or final acceptance, read and apply:

`D:\QuanLanKnowledgeBase\learning-notes\design\OPEN_DESIGN_AESTHETIC_LEARNING_STANDARD_CN.md`

This standard owns the aesthetic-learning loop: source hierarchy, scenario routing, public-standard normalization, reference-case extraction, source-to-finding mapping, and evidence-based feedback. Do not inject the full design library indiscriminately; select only rules and cases that match the artifact type, user task, information density, and risk level.

### Required context route

Before judging style or generating a direction, produce a compact `VISUAL_CONTEXT_ROUTE` containing artifact type, target user, primary task, target tone, density, risk, project rules read, selected public standards, selected reference-case types, and excluded styles. If context is inferred rather than supplied, label it as inferred.

Immediately after routing, establish a `VISUAL_TARGET_CONTRACT` for the specific material, column/series, product, target audience, viewing context, communication goal, desired/prohibited impression, typography character, density target, and image-text relationship. Select 2-5 references that match at least two of: artifact type, audience/task, medium, and information density. Record why each reference is transferable and what must not be copied. A famous or attractive reference is not relevant by default.

If no valid comparison set exists, standards-based critique may continue, but final claims about achieving the intended aesthetic must be marked incomplete or low-confidence.

### Claim provenance

Every material finding must be classified as one of:

- `standard-backed`: supported by project rules, accessibility/platform rules, or an authoritative design system;
- `case-derived`: extracted from relevant original-resolution reference cases and bounded to comparable contexts;
- `model-judgment`: an explicitly subjective design hypothesis that requires visual validation.

Do not use `model-judgment` alone to justify a P0 finding, a compliance claim, or final visual acceptance.

### Reference-case extraction

When learning from an existing work, store an `AESTHETIC_CASE_CARD` rather than copying its surface style. Preserve source, rights/usage boundary, original dimensions, inferred context, hierarchy, typography, color roles, spacing/rhythm, grid, imagery, density, implementation translation, applicability, counterexample, and confidence. A single example is a hypothesis, not a universal rule.

### Feedback loop

Do not treat the model's own preference as learning evidence. Promote a pattern only after same-version before/after evidence shows improvement without harming usability, accessibility, truthfulness, or brand fit. Record the result as `promote`, `retain_as_case`, `revise`, or `reject`.

### Mandatory `目前丑在哪？` checkpoint

After each visual-review model completes its baseline checks, it must return
`current_ugliness_one_sentence`: exactly one concrete, artifact-specific sentence
answering `目前丑在哪？` and naming the strongest remaining aesthetic or professional
weakness. This is required even when automated gates pass and P0/P1 are empty.
Generic praise, `没有明显问题`, `整体不错`, `可以发布`, or omission makes that model's
review incomplete. Preserve every model's sentence during arbitration and convert
evidence-backed observations into the issue ledger. The sentence is `model-judgment`
unless supported by a standard or comparable case and cannot by itself justify P0.

### Typography and layout quality gate

For public visuals, run `TYPOGRAPHY_LAYOUT_QUALITY_GATE` from the governing standard. Treat these as P1 unless evidence shows they are intentional and appropriate to the target contract: incoherent type roles, generic-template typography, weak Chinese/English pairing, semantic line-break failures, unstable vertical rhythm, disproportionate visual mass, non-functional empty space, mechanical equal-height list rows, mismatched density, and decorative noise. Readable and non-overlapping is only `usable`; it is not evidence of aesthetic or professional quality.

Final visual acceptance for UI/HTML/video work must include these three lines:

```text
Local UI/design knowledge read:
Original visual evidence inspected:
Automated gates passed:
```

It must also state:

```text
Source-to-finding mapping complete:
Same frozen artifact verified:
```

If any line is missing, label the result `visual acceptance incomplete`. Do not let a source-only review, a contact sheet, or a generic "looks good" judgment stand in for original-resolution evidence.

Use this maturity scale:

```text
usable: the flow can be completed, but visual hierarchy/polish/trust may be weak
good usability: the flow is clear, readable, and lower-friction, but aesthetic or brand finish may still be uneven
aesthetic and professional: hierarchy, color, typography, imagery, whitespace, alignment, brand tone, readability, and accessibility work together at production quality
```

## Runtime assumptions

Open Design ADE daemon should run at:

```text
http://127.0.0.1:7456
```

### Open Design reviewer route

For Open Design visual critique, use the configured Opus 4.8 reviewer route. Start the daemon through:

```text
C:\Users\XGN\AppData\Roaming\npm\start-open-design-opus48.ps1
```

The launcher reads `REVIEW_MODEL_OPUS48_BASE_URL`,
`REVIEW_MODEL_OPUS48_API_KEY`, and `REVIEW_MODEL_OPUS48_MODEL` from the
User environment at process start. It must require model identity
`claude-opus-4-8`, inject credentials only into the daemon process, and use
the isolated Open Design Claude configuration directory. Do not write keys to
Open Design projects, `~/.claude` settings, skills, source files, or logs.
Do not silently fall back to a different Claude model or provider. Verify the
route with Open Design's connection-test endpoint before claiming that an
Open Design review used Opus 4.8.

Codex MCP config should include:

```toml
[mcp_servers.open_design]
command = 'C:\Users\XGN\AppData\Roaming\npm\open-design-mcp.cmd'
args = []
startup_timeout_sec = 120

[mcp_servers.open_design.env]
OD_DAEMON_URL = 'http://127.0.0.1:7456'
```

If the current Codex session does not expose the Open Design MCP tools yet, tell the user a new/reloaded Codex session may be required. In the meantime, use the local daemon HTTP API and filesystem artifacts as a fallback.

## Preferred workflow

1. Gather source material:
   - screenshot path, local URL, public URL, or existing frontend files;
   - target user role and product goal;
   - constraints from existing design system or brand.
2. Create or update an Open Design project:
   - project id should be stable and slug-like;
   - project name should be human-readable;
   - custom instructions should include product context, brand constraints, and acceptance criteria.
3. Complete `VISUAL_CONTEXT_ROUTE` and select only relevant standards and reference-case types.
4. Complete `VISUAL_TARGET_CONTRACT` and justify the comparable reference set against the material/column/product goal and target audience.
5. Save source brief, original-resolution screenshots/artifacts, and selected rules/case cards into the Open Design project.
6. Run critique or generate a design artifact when available, requiring claim provenance and `TYPOGRAPHY_LAYOUT_QUALITY_GATE` for material findings.
7. Codex reviews the output with product/engineering judgment.
8. Freeze the artifact identity and run original-resolution plus automated checks.
9. Record whether applied patterns should be promoted, retained as cases, revised, or rejected.
10. Produce one of:
   - visual critique report;
   - tweak checklist;
   - DESIGN.md update;
   - HTML prototype artifact;
   - implementation task packet for Claude Code/GLM.

## Five-dimensional critique template

When reviewing UI visually, always score 1-5 and explain:

| Dimension | Question |
|---|---|
| Visual hierarchy | Does the eye know where to go first? |
| Consistency | Are spacing, typography, components, and states coherent? |
| Usability | Can the target user complete the flow with low cognitive load? |
| Brand fit | Does the interface match QuanLan / QLanalyser tone and trust level? |
| Modern polish | Does it feel contemporary, calm, and production-grade? |
| Accessibility/readability | Is contrast, target size, text density, and responsive readability acceptable? |

Then list:

- top 5 issues;
- exact tweaks;
- maturity level: usable / good usability / aesthetic and professional;
- risky assumptions;
- implementation impact: CSS-only / component change / data-flow change;
- acceptance checks.

## Code-stage visual gates

For generated HTML, CSS, canvas, slides, screenshots, posters, or video frames, ask the implementation to run or add the narrowest feasible automated checks before visual sign-off:

- text minimum size, line count, and Chinese line length;
- bounding-box overlap among title, subtitle, caption, dynamic subtitle, CTA, logo, labels, and main visual;
- platform safe-zone intrusion;
- main visual width/area ratio and title height ratio;
- background interference: required scrim/dimming behind text on image-heavy backgrounds;
- forbidden CTA or repeated template phrases;
- HTML/frame/video hash consistency to prevent old-version renders.

Automated gates do not replace design judgment, but missing feasible gates are a process risk and must be named before claiming acceptance.

## Public Visual Artifact Acceptance

For HTML pages, video frames, covers, slides, and other public visual artifacts, acceptance has four independent layers. All four must pass on the same frozen artifact:

1. Semantic completeness: every required field and role is present, correctly bound, and visible. A visually attractive page with missing identity or attribution fields fails.
2. Visual quality: hierarchy, typography, alignment, spacing, imagery, safe zones, contrast, and density pass at original resolution.
3. Version identity: disk source, browser DOM, captured evidence, and any rendered output identify the same build and content hash.
4. User-visible consistency: a fresh browser instance shows the same artifact as the accepted evidence. A conflicting current user screenshot is failure evidence until the mismatch is explained and a fresh capture resolves it.

Do not accept an already-open tab as proof of the current artifact. Reload from disk in a fresh browser context, wait for fonts and images, and record the build identity. When feasible, require three-way agreement among the disk HTML hash, browser-reported build/hash, and evidence manifest hash.

## Series Template Freeze

For a recurring public short-video column, treat the approved current artifact as a visual baseline, not as a new editable template. The production path must remain registered templates plus content injection. Promote a baseline into the registered template family only with explicit user approval and one atomic change to every registered aspect variant, renderer, machine contract, regression checks, and same-build original-resolution evidence.

Semantic completeness is a hard gate: a cover or opening page missing a required identity field, attribution field, chapter field, or primary visual fails even when it is otherwise aesthetically strong. For public series pages, define required fields by page role and verify their computed visibility, clipping, and binding in the evidence manifest. Do not let one page-specific CSS override, a copied historical HTML file, or a search-and-replace workflow create a parallel visual system.

### Recurring short-video cover and opening contract

For an editorial, educational, or book-based recurring short-video series, establish the cover/opening identity contract before style review. The default required visible fields are: brand or column, book/work title, edition where relevant, accurate author/editor attribution and role, chapter/episode identifier, chapter title, and the episode topic. Project contracts may add fields but may not silently omit these fields. Missing, hidden, clipped, or unreadable identity fields are a semantic-completeness failure.

- In profile-grid thumbnails, discovery anchors rank above a hook: chapter/episode title, work title, attribution, brand, then hook. The hook may be secondary but must not displace the discovery anchors.
- A logo lives in an edge brand-safe area and must not cross the central information axis or overlap the work title. A cover must use its available lower area deliberately; accidental dead space is a P1 composition defect.
- Cover, opening, and platform variants share one semantic field object and registered template family. They may differ only by role-appropriate hierarchy and aspect-ratio layout, never by omitted fields or a copied page-specific structure.
- `9:16`, `3:4`, and `4:3` are independent compositions. Review both original resolution and a realistic thumbnail; a cover that passes only at original size has not passed a discovery-use test.
- Reserve and inspect the virtual subtitle zone on every spoken page. Subtitle zone, platform overlays, logo, CTA, title, and main visual cannot occupy the same planned space.

Promote a recurring-series visual baseline only when the template family, renderer, machine contract, and original-resolution evidence were updated together. A previously accepted chapter can be evidence for a baseline, but must not itself become a new copy-and-edit template.

## Short-video Typography And Aspect Ratios

- Use at most two Chinese font families: one serif family only for editorial/cover identity, and one sans-serif family for functional metadata, scientific content, labels, diagrams, subtitles, and CTA.
- Define typography by semantic role, not by page-specific improvisation. The same role keeps the same family and weight across all pages and platforms.
- Use only font weights that the loaded font files actually provide. Prefer 400/500/600/700; reject synthetic 650/750/800/850/900 unless a verified variable font supports the exact weight and rendering is tested.
- Letter spacing is zero. Titles use controlled semantic line breaks, never browser-dependent breaks that split a scientific term or leave a one- or two-character orphan line.
- Titles are at most two lines unless a project contract explicitly says otherwise. Labels and diagram annotations must not be heavier or more visually dominant than the page title.
- `9:16` (1080x1920), `3:4` (1080x1440), and `4:3` (1440x1080) are separate layout systems. Each requires explicit role sizes, content bounds, safe zones, spacing, and original-resolution evidence; do not scale one composition uniformly into another.
- For `3:4`, reduce vertical gaps and preserve a clear top-to-bottom identity stack without crowding the hero visual. For `4:3`, use a deliberate horizontal content column and verify every identity role, not only the headline. For `9:16`, protect platform overlays and avoid nonfunctional lower-screen emptiness.
- Automated acceptance should inspect loaded/computed font family and weight, role consistency, line count, orphan lines, bounding boxes, overflow, and ratio-specific tokens.

## QLanalyser-specific design rules

For EEG analysis platform UI:

- Never make unsupported analysis look available.
- PAC/Connectivity/ML should have clear prerequisites, QC warnings, and version boundary.
- Prefer "research analysis platform" language, not clinical diagnosis.
- Show provenance: input data, preprocessing, analysis parameters, QC, Methods, manifest.
- Keep customer UI beginner-friendly; hide engineering/deployment details from customers.
- Admin UI may show task state, storage, billing, errors, and audit trail.

## Fallback direct daemon checks

If MCP tools are unavailable in current session, verify daemon:

```powershell
python - <<'PY'
import urllib.request
print(urllib.request.urlopen('http://127.0.0.1:7456/api/health').read().decode())
PY
```

If daemon is down, start it:

```powershell
Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File','C:\Users\XGN\AppData\Roaming\npm\start-open-design-opus48.ps1','-HostAddress','127.0.0.1','-Port','7456','-NoOpen' -WindowStyle Hidden
```

## Do not

- Do not treat Open Design as merely a browser UI.
- Do not overwrite frontend code from a generated design without Codex review.
- Do not claim visual acceptance without looking at the screenshot/rendered result.
- Do not create many design projects for one task; reuse stable project ids.
- Do not delete Open Design projects unless the user explicitly asks.
- Do not equate a design-system specification with aesthetic quality; specifications establish constraints and defaults, while comparable cases teach proportion, rhythm, and tone.
- Do not promote a pattern from one reference work into a global rule.
- Do not copy protected layouts, imagery, or brand assets when extracting aesthetic knowledge.
