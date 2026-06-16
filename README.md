# QuanLan® Multi-Model Coding OS

A compact multi-model strategy for coding tasks that may involve news, domain knowledge, and documentation.

## 功能 / Function
- **GPT**：需求分析主脑，负责理解目标、拆解任务、确定边界。
- **GLM5.2**：模块编程主力，负责核心代码实现、重构和修复。
- **DeepSeek**：架构逻辑审核与文档润色，负责检查结构、纠错和优化表达。
- **其他模型**：补充新闻、行业、领域知识，并做交叉验证。

## 价值 / Value
- 降低幻觉：把主干判断和外部事实分开处理。
- 提升稳定性：复杂任务不靠单一模型硬扛。
- 更适合混合任务：编程 + 新闻 + 领域知识可以一起处理。
- 输出更清楚：代码、逻辑、文档各自由更合适的模型负责。

## 设计 / Design
1. **GPT 先分析**：先定目标、约束和任务边界。
2. **外部信息补强**：新闻、行业、专业知识先补齐并标注来源。
3. **GLM5.2 负责实现**：把任务落成代码和模块。
4. **DeepSeek 负责审核**：检查架构逻辑，并润色文档。
5. **融合输出**：合并结果，保留不确定项，不强行编造。

## Beginner Start / 小白开始
1. 先看 `docs/guide.zh-CN.md`。
2. 再看 `docs/strategy.zh-CN.md`。
3. 记住顺序：**GPT 定方向 → 补事实 → GLM5.2 写代码 → DeepSeek 审核 → 最终融合**。

## License / 协议
This project is licensed under the MIT License.  
本项目采用 MIT 开源协议。

## Files
- `docs/strategy.zh-CN.md`
- `docs/strategy.en-US.md`
- `docs/guide.zh-CN.md`
- `docs/guide.en-US.md`
