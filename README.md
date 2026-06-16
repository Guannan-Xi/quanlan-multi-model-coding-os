# QuanLan® Multi-Model Coding OS

Open-source, reproducible multi-model workflow for coding tasks mixed with news, domain knowledge, and documentation.

## Function
- **GPT**: requirement analysis lead.
- **GLM5.2**: coding lead.
- **DeepSeek**: architecture review and document polishing.
- **Other models**: external facts, news, and domain knowledge.

## Value
- Reduces hallucination by separating planning, facts, coding, and review.
- Makes multi-model work reproducible on another computer.
- Keeps API keys outside Git.
- Supports both offline mock mode and real model mode.

## Design
```text
User task
  ↓
GPT planner
  ↓
External researcher
  ↓
GLM5.2 coder
  ↓
DeepSeek reviewer
  ↓
Final merge
```

## Quick Start
```powershell
git clone https://github.com/Guannan-Xi/quanlan-multi-model-coding-os.git
cd quanlan-multi-model-coding-os
.\scripts\bootstrap.ps1
quanlan run "Build a webpage showing the latest AI news"
```

## Reproduction Docs
- Chinese: `docs/setup.zh-CN.md`
- English: `docs/setup.en-US.md`
- Config: `docs/configuration.md`

## Important Files
- `skills/`: role prompts / skill files
- `config/router.toml`: role-to-model routing
- `.env.example`: API key template
- `src/quanlan_os/`: CLI runtime
- `scripts/bootstrap.ps1`: Windows setup

## License
MIT
