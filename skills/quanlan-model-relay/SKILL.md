---
name: quanlan-model-relay
description: Use for QuanLan model relay/中转站 setup, key-file copying, OpenAI-compatible base URLs, OpenAI/Gemini/GPT Image/ChatShare/greatwalllink access.
---

# QuanLan Model Relay

Use this skill whenever a QuanLan project needs the shared relay setup for foreign model access.

## Rules

- Never print, paste, summarize, or expose key file contents.
- Prefer copying key files locally with `scripts/copy_relay_config.py`.
- Default source project is `D:\Quanlan\Codes\Python\著作解读`.
- Default text-relay base URL is `https://greatwalllink.top/v1`.
- Normalize common typo `greatwallink.top` to `greatwalllink.top`.
- For every QuanLan drawing, image generation, image2, cover, educational illustration, scientific explanatory background, or video visual, use the GreatWall Image2 channel only. Read its connection exclusively from `GPT_IMAGE_2_API_KEY`, `GPT_IMAGE_2_BASE_URL`, and `GPT_IMAGE_2_MODEL` in the current environment. The expected model is `gpt-image-2`; the base URL must be the configured GreatWall `gwlink.cc` OpenAI-compatible endpoint. Do not use direct `api.openai.com`, TianShu, another relay, text-model credentials, an inferred fallback, or a hardcoded key unless the user explicitly changes this policy.
- Never copy, print, persist, or commit the GreatWall key. A user or secure local credential mechanism must set `GPT_IMAGE_2_API_KEY`; documentation may name the variable only.
- DeepSeek official polishing should use its official API/key, not the relay, unless the user explicitly asks otherwise.
- Legacy Doubao/Ark text paths should be replaced with DeepSeek official text generation. Keep GPT/OpenAI, Gemini, ChatShare, and GPT Image/image2 paths for their original roles.

## Key Files

Model relay/key files commonly used across QuanLan projects:

- `openai_api_key.txt`
- `image_api_key.txt`
- `chatshare_api_key.txt`
- `gemini_api_key.txt`
- `deepseek_api_key.txt`

Do not read these files into chat. Only check existence, size, and copy status.

## Copy To A Project

Run this from any workspace:

```powershell
& python "C:\Users\XGN\.agents\skills\quanlan-model-relay\scripts\copy_relay_config.py" --target "D:\Quanlan\Codes\Python\视频号\new2"
```

Options:

- `--source PATH`: override the source project.
- `--overwrite`: replace existing target key files.
- `--include-settings`: also copy `gui_settings.json` if present.
- `--dry-run`: show what would be copied without copying.

## Wiring Pattern

For OpenAI-compatible relay calls, use:

```python
base_url = os.getenv("NEWAPI_BASE_URL") or os.getenv("FOREIGN_MODEL_BASE_URL") or "https://greatwalllink.top/v1"
base_url = base_url.replace("greatwallink.top", "greatwalllink.top").rstrip("/") + "/v1" if not base_url.rstrip("/").endswith("/v1") else base_url.rstrip("/")
client = OpenAI(api_key=api_key, base_url=base_url, timeout=timeout)
```

Provider mapping:

- OpenAI text/image through relay: `openai_api_key.txt` or `image_api_key.txt`, base URL `https://greatwalllink.top/v1`.
- Gemini through relay: `gemini_api_key.txt`, same OpenAI-compatible base URL when the project supports it.
- GPT Image 2/image2/drawing through GreatWall only: `GPT_IMAGE_2_API_KEY`, configured GreatWall `gwlink.cc` base URL from `GPT_IMAGE_2_BASE_URL`, model from `GPT_IMAGE_2_MODEL` (expected: `gpt-image-2`).
- DeepSeek official polish: `deepseek_api_key.txt`, official DeepSeek endpoint.
- Legacy Doubao/Ark text calls: migrate to DeepSeek official; do not add new Doubao/Ark UI, validation, task payloads, or default key copying.

## GPT Image 2 / image2 Default

For QuanLan self-media covers, educational images, scientific explanatory backgrounds, and other drawing/image2 work, this is the required and sole route:

```powershell
$env:OPENAI_API_KEY = $env:GPT_IMAGE_2_API_KEY
$env:OPENAI_BASE_URL = $env:GPT_IMAGE_2_BASE_URL
python "$env:CODEX_HOME\skills\.system\imagegen\scripts\image_gen.py" generate --model $env:GPT_IMAGE_2_MODEL ...
```

Before a live request, verify that all three `GPT_IMAGE_2_*` fields are configured, the base URL belongs to the configured `gwlink.cc` route, and the model is `gpt-image-2`. Do not paste or print the key. If a drawing call fails, diagnose the GreatWall route, model, key status, or quota; do not retry through another provider or create placeholder art without explicit user approval.

## Verification

After copying, verify only status:

```powershell
Get-ChildItem "D:\Quanlan\Codes\Python\视频号\new2" -File | Where-Object { $_.Name -match "(api_key|endpoint_id)\.txt$" } | Select-Object Name,Length
```

If a model call fails with `401 Invalid token`, report that the key was present but rejected; do not reveal the key.
