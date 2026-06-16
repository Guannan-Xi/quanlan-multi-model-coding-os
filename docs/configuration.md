# Configuration

## Router
The main config file is:

```text
config/router.toml
```

Each role has:
- `provider`: `mock` or `openai_compatible`
- `model`: default model name
- `skill`: skill file path
- `base_url_env`: env var for API base URL
- `api_key_env`: env var for API key
- `model_env`: env var override for model name

## Providers
### mock
Offline demo provider. No API key required.

### openai_compatible
Calls a `/chat/completions` endpoint with OpenAI-compatible JSON.

## Skills
Skills live in:
```text
skills/<role>/SKILL.md
```

Edit these files to change model behavior without changing Python code.
