# QNACR — QuanLan N-Fold Adversarial Convergence Review

## 调度技能

为所有非平凡软件工件执行结构化 N 重对抗收敛评审。

---

## 触发条件

在以下任何一种情况下默认触发（用户无需显式命名）：

- **代码修改 >10 行**，或新增端点/UI/模块
- **规范文档**（需求/架构/设计/E2E 测试计划/发布计划）首次交付或大幅度修改
- **发布候选** 构建
- 用户显式输入 `/qnacr` 或要求"对抗评审"/"对抗性评审"/"QNACR"
- QGCS 审计触发检查时发现非平凡工件未经过 QNACR

### 不触发的例外

- 纯注释/README/文档格式修改（无实质内容变更）
- 单行 bug fix（明确且无歧义的一行修改）
- 已经被验讫的已发布版本的回滚

---

## N-Fold 模型分配

| 角色 | 模型 | 职责 | 调度方式 |
|------|------|------|---------|
| **主审** | GPT-5.5（当前会话模型） | 第 1-5 层完整执行 + 收敛门判定 | 当前会话直接执行 |
| **副审** | DeepSeek v4-pro（claudecc route） | 第 1-3 层独立执行 | `python D:\QuanLanKnowledgeBase\tools\model-env\quanlan_model_call.py --profile deepseek --prompt-file <prompt> --output-file <output>` |
| **三级（可选）** | GLM-5.2 | 第 1-3 层额外视角 | 类似 DeepSeek 调用模式 |

**最小 N:** 2（主审 + 副审）。当 DeepSeek 不可用时回退到单模型但必须有 `QNACR_NFOLD_INCOMPLETE` 标记。

DeepSeek 副审全局路由：

- `profile=deepseek`
- `base_url=https://claudecc.top/v1`
- `model=deepseek-v4-pro`
- 密钥只从 `DEEPSEEK_CLAUDECC_API_KEY` 等本机环境变量读取，不写入评审报告、prompt、receipt 或 markdown 正文。

---

## 执行协议

### 第 1 步：确定评审工件

收集：
- 文件路径、修改范围（git diff 或文件列表）
- 工件类型（代码/UI/文档/API/发布）
- 非医用边界要求（如果涉及 EEG/癫痫相关）
- 设计文档链接（第 2 层使用）

### 第 2 步：主审（GPT-5.5）执行 L1-L3

**L1 盲审：** 只看工件输出，不看设计文档。输出盲审发现。

**L2 五轮：** 阅读设计文档后，按 R1-R5 执行增强技术评审。**每轮强制 F1**（角度声明）。

**L3 红队：** 覆盖 ≥3 个场景类。强制 F3（场景覆盖）。

### 第 3 步：副审（DeepSeek）独立执行 L1-L3

生成独立 prompt（与主审相同的工件 + 相同的 QNACR 协议描述），通过 `quanlan_model_call.py` 调用 DeepSeek。

注意事项：
- DeepSeek **不得** 执行收敛门或最终接受（per QGCS Review Lock）
- DeepSeek 的发现作为 evidence 输入主审的收敛门

### 第 4 步：合并与收敛门

1. 将主审和副审的发现以**并集**合并
2. 检查 F1-F4 完整性
3. 验证收敛门 5 条件
4. 输出标准收据

### 第 5 步：缺陷回流

将本次确认的所有 P0/P1 模式追加到项目级的 `recurring_defect_patterns.md` 中。

---

## 强制函数执行模板

每轮输出必须包含：

```text
attempted_angles: [角度列表]
findings:
  - id: "CR-<NNN>"
    severity: P0|P1|P2|P3
    location: "<文件:行号 或 页面元素>"
    description: "<问题描述>"
    why_it_matters: "<如果上线的影响>"
    fix: "<具体修复建议>"
if_no_p1_reason: "<如果本轮无 P1，逐角度说明>"
```

当全部轮次累计 0 个 P1+ 时，必须输出：

```text
hard_falsification_attempts:
  - "<证伪尝试1>"
  - "<证伪尝试2>"
  - "<证伪尝试3>"
```

---

## 收据输出

执行完成后输出 QNACR 标准收据：

```text
qnacr_review:
  protocol_version: "1.0"
  review_id: "QNACR-<YYYYMMDD>-<短名>"
  artifact: "<路径>"
  model_fold:
    - model: "gpt-5.5"
      rounds: <N>
      findings: [...]
      forcing_functions: {f1: pass/fail, f2: pass/fail, f3: pass/fail, f4: pass/fail}
    - model: "deepseek-v4-pro"
      rounds: <N>
      findings: [...]
  convergence:
    consecutive_clean_rounds: <N>
    angle_coverage: <0.0-1.0>
    cross_model_rounds: <N>
    p0_resolved: <X>/<Y>
    p1_deferred: <N>
    conditions_met: true/false
  verdict: "approve | conditional_approve | blocked"
  defect_patterns_added: [...]
```

---

## QGCS 集成

- 所有非平凡工件的最終 QGCS 收据納入 `qnacr_review` 字段
- 如果 QNACR 未执行或未收敛，QGCS 收据包含 `QNACR_MISSING` 或 `QNACR_CONVERGENCE_PREMATURE` 标签
- 与 `xgn-skill-level-governance-enforcer` 配合，确保默认触发

---

## 参考

- 规范协议: `D:\QuanLanKnowledgeBase\manifests\quanlan-reform\QNACR_PROTOCOL_CANONICAL_20260702.md`
- 模型路由: `D:\QuanLanKnowledgeBase\tools\model-env\quanlan_model_env_resolver.py`
- DeepSeek 调用: `D:\QuanLanKnowledgeBase\tools\model-env\quanlan_model_call.py`
- DeepSeek 当前全局路由回执: `D:\QuanLanKnowledgeBase\tools\model-env\DEEPSEEK_CLAUDECC_GLOBAL_ROUTE_RECEIPT_20260705.json`
- 缺陷模式注册表: 各项目 `docs/product/recurring_defect_patterns.md`

---

## GLM-5.2 reviewer route

When QNACR needs the optional third fold / generation fold, use the QuanLan model-env helper with the `glm` profile:

```powershell
python D:\QuanLanKnowledgeBase\tools\model-env\quanlan_model_call.py --profile glm --prompt-file <prompt> --output-file <output>
```

Resolved route:

- API key env var: `ZCODE_GLM_TRIAGE_API_KEY`
- Base URL env var: `ZCODE_GLM_TRIAGE_BASE_URL`
- Model env var / override: `ZCODE_GLM_TRIAGE_MODEL` or `quanlan_model_overrides.json`
- Current base URL: `https://yujianwudi.top/v1`
- Current model: `glm-5.2`
- Route receipt: `D:\QuanLanKnowledgeBase\tools\model-env\GLM_YUJIANWUDI_GLOBAL_ROUTE_RECEIPT_20260705.json`

Never paste or print the key in prompts, reports, receipts, diffs, or markdown output. If the `glm` route is unavailable, mark the GLM fold as unavailable/incomplete and continue only when the review can safely proceed with the remaining folds.
