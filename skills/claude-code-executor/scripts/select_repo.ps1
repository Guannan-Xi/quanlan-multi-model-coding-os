param(
    [string]$Keyword = "codex",
    [string[]]$Roots = @(
        "D:\Quannan\Codes",
        "D:\Quannan\Codes\Python",
        "D:\Codes",
        "D:\Code",
        "D:\Projects",
        "D:\projects"
    ),
    [int]$Depth = 4
)

$ErrorActionPreference = "Stop"

function Test-CodeRepoRoot {
    param([string]$Path)

    if (-not (Test-Path -LiteralPath $Path)) {
        return $false
    }

    $items = @(
        ".git",
        "package.json",
        "pyproject.toml",
        "requirements.txt",
        "Cargo.toml",
        "go.mod",
        "pom.xml",
        "build.gradle"
    )

    foreach ($item in $items) {
        if (Test-Path -LiteralPath (Join-Path $Path $item)) {
            return $true
        }
    }

    if (@(Get-ChildItem -LiteralPath $Path -Filter "*.sln" -File -ErrorAction SilentlyContinue).Count -gt 0) {
        return $true
    }

    if (@(Get-ChildItem -LiteralPath $Path -Filter "*.csproj" -File -ErrorAction SilentlyContinue).Count -gt 0) {
        return $true
    }

    return $false
}

function Test-RepoKeywordMatch {
    param(
        [string]$Path,
        [string]$Needle
    )

    if ((Split-Path -Leaf $Path) -like "*$Needle*") {
        return $true
    }

    $metadataFiles = @("README.md", "README.txt", "package.json", "pyproject.toml")
    foreach ($file in $metadataFiles) {
        $candidate = Join-Path $Path $file
        if ((Test-Path -LiteralPath $candidate) -and
            (Select-String -LiteralPath $candidate -Pattern $Needle -SimpleMatch -Quiet -ErrorAction SilentlyContinue)) {
            return $true
        }
    }

    return $false
}

$current = Get-Location
if (Test-CodeRepoRoot -Path $current.Path) {
    Write-Output $current.Path
    exit 0
}

    $repoCandidates = foreach ($root in $Roots) {
    if (-not (Test-Path -LiteralPath $root)) {
        continue
    }

    Get-ChildItem -LiteralPath $root -Directory -Recurse -Depth $Depth -ErrorAction SilentlyContinue |
        Where-Object { Test-CodeRepoRoot -Path $_.FullName } |
        Select-Object -ExpandProperty FullName -Unique
}

$repoCandidates = @($repoCandidates | Sort-Object -Unique)
$keywordMatches = @($repoCandidates | Where-Object { Test-RepoKeywordMatch -Path $_ -Needle $Keyword })
$candidates = if ($keywordMatches.Count -gt 0) { @($keywordMatches | Sort-Object -Unique) } else { $repoCandidates }
$candidates = @($candidates | Sort-Object -Unique)

if (-not $candidates) {
    Write-Error "No repository candidates found for keyword '$Keyword'."
    exit 1
}

if ($candidates.Count -eq 1) {
    Write-Output $candidates[0]
    exit 0
}

for ($i = 0; $i -lt $candidates.Count; $i++) {
    Write-Output ("[{0}] {1}" -f ($i + 1), $candidates[$i])
}

Write-Output "Select a repository by number."
exit 0
