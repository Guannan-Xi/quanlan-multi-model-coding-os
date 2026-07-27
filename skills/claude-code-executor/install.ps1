$ErrorActionPreference = "Stop"

$sourceRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$targetRoot = Join-Path $env:USERPROFILE ".agents\skills\claude-code-executor"

New-Item -ItemType Directory -Force -Path $targetRoot | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $targetRoot "agents") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $targetRoot "scripts") | Out-Null

function Copy-SkillFile {
    param(
        [string]$Source,
        [string]$Destination
    )

    $sourcePath = [System.IO.Path]::GetFullPath($Source)
    $destinationPath = [System.IO.Path]::GetFullPath($Destination)
    if ($sourcePath -ieq $destinationPath) {
        return
    }

    Copy-Item -LiteralPath $sourcePath -Destination $destinationPath -Force
}

Copy-SkillFile -Source (Join-Path $sourceRoot "SKILL.md") -Destination (Join-Path $targetRoot "SKILL.md")
Copy-SkillFile -Source (Join-Path $sourceRoot "agents\openai.yaml") -Destination (Join-Path $targetRoot "agents\openai.yaml")
Copy-SkillFile -Source (Join-Path $sourceRoot "scripts\run_claude_task.ps1") -Destination (Join-Path $targetRoot "scripts\run_claude_task.ps1")
Copy-SkillFile -Source (Join-Path $sourceRoot "scripts\select_repo.ps1") -Destination (Join-Path $targetRoot "scripts\select_repo.ps1")

Write-Host "Installed claude-code-executor skill to: $targetRoot"
