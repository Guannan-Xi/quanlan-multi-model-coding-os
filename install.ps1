param(
  [switch]$SkipPythonInstall
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$CodexHome = Join-Path $HOME ".codex"
$SkillsDst = Join-Path $CodexHome "skills"
$ScriptsDst = Join-Path $CodexHome "scripts"
$ToolsDst = Join-Path $CodexHome "tools"

New-Item -ItemType Directory -Force $SkillsDst, $ScriptsDst, $ToolsDst, (Join-Path $CodexHome "glm-cache"), (Join-Path $CodexHome "metrics") | Out-Null

Copy-Item -Recurse -Force (Join-Path $Root "skills\*") $SkillsDst
Copy-Item -Force (Join-Path $Root "scripts\*.py") $ScriptsDst
if(Test-Path (Join-Path $Root "tools")){
  Copy-Item -Recurse -Force (Join-Path $Root "tools\*") $ToolsDst
}

if (-not $SkipPythonInstall) {
  @'
try:
    import openai
    print("openai package: ok")
except Exception:
    raise SystemExit("Python package 'openai' is missing. Install with: python -m pip install openai")
'@ | python -
}

Write-Host "Installed QuanLan Multi-Model Coding OS into $CodexHome"
Write-Host "Next: copy env.template.ps1 to env.local.ps1, fill keys, run it, then run .\VERIFY.ps1"
