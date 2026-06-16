# 第二台电脑完整复现指南

这份指南用于让同事在另一台电脑上完整复现 QuanLan® Multi-Model Coding OS。

## 1. 准备环境
需要：
- Git
- Python 3.11 或更高
- PowerShell

检查：
```powershell
git --version
python --version
```

## 2. 克隆仓库
```powershell
git clone https://github.com/Guannan-Xi/quanlan-multi-model-coding-os.git
cd quanlan-multi-model-coding-os
```

## 3. 安装
```powershell
.\scripts\bootstrap.ps1
```

这个脚本会：
- 安装本项目
- 生成 `.env`
- 运行 `quanlan doctor`

## 4. 不填 API，先跑 mock 模式
默认 `config/router.toml` 里所有角色都是：
```toml
provider = "mock"
```

所以不需要 API Key，也可以先验证流程：
```powershell
quanlan run "做一个显示最新 AI 新闻的网页"
```

如果看到 planner、researcher、coder、reviewer 四步输出，就说明复现成功。

## 5. 切换真实模型
打开：
```text
config/router.toml
```

把某个角色从：
```toml
provider = "mock"
```

改成：
```toml
provider = "openai_compatible"
```

然后打开 `.env`，填写对应配置。

例如 DeepSeek：
```env
QUANLAN_REVIEW_BASE_URL=https://api.deepseek.com/v1
QUANLAN_REVIEW_API_KEY=你的key
QUANLAN_REVIEW_MODEL=deepseek-reasoner
```

例如 GPT：
```env
QUANLAN_PLANNER_BASE_URL=https://api.openai.com/v1
QUANLAN_PLANNER_API_KEY=你的key
QUANLAN_PLANNER_MODEL=gpt-4.1
```

GLM5.2 也按同样方式填写：
```env
QUANLAN_CODER_BASE_URL=你的GLM兼容接口地址
QUANLAN_CODER_API_KEY=你的key
QUANLAN_CODER_MODEL=glm-5.2
```

## 6. 检查真实配置
```powershell
quanlan doctor
```

如果真实模型角色显示 API key OK，就可以运行：
```powershell
quanlan run "帮我写一个登录模块，并生成说明文档"
```

## 7. 注意安全
- 不要上传 `.env`
- 不要把 API Key 写进 README
- `.env.example` 只能放模板
- 同事要用自己的 key

## 8. 项目结构
```text
config/router.toml     模型路由配置
skills/                各角色 skill 模板
src/quanlan_os/        CLI 和运行时
.env.example           环境变量模板
scripts/bootstrap.ps1  Windows 安装脚本
docs/                  文档
```
