---
name: quanlan-price-lookup
description: Look up Quanlan prices, quotes, dealer/minimum/rental prices, and sales answers; prioritize official Feishu 全澜产品报价.
metadata:
  short-description: Quanlan official price lookup
---

# Quanlan Price Lookup

Use this skill for Quanlan price questions: 售价, 报价, 价格, 多少钱, 指导价, 经销商价, 拿货价, 最低成交价, 租赁价, quote, price.

## Primary Source

Always check this source first and cite it:

```text
全澜产品报价
https://quanland.feishu.cn/wiki/VJxawwOQbi4H5PkAqaAc9u03nLc
obj_token: FJK7drlCaoy0dcxMyLQcKMyjn1d
```

Other authorized documents, CRM, bids, or historical records may supplement context, but must not override the official price table unless the answer clearly says it is a historical成交价 / CRM记录 / bidding example rather than the standard price.

## Answer Rules

- Answer the price directly first.
- Clearly label price types:
  - 标准报价 / 指导价
  - 报单经销商供货价
  - 经销商底价
  - 最低终端成交价
  - 租赁价格
- If the product model is ambiguous, give the nearest matching rows and ask which version is intended.
- If a user asks only `AR4`, distinguish `AR4` from `AR4-1000` and `AR4-M` series.
- Always include `参考来源` with the official price link.

## Known AR4 Price Rows

Use only as a quick orientation; verify from `全澜产品报价` when answering:

- `AR4` 无线小动物电生理记录仪（入门款）
  - 报价: 59,000 元
  - 报单经销商供货价 x0.75: 44,250 元
  - 经销商底价 x0.6: 30,000 元
  - 最低终端成交价: 55,000 元
- `AR4-1000` 无线小动物电生理记录仪（1000Hz采样率版本）
  - 报价: 65,000 元
  - 报单经销商供货价: 45,000 元
  - 经销商底价: 36,000 元
  - 最低终端成交价: 60,000 元
- `AR4-M` 一对一含视频模块
  - 500Hz: 105,000 元起
  - 1000Hz: 115,000 元起

## Feishu Bot Guidance

For Feishu worker tasks:

1. If the text contains price intent, do not start with generic wiki search.
2. Read/query `全澜产品报价` first, or use existing indexed snippet if it includes the matching row.
3. For CRM/deal questions, use CRM only after standard price is stated or to distinguish actual成交价.
4. Reply to the original message; ordinary users remain readonly.
