---
name: quanlan-product-catalog
description: Resolve Quanlan official product names/model aliases from the Feishu catalog for research, sales docs, product lines, manuals, and models like AR4M/RSC256/CNS-10.
---

# Quanlan Product Catalog

Use this before writing or updating Quanlan product research, sales-facing product pages, product-line summaries, or competitor research.

## Source Of Truth

- Feishu catalog: `https://quanland.feishu.cn/wiki/G1C1wxk3niKwVjkP0oYcjecbneh?fromScene=spaceOverview`
- Title: `全澜产品清单（内部）`
- Wiki token: `G1C1wxk3niKwVjkP0oYcjecbneh`
- Docx token observed: `HTBjdlm8yocN4ExUQPNcqgqHnDh`

Prefer reading the live Feishu catalog through the configured `feishu-docs-ops` workspace before using memory or prior reports. The catalog contains the official product name, model list, English name, short name, documentation links, and notes.

## Workflow

1. Read or search the Feishu catalog before naming a Quanlan product or product series.
2. Match by exact model, close model, manual filename, Chinese name, English name, and common aliases. Normalize hyphens and case, for example `RSC64RS`, `RSC-64RS`, and `C64RS`.
3. Use the catalog official product name and model family in report headings, homepage rows, and Feishu child-page titles.
4. If the user/manual name differs from the catalog official name, keep the user's wording as an alias but explicitly mention the difference once.
5. If a product or product line is not present in the catalog, do not add it to the official homepage/product-line list. Put it in a `待确认/目录未收录` note only if the user explicitly needs it preserved.
6. Do not invent product-line names for the homepage when the catalog already provides a formal product-series name. Use the catalog wording.
7. For competitor research, the subdocument may include practical category labels, but the overall product identity must still cite the catalog official name.

## Current Important Catalog Names

Refresh from Feishu when accuracy matters.

- `AR4M 无线多模态在体生理信号采集系统`
  - English: `AR4M Wireless Multimodal In Vivo Physiological Signal Acquisition System`
  - Short: `AR4M Wireless Multimodal In Vivo Recorder`
  - Models include `AR4`, `AR4M1-AR4M8`
- `ARS-spike系列 无线Spike记录与闭环刺激系统`
  - English: `ARS-spike Series Wireless Spike Recording & Closed-Loop Stimulation System`
  - Short: `ARS-spike Series Wireless Spike Closed-Loop System`
  - Models include `ARS-spike-32RS/64RS/128RS/256RS` and `ARS-spike-32R/64R/128R/256`
- `RSC-64RS系列 便携式无线闭环经颅电刺激与脑电记录系统`
  - English: `RSC-64RS Series Portable Wireless Closed-Loop Transcranial Electrical Stimulation & EEG Recording System`
  - Short: `RSC-64RS Portable Wireless Closed-Loop tES & EEG System`
  - Models include `RSC4RS/RSC8RS/RSC16RS/RSC32RS/RSC64RS` and `RSC4R/RSC8R/RSC16R/RSC32R/RSC64R`
- `A64系列 无线多通道大动物闭环电刺激与神经信号记录系统`
- `RSC256-RS 高密度256通道闭环经颅电刺激与脑电记录系统`
- `ARS-Kindling 多动物同步闭环电刺激与神经信号记录系统`
- `ARS-LSE 光声电多模态高精度同步刺激系统`
- `CNS-10穿戴式经颅电刺激器`
- `C64R 穿戴式脑电采集器`
- `X8穿戴式闭环声调控睡眠仪`

## Script

Use the resolver from the Feishu workdir:

```powershell
node C:\Users\XGN\.agents\skills\quanlan-product-catalog\scripts\resolve_product_catalog.mjs RSC64RS
```

The script reads the live catalog by docx token, normalizes common aliases, and prints likely matches. If the Feishu token fails, run `node feishu-docs.mjs wiki-node <catalog-url>` to refresh the docx token.
