# QuanLan® Multi-Model Coding OS

> **让最强模型负责判断，让低成本模型负责产出，让每一次调用都被压缩、度量、审查。**
>
> **Let the strongest model judge, let cheaper models produce, and make every call compressed, measured, and verified.**

QuanLan® Multi-Model Coding OS is a Codex strategy pack for building a disciplined AI engineering organization inside your local workflow. It is not a model zoo. It is a routing system: every model has a job, every job has a boundary, and Codex keeps final responsibility.

QuanLan® Multi-Model Coding OS 是一套面向 Codex 的多模型工程策略包。它不是简单罗列多个模型，而是把模型组织成一支“有分工、有预算、有审查”的 AI 工程队：高性能模型做架构和验收，低成本模型做局部产出，搜索模型提供证据，润色模型处理表达和逻辑，所有长上下文调用默认经过 Headroom 压缩。

---

## Why it is powerful / 它强在哪里

### 1. It turns model choice into an operating system

Most AI workflows ask one model to do everything. QuanLan® does the opposite:

```text
Codex / GPT-5.5 = architect, executor, verifier, final judge
Headroom        = universal token compression gateway
GLM             = concurrent bounded code/test/diff workforce
Gemini          = domain and world-knowledge consultant
Grok            = real-time evidence and source retriever
DeepSeek        = Chinese polish and logic-review consultant
```

大多数 AI 编程工作流的问题是：一个模型又要想架构、又要写样板、又要查资料、又要润色表达。QuanLan® 把这些工作拆开：**判断归判断，生成归生成，证据归证据，表达归表达。**

### 2. It protects the expensive model from low-value work

GPT-5.5/Codex does not waste premium reasoning on boilerplate. It plans, slices, reviews, tests, and accepts. GLM handles bounded module drafts and repetitive code packets.

GPT-5.5/Codex 不再被低价值重复劳动消耗。它负责架构、切片、审查、测试和最终决策；GLM 负责小模块、测试样板、局部 diff 和机械性代码生成。

### 3. It prevents cheap models from taking over architecture

Low-cost models are powerful when boxed in. Dangerous when unbounded. QuanLan® gives them compact task packets, strict output modes, cache, metrics, and no direct file authority.

低成本模型不是不能用，而是不能无限授权。QuanLan® 给它们明确边界：只吃小任务包，只返回代码/diff/JSON，不直接改文件，不拥有架构权。

### 4. It makes token cost visible and controllable

Headroom is the default route for token-heavy model calls. Worker scripts record latency, cache hits, estimated tokens, model choice, and status.

Headroom 默认作为所有重上下文调用的压缩网关；worker 脚本会记录延迟、缓存命中、估算 token、模型选择和执行状态。你优化的不是感觉，而是数据。

### 5. It squeezes request bandwidth without surrendering quality

GLM is no longer just a helper. It is a bounded workforce. For non-trivial slices, the default is to dispatch compact GLM packets, often 2-3 in parallel when tasks are independent. Codex keeps merge authority: every GLM output must be reviewed, diff-inspected, verified, and recorded before it is accepted.

GLM 不再只是“有空问一下”的助手，而是一支有边界的小工队。非平凡任务默认派 GLM 小包，独立任务可 2-3 并发，短小清晰任务可到 4 个上限。但合入权仍归 Codex：每个 GLM 输出都必须经过审查、diff 检查、验证和记录。

### 6. It optimizes for verified throughput

The target metric is not “more agents”. It is:

```text
verified useful slices per expensive model call
```

目标不是多开模型、堆并发，而是：**每一次昂贵模型调用，换来更多已经验证的有效进展。**

---

## Quality Gate / 质量闸

```text
GLM drafts in parallel.
Codex accepts serially.
No GLM output is trusted until Codex reviews scope, inspects diff, runs verification, and records the result.
```

```text
GLM 可以并发出草稿。
Codex 必须串行验收。
任何 GLM 输出只有通过范围审查、diff 检查、验证和记录，才算被接受。
```

Default concurrency:

```text
1 non-trivial slice: at least 1 GLM packet
2 independent packets: default parallel 2
3 independent packets: parallel 3 when healthy
4 short independent packets: hard cap 4
```

Skip GLM only with a recorded reason:

```text
skipped reason
why GPT/Codex direct is cheaper
what would have been delegated to GLM
```

---

## Installation / 安装

```powershell
git clone <YOUR_REPO_URL> quanlan-multi-model-coding-os-pack
cd quanlan-multi-model-coding-os-pack
.\install.ps1
```

Configure keys:

```powershell
Copy-Item .\env.template.ps1 .\env.local.ps1
notepad .\env.local.ps1
.\env.local.ps1
```

Restart Codex Desktop or open a new terminal, then verify:

```powershell
.\VERIFY.ps1
```

The installer also installs the fixed Windows runner:

```powershell
python $HOME\.codex\tools\quanlan-runner\qlrun.py route-check
python $HOME\.codex\tools\quanlan-runner\qlrun.py glm-packet --task .\task.md --mode json --risk low
```

---

## Included skills / 内置策略

| Skill | Role |
|---|---|
| `quanlan-multi-model-coding-os` | Main multi-model router / 多模型总路由 |
| `gpt55-headroom-glm-workforce` | GPT-5.5 architect + Headroom + GLM workforce |
| `quanlan-coding-operating-system` | Coding slices, verification, handoff / 编程切片与验收 |
| `resource-budget-manager` | Concurrency, timeout, API budget guard / 资源预算管理 |
| `skill-optimizer-control-plane` | Control-plane/thread routing policy / 控制面策略 |
| `headroom` | Token compression route guidance / Headroom 压缩路由 |

---

## Included helpers / 内置工具

### GLM code workforce

```powershell
python $HOME\.codex\scripts\glm-module-worker.py --template
python $HOME\.codex\scripts\glm-module-worker.py --task task.md --mode code --auto-model --risk low
python $HOME\.codex\scripts\glm-module-worker.py --batch-dir .\.ai\glm-tasks --parallel 2 --mode diff --auto-model --risk medium
python $HOME\.codex\scripts\glm-module-worker.py --metrics-summary
```

### Gemini knowledge consultant

```powershell
python $HOME\.codex\scripts\model-consultant.py --role knowledge --template
python $HOME\.codex\scripts\model-consultant.py --role knowledge --prompt knowledge.md
```

### Grok real-time evidence retriever

```powershell
python $HOME\.codex\scripts\model-consultant.py --role search --template
python $HOME\.codex\scripts\model-consultant.py --role search --prompt search.md
```

### DeepSeek Chinese polish and logic review

```powershell
python $HOME\.codex\scripts\model-consultant.py --role polish --template
python $HOME\.codex\scripts\model-consultant.py --role polish --prompt polish.md
```

---

## Operating principle / 运行原则

```text
Expensive models decide.
Cheap models draft.
Search models cite.
Polish models clarify.
Codex verifies.
Headroom compresses.
```

```text
昂贵模型负责判断。
低成本模型负责草稿。
搜索模型负责证据。
润色模型负责表达。
Codex 负责验证。
Headroom 负责压缩。
```

---

## Best for / 适合场景

- Large coding projects with growing context / 长上下文大型编程项目
- Teams that want cost-aware AI engineering / 想控制 AI 成本的团队
- Repetitive module/test/diff generation / 重复性模块、测试、diff 生成
- Domain-heavy products needing external knowledge / 需要领域知识的产品
- Chinese reports, product documents, and reasoning review / 中文报告、产品文档、逻辑审查
- Workflows where correctness matters more than raw automation / 重视正确性而不是盲目自动化的流程

---

## What it refuses to optimize for / 它不追求什么

- More model calls for their own sake / 为了调用而调用
- Letting workers own architecture / 让工人模型掌控架构
- Accepting code without tests or review / 不经审查验收代码
- Feeding full conversations into every model / 把完整对话塞给所有模型
- Treating search answers as truth without sources / 没有来源就相信搜索结果

---

## Suggested GitHub description

**English**

> A Codex strategy pack for high-leverage multi-model coding: GPT-5.5 as architect, Headroom as token compressor, GLM as code workforce, Gemini as knowledge consultant, Grok as evidence retriever, and DeepSeek as Chinese logic reviewer.

**中文**

> QuanLan® 多模型编程操作系统：让 GPT-5.5 做架构与验收，Headroom 压缩上下文，GLM 生成小模块，Gemini 补充领域知识，Grok 检索实时证据，DeepSeek 负责中文润色与逻辑审查。
