---
name: short-video-visual-qa-ci
description: Use for vertical short-video render/review/publish QA; require original-resolution frame checks, layout/readability/OCR/safe-zone gates, and no contact-sheet-only approval.
---

# Short Video Visual QA CI

## Purpose

Use this skill to turn short-video visual review into a product-style CI gate. It is for 1080x1920 vertical video samples, Remotion/HyperFrames/HTML animation renders, image2-assisted video frames, subtitle-heavy videos, and QuanLan automedia columns that must be judged as publishable rather than draft-quality.

Do not approve a video as "95+ publishable" from contact sheets alone. Always inspect original-resolution keyframes or sampled video frames and produce structured QA artifacts.

For self-media/Automedia work, visual quality must be designed into the rendering code before frames are generated. Do not rely on "render first, discover text overflow/collisions later." Pair this skill with `generated-image-layout-check` for pre-generation layout budgeting.

## Local Self-Media Knowledge Base

For QuanLan self-media visuals, subtitles, covers, title cards, HyperFrames, narrative frames, and publish QA, consult local knowledge when available:

```text
Root: D:\QuanLanKnowledgeBase
Visual guidelines: D:\QuanLanKnowledgeBase\source-repos\self-media-visual-guidelines
UI/design guidelines: D:\QuanLanKnowledgeBase\source-repos\ui-design-guidelines
Content/growth guidelines: D:\QuanLanKnowledgeBase\source-repos\self-media-content-guidelines
Design notes: D:\QuanLanKnowledgeBase\learning-notes\design
Self-media notes: D:\QuanLanKnowledgeBase\learning-notes\self-media
Self-media manifest: D:\QuanLanKnowledgeBase\manifests\self-media
```

Use these as reference material, not as permission to copy another brand. Automated video tools such as `MoneyPrinterTurbo`, `ShortGPT`, or `youtube-shorts-pipeline` are internal draft/process references only; they are not formal publish standards and must not directly publish.

For UX/aesthetic judgment, also read `D:\QuanLanKnowledgeBase\learning-notes\design\UX_AESTHETICS_CATALOG_CN.md` when available and keep the review compatible with the current column/product design system.

Before formal render, pair this visual gate with `self-media-director-shot-plan`; `DIRECTOR_SHOT_PLAN_READY` must exist for publishable self-media work unless C0 explicitly marks the video as a tiny visual-only experiment. When the video has narration, TTS, BGM, or subtitles, pair this visual gate with `self-media-voiceover-audio-qa`. Visual publish readiness is incomplete until voice clarity, BGM ducking, loudness, subtitle sync, and AI voice compliance have been checked or explicitly marked out of scope.

## Trigger

Use this skill before:

- saying a vertical short-video sample is 95+ publishable;
- accepting A page, B segment, C page, title card, subtitle layout, brand frame, or medical/scientific illustration frames;
- shipping image2 + HyperFrames or Remotion video assets;
- rendering or approving shots that do not have director intent / shot list from `self-media-director-shot-plan`;
- reviewing whether elements are too small, crowded, colliding, unreadable, low contrast, off-safe-zone, or mismatched to the script;
- diagnosing why subjective visual review missed small elements or interference.

Skip only for pure text-only script work with no rendered video/frame surface.

## Required Artifacts

Every video candidate must have these artifacts before final acceptance:

1. `SHOT_INTENT.json` or equivalent shot contract.
2. `VISUAL_QA_SPEC.md` or equivalent threshold config.
3. `SHORT_VIDEO_DESIGN_SPEC.json`, `DESIGN_SPEC.json`, or equivalent code-level layout budget for canvas, safe zones, subtitle zone, A/C page information structure, text boxes, font scale, density, and motion boundaries.
4. Original-resolution extracted frames, not only contact sheets.
5. Machine-readable QA result JSON.
6. Failed-frame image paths for every hard failure.
7. Concise Chinese human summary for the self-media/editorial team.

Templates:

- `references/SHOT_INTENT_TEMPLATE.json`
- `references/VISUAL_QA_SPEC_TEMPLATE.md`

## Pre-render code-level design gate

Before writing or running render code, define the layout numerically. This is mandatory for self-media department visuals, educational diagrams, PAC/EEG result figures, cover frames, title cards, subtitle-heavy videos, and image2-assisted frames.

For short video, prefer the name `SHORT_VIDEO_DESIGN_SPEC`. Required fields:

```json
{
  "canvas": {"width": 1080, "height": 1920},
  "safe_area": {"top": 120, "right": 72, "bottom": 160, "left": 72},
  "subtitle_zone": {
    "position": "lower_safe_area",
    "max_lines": 2,
    "high_contrast": true,
    "natural_zh_breaks": true
  },
  "ac_pages": {
    "a_page_required": ["brand", "book_or_topic", "one_strong_hook"],
    "c_page_required": ["brand_or_slogan", "next_episode_or_clear_closing"]
  },
  "grid": {"columns": 12, "rows": 24, "gutter": 16},
  "typography": {
    "title_min_px": 64,
    "body_min_px": 42,
    "caption_min_px": 34,
    "max_chars_per_line_zh": 14,
    "max_lines_per_block": 2
  },
  "density": {
    "max_text_blocks_per_frame": 3,
    "max_labels_per_panel": 5,
    "min_whitespace_ratio": 0.28
  },
  "reserved_zones": ["title", "subtitle", "logo", "cta", "chart_axis", "legend"],
  "forbidden_overlap": ["face", "key_visual", "waveform_peak", "heatmap_peak", "data_region"],
  "motion_bounds": {"no_collision_percent": 5}
}
```

Render components must consume this spec or equivalent constants. Hard-code-free "looks good" positioning is not enough.

### Industry-grade constraints

- Use platform-safe 9:16 composition with predictable safe areas.
- Treat captions, titles, logos, axes, legends, and data regions as boxes before rendering.
- Limit each frame to one dominant message and one dominant visual.
- Keep long explanations in narration or surrounding text, not inside the frame.
- If text exceeds bounds, shorten or split the scene rather than shrinking below minimum size.
- Default subtitles to the lower safe area, high contrast, at most 2 lines, and natural Chinese phrase breaks.
- A page must carry brand, book/topic, and one strong hook; C page must carry brand/slogan plus next episode or explicit closing.
- Reserve chart/diagram axis and legend zones before plotting.
- For PAC/EEG educational figures, protect heatmap peaks, waveform peaks, colorbars, and phase-bin labels from annotation overlap.
- Judge beyond basic usability: visual hierarchy, color, typography, imagery, whitespace, alignment, brand character, readability, and accessibility must all be checked before calling a frame professional.
- Label visual maturity as `usable`, `good usability`, or `aesthetic and professional`.

### Render-time assertions

Render code should fail early or emit blocking QA issues when:

- text exceeds allowed lines or characters
- computed font size falls below spec
- bounding boxes overlap beyond threshold
- any element leaves safe area
- text or annotation covers a protected data/visual region
- visual density exceeds the spec

This catches layout problems at generation time, before human visual review.
- `references/QA_RESULT_SCHEMA.json`
- `references/IMPLEMENTATION_RECIPE.md`
- `references/CHINESE_USAGE_NOTE.md`

## Non-Negotiable Rules

- Contact sheets are navigation aids only. They are never sufficient for final visual acceptance.
- Subtitle technical validation is not visual readability. Passing TTML/SRT/ASS checks does not mean the rendered frame is readable.
- Original frame size for the main gate should be 1080x1920 unless the project contract says otherwise.
- If there is no shot contract, the gate fails at L0.
- If must-read text cannot be measured or OCR-checked, the gate is incomplete and cannot publish.
- If source evidence and image2 intent are not bound, the gate fails semantic consistency.
- If DeepSeek or another reviewer says "pass" but gives a score below the publish threshold, the score wins.
- Image2 output is explanatory visualization, not factual source evidence.
- C0/GPT-5.5 or Codex owns final visual gate and publish decision.

P0 failures block acceptance:

- text too small or unreadable at original resolution
- subtitle/title/key visual/logo/chart collisions or safe-zone interference
- Chinese mojibake, `????`, replacement characters, or UTF-8/GBK corruption visible in output
- unsupported scientific/source claims
- subtitle unreadable despite valid subtitle file format
- A/C page missing required information structure for the current format

## Default Thresholds

For 1080x1920 vertical video:

- Body subtitle minimum text height: 42 px; preferred 46-56 px.
- Main title minimum text height: 72 px.
- Key evidence label minimum text height: 34 px.
- Subtitle safe zone: bottom 18%-26%, no overlap with protected primary visual unless explicitly allowed.
- Minimum outer margin: 64 px.
- Minimum spacing between independent focal elements: 24 px.
- Text/background contrast: WCAG 4.5:1; large decorative title may use 3:1 only if still legible.
- Non-subtitle overlap with primary visual: <= 5%.
- Subtitle overlap with protected visual: 0% unless explicitly allowed.
- Single-frame focal element count: <= 5 unless the shot contract explicitly allows more.

Project-specific specs may be stricter, but should not be weaker for publishable samples without a written reason.

## Workflow

### L0 Shot Contract Completeness

Require each scene/frame to define:

- `primary_message`
- `primary_visual`
- `must_be_readable`
- `protected_regions`
- `forbidden_overlaps`
- `minimum_text_size`
- `expected_evidence_relation`
- `brand_requirements`

Fail if any required field is missing for a publishable frame.

### L1 Hard Metric Checks

Use OpenCV or equivalent to measure:

- frame dimensions;
- text/element bounding boxes;
- text height;
- margins;
- spacing;
- overlap;
- contrast;
- focal element count;
- protected-region intrusion.

Use `scripts/short_video_visual_qa_ci.py` as a starter geometry gate when explicit bounding boxes are available. Extend it with project OCR and segmentation modules for production.

### L2 OCR Readability

Use PaddleOCR, EasyOCR, Tesseract, or another OCR route to check:

- recognition confidence for must-read text;
- text reading order;
- missing or garbled subtitles;
- title/evidence label readability;
- whether the visible text matches the shot contract and script.

Low OCR confidence on must-read text is a blocking issue unless C0 documents why OCR is unsuitable and performs an equivalent original-frame manual check.

### L3 Semantic Image-Script Consistency

For every generated image or illustration, bind:

- claim;
- source evidence;
- forbidden claims;
- intended visual summary;
- current script sentence or paragraph.

Reject pretty but generic images. The frame must explain the current sentence/paragraph, not merely match the topic.

Use CLIP/SigLIP/multimodal review only as semantic assistance. It is not a sole publish gate.

### L4 Motion and Transition Collision

Sample transition midpoints and subtitle-heavy frames. Check whether animated elements collide only during motion, even if static keyframes look fine.

Required samples:

- A page;
- each B segment;
- C page;
- high-motion transition midpoints;
- subtitle-heavy frames;
- final brand frames.

### L5 Golden-Sample Regression

Compare new candidates against previous accepted samples:

- typography scale;
- subtitle location;
- brand placement;
- visual density;
- title hierarchy;
- image/script alignment;
- known rejected patterns.

Do not lower the bar just because the current frame is better than the previous broken version.

### L6 Expert/Editor Review

Human or C0 expert review focuses only on failed/high-risk frames after L0-L5. Do not spend expert attention on frames already rejected by hard metrics unless deciding how to fix them.

### L7 Final Publish Gate

Only C0/GPT-5.5/Codex can mark publish-ready. The final decision must cite:

- QA result JSON path;
- failed-frame directory, or "none";
- original frame sample directory;
- evidence/image2 contract path;
- remaining risks.

## Frame Extraction

Use original-resolution extraction, not small contact sheets.

Examples:

```powershell
ffmpeg -y -i input.mp4 -vf "select='eq(n,0)+eq(n,120)+eq(n,240)',scale=1080:1920" -vsync 0 frames/frame_%04d.png
```

```powershell
ffmpeg -y -i input.mp4 -vf "fps=2,scale=1080:1920" sampled_frames/frame_%04d.png
```

For Remotion or HyperFrames, render exact scene frames with Playwright/Chromium screenshots or the existing project render script, preserving 1080x1920 output.

## Fail Output

Required JSON shape:

```json
{
  "pass": false,
  "issues": [
    {
      "type": "text_too_small",
      "frame": "00:12.4",
      "element": "subtitle",
      "actual_px": 31,
      "required_px": 42
    },
    {
      "type": "collision",
      "frame": "00:18.2",
      "elements": ["subtitle", "brain_diagram"],
      "overlap_percent": 12.6,
      "allowed_percent": 5
    }
  ],
  "failed_frame_paths": [],
  "summary_zh": "..."
}
```

Hard failures block publish. Warnings may pass only when C0 explains why they do not affect the target platform.

## Low-Cost Model Routing

- GPT-5.4-mini: draft shot-contract tables, asset inventory, OCR issue summaries, evidence matrices, risk lists, and QA checklist drafts.
- GLM-5.2: draft bounded rewrite candidates, metric/checklist tables, JSON issue normalization, simple script/report packets.
- DeepSeek: Chinese logic, wording, and editorial judgment after source insight extraction has already passed.
- GPT-5.5/Codex: C0 architecture, final visual gate, source/claim boundary, code adoption, publish decision.

Do not use any legacy unsupported worker alias as a worker route for this workflow. Use GPT-5.4-mini only for no-code support, or GPT-5.5/Codex for final judgment.

## Minimal Run Pattern

0. Create or update `DESIGN_SPEC.json` and make render code consume its safe-area, typography, density, and overlap constants.
1. Create or update `SHOT_INTENT.json`.
2. Create or update `VISUAL_QA_SPEC.md`.
3. Render candidate frames/video only after the pre-render design gate passes.
4. Run or reference `self-media-voiceover-audio-qa` when audio/voice exists.
5. Extract original-resolution frames.
6. Run hard metric and OCR checks.
7. Run semantic image-script consistency review.
8. Save JSON and failed-frame artifacts.
9. Let C0 decide publish readiness.

Starter command:

```powershell
python C:\Users\XGN\.agents\skills\short-video-visual-qa-ci\scripts\short_video_visual_qa_ci.py --frames-dir frames --shot-intent SHOT_INTENT.json --output-dir qa_out
```

Read `references/IMPLEMENTATION_RECIPE.md` when adding OCR, OpenCV, segmentation, CLIP/SigLIP, Remotion, Playwright, or ffmpeg integrations.
