$ErrorActionPreference = "Stop"

$repoRoot = (git rev-parse --show-toplevel 2>$null)
if (-not $repoRoot) {
    Write-Error "This command must be run inside a Git repository."
    exit 2
}

$repoRoot = $repoRoot.Trim()
Set-Location $repoRoot

$aiDir = Join-Path $repoRoot ".ai"
$taskFile = Join-Path $aiDir "CLAUDE_TASK.md"
$resultFile = Join-Path $aiDir "CLAUDE_RESULT.md"

if (-not (Test-Path -LiteralPath $taskFile)) {
    Write-Error "Task file not found: $taskFile"
    exit 3
}

New-Item -ItemType Directory -Force -Path $aiDir | Out-Null

Write-Host "== git status before =="
git status --short

$claude = Get-Command claude -ErrorAction Stop
$prompt = Get-Content -LiteralPath $taskFile -Raw
$headroomUrl = "http://127.0.0.1:8787/livez"

try {
    $headroom = Invoke-WebRequest -Uri $headroomUrl -UseBasicParsing -TimeoutSec 2
    if ($headroom.StatusCode -eq 200) {
        Write-Host "Headroom live check passed: $headroomUrl"
    }
} catch {
    Write-Host "Headroom live check skipped or failed: $headroomUrl"
}

Write-Host "`n== running Claude Code =="
& $claude.Source -p $prompt 2>&1 | Tee-Object -FilePath $resultFile
$exitCode = $LASTEXITCODE

Write-Host "`n== git status after =="
git status --short

Write-Host "`n== diff summary =="
git diff --stat

exit $exitCode
