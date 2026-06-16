# QuanLan? Multi-Model Coding OS environment template
# Copy this file to env.local.ps1, fill your own keys, then run:
#   .\env.local.ps1
# Never commit env.local.ps1.

# All model helpers route through Headroom by default for token saving.
$HeadroomBaseUrl = "http://127.0.0.1:8787/v1"

# GLM code workforce
[Environment]::SetEnvironmentVariable("GLM_API_KEY", "PASTE_YOUR_GLM_KEY", "User")
[Environment]::SetEnvironmentVariable("GLM_MODEL", "glm-5.2", "User")
[Environment]::SetEnvironmentVariable("GLM_BASE_URL", $HeadroomBaseUrl, "User")

# Gemini knowledge consultant
[Environment]::SetEnvironmentVariable("KNOWLEDGE_MODEL_PROVIDER", "gemini", "User")
[Environment]::SetEnvironmentVariable("KNOWLEDGE_MODEL_KEY", "PASTE_YOUR_GEMINI_CHANNEL_KEY", "User")
[Environment]::SetEnvironmentVariable("KNOWLEDGE_MODEL_ID", "gemini", "User")
[Environment]::SetEnvironmentVariable("KNOWLEDGE_MODEL_BASE_URL", $HeadroomBaseUrl, "User")

# Grok real-time search / evidence retriever
[Environment]::SetEnvironmentVariable("SEARCH_MODEL_PROVIDER", "grok", "User")
[Environment]::SetEnvironmentVariable("SEARCH_MODEL_KEY", "PASTE_YOUR_GROK_CHANNEL_KEY", "User")
[Environment]::SetEnvironmentVariable("SEARCH_MODEL_ID", "grok", "User")
[Environment]::SetEnvironmentVariable("SEARCH_MODEL_BASE_URL", $HeadroomBaseUrl, "User")

# DeepSeek Chinese polish / logic reviewer
[Environment]::SetEnvironmentVariable("POLISH_MODEL_PROVIDER", "deepseek", "User")
[Environment]::SetEnvironmentVariable("POLISH_MODEL_KEY", "PASTE_YOUR_DEEPSEEK_KEY", "User")
[Environment]::SetEnvironmentVariable("POLISH_MODEL_ID", "deepseek-chat", "User")
[Environment]::SetEnvironmentVariable("POLISH_MODEL_BASE_URL", $HeadroomBaseUrl, "User")
[Environment]::SetEnvironmentVariable("POLISH_MODEL_DIRECT_BASE_URL", "https://api.deepseek.com/v1", "User")

Write-Host "Environment variables written. Restart Codex Desktop / open a new terminal to inherit them."
