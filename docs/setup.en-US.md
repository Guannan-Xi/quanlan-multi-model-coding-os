# Full Reproduction Guide

This guide helps another teammate reproduce QuanLan® Multi-Model Coding OS on a second computer.

## 1. Requirements
You need:
- Git
- Python 3.11+
- PowerShell

Check:
```powershell
git --version
python --version
```

## 2. Clone
```powershell
git clone https://github.com/Guannan-Xi/quanlan-multi-model-coding-os.git
cd quanlan-multi-model-coding-os
```

## 3. Install
```powershell
.\scripts\bootstrap.ps1
```

The script will:
- install the project
- create `.env`
- run `quanlan doctor`

## 4. Run mock mode first
By default, every role in `config/router.toml` uses:
```toml
provider = "mock"
```

So no API key is required. Test the workflow:
```powershell
quanlan run "Build a webpage showing the latest AI news"
```

If you see planner, researcher, coder, and reviewer outputs, the setup works.

## 5. Switch to real models
Open:
```text
config/router.toml
```

Change a role from:
```toml
provider = "mock"
```

to:
```toml
provider = "openai_compatible"
```

Then fill `.env`.

DeepSeek example:
```env
QUANLAN_REVIEW_BASE_URL=https://api.deepseek.com/v1
QUANLAN_REVIEW_API_KEY=your-key
QUANLAN_REVIEW_MODEL=deepseek-reasoner
```

GPT example:
```env
QUANLAN_PLANNER_BASE_URL=https://api.openai.com/v1
QUANLAN_PLANNER_API_KEY=your-key
QUANLAN_PLANNER_MODEL=gpt-4.1
```

GLM5.2 example:
```env
QUANLAN_CODER_BASE_URL=your-glm-compatible-base-url
QUANLAN_CODER_API_KEY=your-key
QUANLAN_CODER_MODEL=glm-5.2
```

## 6. Check real config
```powershell
quanlan doctor
```

Then run:
```powershell
quanlan run "Build a login module and write docs"
```

## 7. Security
- Do not commit `.env`
- Do not put API keys in README
- `.env.example` is only a template
- Teammates should use their own keys

## 8. Project structure
```text
config/router.toml     model routing config
skills/                role skill templates
src/quanlan_os/        CLI and runtime
.env.example           env template
scripts/bootstrap.ps1  Windows install script
docs/                  docs
```
