# Weekly progress extraction TDD evidence - 2026-07-10

## Scope

- Change the large-order threshold from `>= 15` to `> 10`.
- Include active projects over 10 with progress dated inside the report week, regardless of stage.
- Merge in-window entries from both CRM `本周进展` and `进展记录` without truncating continuation lines.
- Keep closed projects and 澜猫小屋 excluded.

## RED

Command:

```powershell
node --test scripts/weekly-report-rules.test.mjs
```

Result: failed with `ERR_MODULE_NOT_FOUND` for the new pure rules module before production logic was changed.

## GREEN

Command:

```powershell
node --test --experimental-test-coverage scripts/weekly-report-rules.test.mjs
```

Result: 9 tests passed. Coverage for `weekly-report-rules.mjs`: 100% lines, 83.33% branches, 100% functions.

Covered guarantees:

| Guarantee | Result |
|---|---|
| Compact dates such as `20260708` are extracted | PASS |
| Non-zero-padded dates such as `2026.7.9` are extracted | PASS |
| Continuation lines remain attached to their dated entry | PASS |
| A date inside an existing entry remains sentence content instead of becoming a false new entry | PASS |
| Weekly and history fields are merged and deduplicated | PASS |
| Invalid and out-of-window dates are ignored | PASS |
| Active projects over 10 with in-week progress are included | PASS |
| Committed projects over 10 remain included without in-week progress | PASS |
| Exactly 10, below 10, and closed projects are excluded | PASS |

## Integration evidence

Preview artifact:

`C:\Users\XGN\feishu-direct\outputs\weekly_report_rebuild_preview_1783689157452.json`

- Active projects over 10 with in-window progress: 10/10 included.
- Source progress entries for those projects: 12/12 included.
- Missing project records: 0.
- Missing progress entries: 0.
- Closed projects, 澜猫小屋, and amount `<= 10` in large-order output: 0.

Applied artifact:

`C:\Users\XGN\feishu-direct\outputs\weekly_report_rebuild_result_1783689373744.json`

Live Feishu readback verified 40 large-order rows across 12 sheets, all six targeted regression strings present, and the title `全澜销售周报｜本周（2026-07-04~2026-07-10）`.

## Known gap

The Feishu write path is not mocked in unit tests. The current production document was verified through a live Sheets API readback after the guarded backup-and-rebuild workflow.

## Project-number backfill extension

Added guarantees:

| Guarantee | Result |
|---|---|
| Missing numbers use `开始日期 YYYYMMDD + 当日三位序号` | PASS |
| Existing daily maximum is continued and historical gaps are not reused | PASS |
| Same-day records retain CRM source order | PASS |
| Duplicate or malformed existing numbers stop the run | PASS |
| Missing start dates are reported as unassignable | PASS |
| Existing non-empty numbers cannot be overwritten in memory | PASS |

Final test command:

```powershell
node --test --experimental-test-coverage scripts/weekly-report-rules.test.mjs
```

Result: 15 tests passed; combined coverage was 93.10% lines, 80.23% branches, and 96.15% functions.

Applied result:

`C:\Users\XGN\feishu-direct\outputs\weekly_report_rebuild_result_1783690302265.json`

- Planned, applied, and verified CRM project numbers: 53/53/53.
- CRM readback: 1054 records, 0 blank numbers, 0 malformed numbers, 0 duplicate numbers.
- Live Feishu readback: 40 large-order rows, 0 blank numbers, 0 malformed numbers, 0 duplicate numbers.
- Source progress readback remained complete: 12/12 entries matched.

## Final parser audit extension

Added guarantees:

| Guarantee | Result |
|---|---|
| Only pure no-progress placeholders are filtered; appended actions and next steps are retained | PASS |
| Bracketed dates and the existing duplicate-year typo remain parseable | PASS |
| Meaningful undated weekly content is detected before a rebuild can clear the report | PASS |
| Unparseable yearless or invalid day-level history dates are listed in the preview audit instead of being silently swallowed | PASS |
| Year-only and month-only history notes are not mislabeled as invalid day-level dates | PASS |

Final command:

```powershell
node --test --experimental-test-coverage scripts/weekly-report-rules.test.mjs
```

Result: 28 tests passed; combined coverage remains above 99% lines and 84% branches, with 100% functions.

Current-week preview:

`C:\Users\XGN\feishu-direct\outputs\weekly_report_rebuild_preview_1783692975466.json`

- Weekly parsing risks: 0.
- Active projects over 10 with in-window progress: 13/13 included after refreshing CRM.
- Source progress entries for those projects: 16/16 included.
- Weekly parsing risks: 0; historical date warnings: 81 (76 missing-year lines and 5 invalid day-level dates).

Applied result:

`C:\Users\XGN\feishu-direct\outputs\weekly_report_rebuild_result_1783693320705.json`

- Backfilled and verified project number `20260709008` for the newly added 15 万 华西第二医院 project.
- Final large-order totals: 42 projects, 2847.11 万; pending 80% forecast 1367.76 万.
- Live Feishu readback: 42/42 rows present with unique project numbers; weekly progress and hidden history both matched CRM for 42/42 rows.
- Live title: `全澜销售周报｜本周（2026-07-04~2026-07-10）`.

## Commitment-stage large-order gate

The final user rule supersedes the earlier in-week-progress exception:

- Amount remains strictly greater than 10 万.
- CRM stage must be `达成承诺*`, `完成销售*`, or `回款与售后*`.
- A pre-commitment CRM project is excluded even when this week's text says purchase, bidding, contract, or commitment.
- Bidding activity alone is not an external commitment signal.

Verification:

- 30 tests passed; 100% lines and functions for `weekly-report-rules.mjs`.
- Preview: `C:\Users\XGN\feishu-direct\outputs\weekly_report_rebuild_preview_1783695166745.json`.
- Applied result: `C:\Users\XGN\feishu-direct\outputs\weekly_report_rebuild_result_1783695353066.json`.
- Final large-order totals: 31 projects, 1914.51 万; pending 80% forecast 621.68 万.
- Live Feishu readback: 31/31 rows had unique project numbers and every row was at `达成承诺` or later.
- The requested other-work report and next-week plan text were present in the live document.
