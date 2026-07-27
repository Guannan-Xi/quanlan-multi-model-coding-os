---
name: quanlan-sales-weekly-report
description: "Build/update Quanlan Feishu sales weekly reports from CRM: funnel, large orders, history folding, and next-week plan sections."
metadata:
  short-description: Quanlan CRM sales weekly report
---

# Quanlan Sales Weekly Report

Use this skill when the user asks for 全澜销售周报, 大额订单本周进展, CRM 周报, 销售漏斗, 周报飞书文档, or rerunning the weekly report from CRM.

## Defaults

- Feishu work dir: `C:\Users\XGN\feishu-direct`
- CRM app/table/view: `D8ADbYXk2a96PKslhWdcnKlAnKe` / `tbl3aE5zOQyC2fSb` / `vew651tTT5`
- Weekly report docx id: `GGgzdMCKgomo9bx39packzcVnVb`
- Weekly report wiki: `https://quanland.feishu.cn/wiki/OBxGwlEXLiyBeYke0sJc2hmbn8b`
- CRM cache: `tmp-crm-records-all.json` in the Feishu work dir.

Override these with environment variables when needed: `FEISHU_WORK_DIR`, `CRM_CACHE`, `WEEKLY_REPORT_DOC_ID`, `WEEK_START`, `WEEK_END`, `WEEK_LABEL_DATE`.

## Core Rules

- Refresh CRM before generating unless the user explicitly says to use the existing cache.
- Before statistics or progress extraction, ensure every CRM record has a project number. Generate missing values as `开始日期 YYYYMMDD + 当日三位递增序号`, continuing from that date's highest existing sequence. Preview mode plans and uses the numbers in memory; apply mode backs up the mapping, writes it to CRM, refreshes CRM, and verifies every value before rebuilding the report. Stop before statistics if a duplicate number, malformed existing number, missing start date, or write-back mismatch is found.
- Unless `WEEK_START`, `WEEK_END`, and `WEEK_LABEL_DATE` are explicitly set, derive the window in Asia/Shanghai time from the latest Friday that has been reached and the preceding six days. Records in that window count as this week's progress; use the window end date for `本周暂无进展` placeholders and the report title.
- Progress parsing treats only a date marker at the start of a line as a new entry. Dates inside a sentence remain part of that entry, and date ranges remain one entry. Accept `YYYYMMDD`, common four-digit-year separators, two-digit years such as `26.07.07`, full-width dots, and the safe hybrid formats already present in CRM. Merge in-window entries from both `本周进展` and `进展记录`, remove exact duplicates and no-progress placeholders, and select the latest meaningful entry by date across both fields instead of by physical line order.
- Filter an entry as a no-progress placeholder only when its body is exactly `本周暂无进展`, `本周无进展`, `暂无明确进展`, or `暂无进展记录` (with optional terminal punctuation). Keep entries that contain any additional action, status, or next step.
- Audit date-like lines that cannot be parsed. A meaningful `本周进展` with no recognized date, or any unrecognized date-like line in that field, must stop the rebuild before the report is cleared. Historical warnings are retained in `weekly_progress_audit`; do not guess a missing year or silently rewrite malformed CRM history.
- Do not move non-week progress into the visible weekly cell when generating a report; use CRM `本周进展` as restored/normalized, and keep full CRM `进展记录` in the large-order table's hidden final column.
- When multiple CRM rows resolve to the same normalized project name, use the newest available project number in all generated document tables and JSON metadata. Keep the original number only as internal traceability when needed.
- The sales funnel section must include one short closed-project note before the funnel spreadsheet when this week's CRM data includes closed projects. Each item should briefly state customer/project, amount, product, and a closure reason summarized from `进展记录`, `本周进展`, and latest progress. Large-order progress tables must exclude closed projects.
- Large-order inclusion:
  - Amount must be greater than 10 万. Prefer `实际成交金额` when positive, otherwise use `客户预算`.
  - CRM stage must be at or after `达成承诺`: `达成承诺*`, `完成销售*`, or `回款与售后*`.
  - Exclude every CRM project before `达成承诺`, even when it has in-week progress or progress text mentions purchase, bidding, contract, or commitment. Sales must update the CRM stage before the project can enter the large-order section.
  - Exclude closed projects.
- Large-order tables must group first by business category, then by concrete CRM stage:
  - Use heading 4 for `待成交` and `待回款`.
  - Use heading 5 for concrete stages such as `达成承诺（确认成交价格）` or `完成销售（合同盖章）`.
  - Do not add `具体阶段` as a table column when it is already represented by the heading.
- `待成交` includes large orders before `完成销售（合同盖章）`; calculate `预测销售额（80%）` only in category/total summaries, not as a per-project column.
- `待回款` includes `完成销售（合同盖章）`, `完成销售（交付及验收）`, and `回款与售后（回款）`.
- Large-order visible table columns: `序号`, `项目编号`, `项目名称`, `预计成交金额（万）`, `本周进展`.
- External supplemental projects from user-provided pasted text may be included only when CRM has no matching record, amount is greater than 10 万, and the text contains an explicit commitment, purchase, or signed-contract signal. Bidding activity alone is not enough. Mark such rows as `外部补充` so they can be backfilled to CRM later; CRM records take priority.
- Historical progress must come from the CRM `进展记录` field. It must stay in each large-order spreadsheet as the last column, hidden by default. Do not set the hidden history column to white text; when the user expands/unhides it, the text should be readable. Do not create a separate historical-progress section unless the user explicitly asks.
- Feishu embedded spreadsheet blocks are initially created within API row/column limits, then expanded via Sheets API when more rows or columns are needed. For large-order stage tables, keep each concrete stage in one spreadsheet block; do not create continuation-sheet headings such as `续表 2/2`.
- Adjust sheet widths for readability and avoid huge blank columns.
- Set every generated spreadsheet row to a fixed two-line height by default (`44px`), including sales-funnel and large-order tables. Use another height only when the user explicitly requests it for that document.
- Sales funnel must be one formula-backed spreadsheet block only. Put stage statistics and summary rows in the same sheet: rows include `总计（不含已关闭）`, `总计（含已关闭）`, all CRM stages, closed/other rows, then `成交`, `待成交`, `转化率`, and `预计成交`; columns combine current week amount/ratio/count/ratio, previous week amount/ratio/count/ratio, and change amount/ratio/count/ratio.
- In the sales funnel `转化率` row, show percentage only in amount-related columns; leave the intersections with project-count columns blank.
- Sales funnel comparison is cumulative by CRM `开始时间`, not a stage snapshot diff. Previous week uses records with `开始时间 <= WEEK_START`; current week uses records with `开始时间 <= WEEK_END`. This keeps weekly additions from appearing as negative when stages are edited, merged, or closed.
- In the sales funnel spreadsheet, `项目数变化`, `项目数环比`, `价值变化`, and `价值环比` must be Feishu formula cells, not plain strings. Write formulas as sheet value objects such as `{ type: "formula", text: "=B2-C2" }`; do not write raw strings like `"=B2-C2"`. The formula pattern is `本周-上周`, and ratio is `(本周-上周)/上周` formatted as percent, blank when denominator is 0.
- Preserve the template-like sheet formatting where possible: integer format for project counts, two-decimal numeric format for values, percent format for ratio columns, bold colored headers, bordered cells, and readable column widths. Reference template wiki: `https://quanland.feishu.cn/wiki/Ob5bwfsWAikhcskXRIFcQp6Fn0e#share-JwavdfHHxohFiLxpAz5cvgnZnEB`.
- `本周新增分析` should be concise, fluent, and analytical rather than a running list. Use a "conclusion + numeric support + next action" style by angle; avoid piling up full project names. Summarize by count, amount, concentration, and sales implication; use `所处阶段` instead of `当前阶段`.
- Sales funnel must include `总计（不含已关闭）`, `总计（含已关闭）`, all standard CRM stages, closed stages, and `未显示/其他阶段（图中仅数量轴可见）`.

## Report Structure

1. `本周销售总体进展`
2. `销售漏斗`
3. One sales funnel spreadsheet block with stage rows and summary rows in the same table
4. `本周新增分析`
5. `大额订单本周进展`
6. Stage-grouped large-order headings and spreadsheet blocks. Every large-order table must have `历史进展（默认隐藏）` as the final column, hidden by default.
7. Large-order total summary after the stage tables
8. `本周其他工作汇报`
9. `下周计划`

Audience is sales and product managers. Keep language concrete and business-facing. Do not include document-maintenance explanations in the report body.

## Run

From any directory with Node available:

```powershell
node C:\Users\XGN\.agents\skills\quanlan-sales-weekly-report\scripts\rebuild_weekly_report.mjs
node C:\Users\XGN\.agents\skills\quanlan-sales-weekly-report\scripts\rebuild_weekly_report.mjs --apply
```

The first command writes a preview JSON only. The second refreshes CRM, backs up current report blocks, clears report body blocks, rebuilds the Feishu weekly report, and writes a result JSON.
