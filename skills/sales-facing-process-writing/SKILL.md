---
name: sales-facing-process-writing
description: Use for Quanlan sales SOP/rules/manual/wiki docs; write frontline-executable steps with systems, owners, links, and self-checks, not management slogans.
---

# Sales-Facing Process Writing

## Core Rule

Write for a sales colleague who has a customer matter in front of them and needs to know what to do next.

Do not write meta-statements such as "this manual is for sales colleagues, not leaders" in the document. Keep that as an internal editing criterion. The page should feel sales-facing because it is concrete, operational, and easy to follow.

## Output Standard

Every workflow or rule should answer these questions plainly:

1. When should I use this?
2. What do I do first, second, third?
3. Which system, form, folder, or document do I open?
4. Who owns the step, and who do I ask when stuck?
5. What must not be promised before confirmation or approval?
6. What record must be left in CRM, ERP, Feishu, a folder, or a table?
7. How do I know I am done?

If a step asks sales colleagues to write, fill, revise, upload, archive, or update any document, form, table, FAQ, template, quote, contract, tender material, demand record, or sales collateral, explicitly state:

- which template or source entrance to use;
- where the finished item is stored;
- who must be synchronized or asked to confirm.

## Table Rules

Prefer one consolidated step table instead of a main step table plus child tables. When the workflow is step-based, use columns like:

`步骤 | 动作 | 责任人 | 模板或入口 | 输出与归档 | 同步对象`

Keep table cells short. Put only the action phrase, source entrance, storage location, and sync target in the row. Move long explanations, examples, and edge cases to `做完前自查` or a short paragraph after the table.

Avoid creating a separate child table for `写完放哪、同步谁` when the same information can be added as columns in the step table.

When publishing to Feishu docx, adjust the actual table block widths, not only the wording. For the consolidated six-column workflow table, avoid equal-width columns. Use a narrow `步骤` column and wider `动作`, `模板或入口`, `输出与归档`, and `同步对象` columns; verify the live Feishu block `table.property.column_width` after writing back.

Prefer these section headings when they fit:

- `什么时候用`
- `谁来配合`
- `照着做`
- `用到的文档`
- `做完前自查`
- `这些情况先别自己定`

## Language Rules

Use concrete sales operations language:

- Say `在 CRM 新建或更新项目`, not `加强客户管理`.
- Say `ERP 下单完成后，由负责人回填 ERP 订单号`, not `完善订单闭环`.
- Say `报价前先查价格口径和历史合同，特殊价格先审批`, not `强化价格管控`.
- Say `客户定制需求必须写文档并放入指定目录`, not `规范需求管理`.
- Say `找市场销售部轮值经理确认`, not vague `上级统筹协调`, unless a real department head approval is required.

Avoid leadership/reporting language unless the section genuinely handles approval authority:

- `管理层视角`
- `战略高度`
- `强化管控`
- `落实责任`
- `提升意识`
- `形成闭环`
- `赋能销售`
- `监督考核`
- `责任追究`
- `汇报材料`
- `领导查看`

If a term like `规范`, `管理`, `协同`, or `闭环` remains, make sure the same sentence also says the actual action, owner, system, or output.

## Rewrite Workflow

1. Identify the reader's task: customer lead, demand confirmation, quotation, contract/order, delivery, after-sales, product demand, tender, dealer issue, or document update.
2. Replace abstract intent with an action-oriented first paragraph. Do not explain the philosophy of the manual.
3. Convert policy paragraphs into steps with owner, timing, input, output, and reference link.
4. Move links close to the step where they are used. Avoid dumping references into a final catch-all section unless they are truly unused elsewhere.
5. Preserve one-click access for important Feishu links. Do not replace a direct child-document link with a parent page if the user needs to reach the document directly.
6. Add practical guardrails: what cannot be promised, which cases require approval, what must be recorded, and where.
7. End each workflow with a short self-check list.

## Review Checklist

Before publishing or overwriting Feishu content, check:

- No explicit meta sentence says the manual is "not for leaders" or similar.
- A new salesperson can follow the page without asking what system to open.
- CRM/ERP/Feishu/folder/table locations are named or linked where relevant.
- The text says who acts, who confirms, and who approves.
- Every document-writing step states template/source, storage location, and sync target in the main step table where practical.
- Quotations, discounts, delivery dates, custom work, and technical promises have clear approval boundaries.
- Links are placed near the matching step.
- Empty P12, appendix, or catch-all index sections are omitted entirely; create them only when there are real unplaced materials to preserve.
- Source/migration notes such as `来源文档` or `迁移说明` are removed from final user-facing pages unless explicitly requested.

## Feishu Safety

When editing live Feishu docs:

- Back up the current content before overwriting.
- Preserve heading hierarchy, tables, and links.
- Verify by reading back the live document, not only the local Markdown.
- Report only the useful outcome to the user; do not expose secrets, tokens, or sensitive account contents.
