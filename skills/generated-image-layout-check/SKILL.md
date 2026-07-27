---
name: generated-image-layout-check
description: Use for images/diagrams/charts/figures/video frames/cards with text, labels, axes, logos, or overlays; require pre-generation layout budgeting.
---

# Generated Image Layout Check

Use this skill for any image/figure/frame that contains text, labels, axes, legends, badges, logos, annotations, or dense visual elements.

## UX aesthetics guard

For posters, cards, diagrams, charts, report figures, video frames, UI labels, and other visual artifacts that will be judged by users, do not stop at "no overlap." First read the visual goal, target audience, visible evidence, and local/project design constraints. When relevant, consult `D:\QuanLanKnowledgeBase\learning-notes\design\UX_AESTHETICS_CATALOG_CN.md`.

Before judging aesthetics, check:

- visual hierarchy
- color
- typography
- imagery / cropping / image quality
- whitespace
- alignment
- brand character
- readability
- accessibility

Classify the result as:

```text
usable: technically readable and non-overlapping, but weak polish/trust
good usability: clear and readable, but still uneven aesthetically
aesthetic and professional: hierarchy, color, typography, imagery, whitespace, alignment, brand tone, readability, and accessibility work together
```

If evidence is missing, generate or request the screenshot, image, chart, or original frame before judging. Do not turn personal taste into a hard rule; keep changes compatible with the project and existing visual system.

## Core rule

Do not rely on "draw first, inspect later" for text/layout problems. Before generating or rendering, budget the layout numerically.

The image should be designed so text fits by construction.

## Pre-generation layout budget

Before drawing, decide:

```text
Canvas size:
Panel count:
Safe margins:
Reserved title/axis/legend zones:
Max labels per panel:
Max characters per label:
Minimum font size:
Line count per text block:
Legend placement:
Forbidden overlap zones:
Target audience and viewing context:
Desired and prohibited impression:
Typography roles and maximum role count:
Chinese/English pairing and line-break policy:
Expected visual-mass distribution:
Maximum non-functional empty region:
Comparable reference set and transferable patterns:
```

If the text does not fit this budget, move explanation into surrounding prose instead of squeezing it into the image.

The budget must also explain the intended vertical rhythm and visual-mass balance. A technically empty region is not automatically good whitespace: if it does not frame, separate, pace, or reserve a functional area, treat it as unfinished composition and revise it.

## Text density limits

- Use only essential labels inside the figure: axis names, units, high/low markers, arrows, short warnings, and simple legends.
- Keep long teaching/explanatory text outside the image body.
- Prefer numbered callouts with short captions over paragraph text inside the image.
- For multi-panel educational figures, each panel should carry one idea only.
- If there are more than 3-5 labels in one panel, split panels or simplify.
- Avoid tiny footnotes, dense legends, and long Chinese sentences inside the image.

## Chart and diagram rules

For charts, PAC heatmaps, EEG figures, statistical plots, and diagrams:

- reserve axis/tick/legend space before plotting
- keep tick labels sparse and readable
- do not put explanatory paragraphs over data
- use colorbar labels that are short and unit-aware
- ensure labels do not cover peaks, heatmap cells, waveforms, or key evidence
- for beginner teaching figures, prefer clear high/low examples over many annotations

## Generation prompt requirements

When asking an image model or renderer to create the visual, include layout constraints:

```text
clean educational figure
minimal in-image text
large readable labels
no paragraph text inside panels
ample margins
no overlapping labels
separate explanation outside the image
```

If exact wording is required, provide short labels only. Do not ask the image model to render long Chinese explanations.

## Verification

After rendering, still check:

- text is readable at intended display size
- no clipping, overflow, collisions, or label/data overlap
- title, axes, legend, and callouts have enough whitespace
- text does not cover important content
- visual meaning remains clear without dense annotations
- typography roles form a coherent system rather than page-by-page font improvisation
- Chinese and English roles align in weight, baseline, line height, and reading priority
- title wrapping is semantic and does not create orphan or short-tail lines
- visual mass and information density match the intended audience, medium, and comparable references
- large empty regions have an explicit compositional function

For coding tasks, run the narrowest render/check command that regenerates the touched images. Report:

- pre-generation layout budget used
- which variants/frames were regenerated
- which layout risks were checked
- any remaining visual judgment risk

## Failure handling

If text is cramped after render, do not merely shrink the font. Prefer:

1. remove nonessential text
2. move explanation outside the image
3. split into more panels/pages
4. enlarge canvas or margins
5. simplify legend/ticks/labels
