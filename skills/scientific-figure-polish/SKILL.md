---
name: scientific-figure-polish
description: Use for scientific/research polish, figures, captions, methods/results, EEG/PAC/PSD/QC plots, biomedical/neuroscience reports, 科研润色/绘图/图注.
---

# Scientific Figure Polish

Use this skill to make scientific figures and research reports clearer, more evidence-grounded, and publication/customer ready. It is a review and writing standard, not a claim generator.

## Core Rules

- Preserve facts, uncertainty, sample size, time windows, units, preprocessing steps, QC limits, and negative results.
- Do not overclaim association as mechanism, noise as physiology, exploratory analysis as confirmation, or visual similarity as statistical evidence.
- Remove internal process language from customer reports, such as "previous attempt", "try this", "old report", "debug", or "for our convenience", unless the report is explicitly an internal memo.
- Make every figure help the reader answer: what was measured, when it was measured, which data were included, what changed, and how confident the result is.
- Keep long explanation in the caption or surrounding text, not inside the plot area.
- Use rendered evidence for visual acceptance. For generated charts or report figures, also use `generated-image-layout-check`.

## Scientific Report Polishing

For customer-facing research reports:

- Start from the customer's scientific question, not from the analyst's workflow history.
- Explain background only to the depth needed to understand the result.
- State methods as reproducible choices: channels, sampling rate, filtering, epoch/window, rejection/repair rules, PAC method, frequency grid, normalization, statistics, and multiple-comparison handling when present.
- Separate `observed result`, `interpretation`, `limitation`, and `recommended next step`.
- Use cautious wording for clinical/neural meaning: "suggests", "is consistent with", "may reflect", "requires confirmation", rather than "proves" or "indicates definitively".
- When data quality is weak, say the limiting mechanism directly and give collection improvements that would raise usable data yield.

For Chinese polish:

- Prefer short concrete sentences.
- Keep technical terms stable across sections.
- Do not add a cleaner causal story than the data support.
- Avoid PPT-style filler such as "overall upgrade", "empower", "closed loop", "full-link" unless it is the actual method.

## Figure Review Checklist

Before accepting a figure, check:

- Title or panel label states the comparison or signal, not a vague topic.
- Axes include names and units, such as `Time (s)`, `Frequency (Hz)`, `Power (dB)`, `PAC z-score`, or `Modulation index`.
- Marker, baseline, pre/post windows, and rejected or retained data are visually indicated when relevant.
- Legend and colorbar explain the encoding and do not hide data.
- Color scale is consistent across panels being compared.
- Ticks are sparse enough to read at the intended report size.
- Annotations do not cover heatmap peaks, waveform peaks, spectral peaks, or colorbars.
- Caption tells the reader how to interpret the figure and what quality caveat matters.
- Export is compressed for sharing only after preserving labels, colorbar, and fine structure.

## EEG/PAC Specific Rules

For EEG preprocessing/QC figures:

- Show both pre-QC and post-QC time-domain traces and frequency-domain/PSD views when the request asks for QC evidence.
- Mark bad channels, repaired short artifacts, rejected segments, retained channels, and final analyzable duration.
- Apply channel screening after preprocessing when the user's plan requires it, because high/low-pass filtering can reveal whether an apparently bad channel is recoverable.
- Do not silently average away large artifacts. If interpolation or short-segment repair is used, label the repaired regions and keep repair thresholds reproducible.
- For before/after windows around a marker, keep the same time axis, y-axis policy, channel order, and PSD frequency range so the comparison is visual, not cosmetic.

For PAC figures:

- Use enough frequency resolution to avoid blocky comodulograms, but do not imply precision beyond the epoch length and filter bandwidth.
- Use perceptually uniform sequential colormaps for nonnegative coupling strength.
- Use diverging colormaps centered at zero only for differences, z-scores around zero, or signed effects.
- Avoid extreme blue/red maps unless there is a clear zero-centered difference scale.
- State phase frequency, amplitude frequency, bandwidth/smoothing, surrogate or z-score method, number of surrogates if used, channel aggregation, and effective data length.
- If high-gamma PAC is requested, ensure the data were not low-passed below the amplitude band.
- Do not call a noisy PAC patch a neural effect unless it survives QC, surrogate/statistical checks, and visual sanity checks.

## Plotting Tooling Defaults

Use installed Python libraries when they fit the task:

- `scienceplots` or `tueplots` for publication-style Matplotlib defaults.
- `cmcrameri`, `cmasher`, or `scicomap` for perceptually safer scientific colormaps.
- `tensorpac` or `pactools` for PAC-specific reference implementations or checks.

Recommended Matplotlib habits:

- Set figure size from the final medium first, then design fonts and margins.
- Use vector output for line art when possible; use high-quality compressed raster output for Feishu or space-limited sharing.
- Prefer `constrained_layout=True` or explicit GridSpec margins over manual squeezing.
- Save an uncompressed or high-resolution master plus a compressed delivery copy.

## Figure Layout Budget

Before rendering any scientific figure with labels, define:

```text
Canvas size:
Panel count:
Shared axes:
Reserved title/axis/colorbar zones:
Minimum font size:
Tick density:
Legend/colorbar placement:
Forbidden overlap zones:
Compression target:
```

If the figure cannot fit this budget, split it into panels or move explanation into the caption.

## Review Output

For a review, return:

```text
SCIENTIFIC_FIGURE_POLISH_READY
- Artifact:
- Scientific question:
- Evidence checked:
- P0 scientific/factual risks:
- P1 clarity/figure risks:
- Required figure/caption fixes:
- Accepted remaining limitations:
```
