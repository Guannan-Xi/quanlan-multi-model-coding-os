$ErrorActionPreference = "Stop"

if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
  Write-Error "Python was not found. Please install Python 3.11+ first."
}

python -m pip install --upgrade pip
python -m pip install -e .

if (-not (Test-Path ".env")) {
  Copy-Item ".env.example" ".env"
  Write-Host "Created .env from .env.example. Fill API keys when using real models."
}

quanlan doctor
