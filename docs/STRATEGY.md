# QuanLan® Strategy Brief / 冠岚策略简介

## English

QuanLan® Multi-Model Coding OS is a practical architecture for high-leverage AI engineering. It does not try to make every model do everything. It assigns authority carefully:

- GPT-5.5/Codex owns judgment, execution, verification, and final acceptance.
- Headroom compresses token-heavy routes.
- GLM works as a concurrent bounded workforce for code, tests, diffs, reports, scripts, and matrices.
- Gemini contributes domain and world knowledge.
- Grok retrieves live evidence and sources.
- DeepSeek improves Chinese expression and audits reasoning.

The central idea is simple:

> Spend premium reasoning only where judgment matters. Push bounded production work to cheaper models. Verify everything locally.

The speed upgrade is GLM-workforce-first:

```text
Non-trivial slice: at least 1 GLM packet
Independent work: default parallel 2
Healthy independent work: parallel 3
Short independent packets: hard cap 4
```

The quality gate is non-negotiable:

```text
GLM drafts in parallel.
Codex accepts serially.
Acceptance = scope review + diff inspection + local verification + recorded result.
```

Success metric:

```text
verified useful slices per expensive model call
```

## 中文

QuanLan® Multi-Model Coding OS 是一套面向高杠杆 AI 工程的策略架构。它不是“多模型堆料”，而是对模型权力进行精确分配：

- GPT-5.5/Codex 负责判断、执行、验证和最终验收。
- Headroom 负责压缩高 token 路由。
- GLM 作为并发小工队，负责边界明确的代码、测试、diff、报告、脚本和矩阵产出。
- Gemini 负责领域知识和世界知识补充。
- Grok 负责实时证据和来源检索。
- DeepSeek 负责中文表达润色和逻辑审查。

核心思想：

> 昂贵推理只花在真正需要判断的地方；低成本模型负责边界明确的产出；所有结果由 Codex 本地验证。

速度升级规则：

```text
非平凡 slice：至少 1 个 GLM 小包
独立任务：默认并发 2
资源健康且边界清楚：并发 3
短小独立任务：最多并发 4
```

质量闸不可降级：

```text
GLM 并发出草稿。
Codex 串行验收。
验收 = 范围审查 + diff 检查 + 本地验证 + 记录结果。
```

成功指标：

```text
每一次昂贵模型调用，带来多少已经验证的有效进展
```
