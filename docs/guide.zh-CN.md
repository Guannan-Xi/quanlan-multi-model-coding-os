# 小白使用文档

你可以把这个项目理解成一个“多模型协作流水线”。

## 它做什么
- GPT 先分析任务
- GLM5.2 负责写代码
- DeepSeek 负责审逻辑和润色文档
- 其他模型负责补充新闻和领域知识

## 怎么复现
### 1. 安装 Python
建议 Python 3.11 或更高。

### 2. 安装项目
在仓库目录里运行：
```powershell
.\scripts\bootstrap.ps1
```

### 3. 填配置
把 `.env.example` 复制成 `.env`，然后填上你的 API Key 和模型地址。

### 4. 先检查环境
```powershell
quanlan doctor
```

### 5. 跑一个任务
```powershell
quanlan run "做一个显示最新 AI 新闻的网页"
```

## 记住流程
**GPT 定方向 → 补事实 → GLM5.2 写代码 → DeepSeek 审核 → 最终融合**

## 没有 API 也能看
项目默认有 `mock` 模式，可以先看流程跑通。
