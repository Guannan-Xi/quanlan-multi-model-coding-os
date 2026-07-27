# RDI Output Guide

Use this reference when drafting a full Feishu-ready product concept to RDI package.

## Feishu Master Outline

```text
产品概念到研发输入包

1. 结论先行
2. 产品一句话定义
3. 客户科学/业务问题
4. 证据清单
5. 关键参数表
6. 系统边界
7. 需求追踪矩阵
8. 软件需求
9. 算法需求
10. 硬件需求
11. 结构/耗材/工业设计需求
12. 数据与报告需求
13. 概念模型与关键绘图
14. 验证计划
15. 风险清单
16. 客户待确认问题
17. 三档方案
18. 研发评审记录
19. 版本记录
```

## Evidence Table

| ID | Source | Type | Key facts | Reliability | Notes |
| --- | --- | --- | --- | --- | --- |
| EVD-001 |  | customer/paper/manual/competitor/company |  | high/medium/low |  |

## Requirement Matrix

| ID | Requirement | Source | Module | Priority | Acceptance | Risk | Status | To confirm |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| REQ-SW-001 |  |  | software | P0/P1/P2 |  |  | draft |  |
| REQ-ALG-001 |  |  | algorithm | P0/P1/P2 |  |  | draft |  |
| REQ-HW-001 |  |  | hardware | P0/P1/P2 |  |  | draft |  |
| REQ-MECH-001 |  |  | structure/ID/consumable | P0/P1/P2 |  |  | draft |  |
| REQ-DATA-001 |  |  | data/report/API | P0/P1/P2 |  |  | draft |  |
| REQ-VER-001 |  |  | verification | P0/P1/P2 |  |  | draft |  |
| REQ-SAF-001 |  |  | safety/compliance | P0/P1/P2 |  |  | draft |  |

## Parameter Table

| Parameter ID | Name | Value/range | Unit | Source type | Source | Derived? | Derivation condition | Affected module | To confirm |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| PAR-001 |  |  |  | customer/source/company/derived/assumption |  | yes/no |  | software/algorithm/hardware/structure | yes/no |

## Visual Evidence Card

Use this before image2 generation.

```yaml
visual_id:
purpose:
audience:
source_facts:
  - 
derived_or_assumed:
  - 
forbidden_claims:
  - 
must_show:
  - 
must_not_show:
  - 
labels:
  - 
style:
size:
output_file:
```

## Dual Model Knowledge Query Prompt

```text
You are reviewing a product concept to RDI package. Use only evidence in this prompt and clearly separate external/domain knowledge from assumptions.

Product concept:

Known evidence:

Questions:
1. What technical requirements or constraints are missing?
2. Which parameters need source confirmation?
3. Which software, algorithm, hardware, structure, consumable, data, and verification requirements follow from the evidence?
4. What claims are risky or unsupported?
5. What should be asked to the customer before design freezes?

Return concise bullets grouped by module. Do not invent final specifications.
```
