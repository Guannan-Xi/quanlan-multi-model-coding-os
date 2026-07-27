param(
  [Parameter(Mandatory = $true)]
  [string]$ReportFile,

  [string]$Target = "",

  [string]$DailyReportDoc = "",

  [string]$ProjectDir = "D:\Quanlan\Codes\Python\quanlan-feishu-assistant"
)

$ErrorActionPreference = "Stop"

$resolvedProject = Resolve-Path -LiteralPath $ProjectDir
$resolvedReport = Resolve-Path -LiteralPath $ReportFile
$imScript = Join-Path $resolvedProject "feishu-im.mjs"

if (-not (Test-Path -LiteralPath $imScript)) {
  throw "Missing feishu-im.mjs at $imScript"
}

Push-Location -LiteralPath $resolvedProject
try {
  if ([string]::IsNullOrWhiteSpace($Target)) {
    $ownerOpenIds = ""
    if (Test-Path -LiteralPath ".env") {
      $line = Get-Content -LiteralPath ".env" | Where-Object { $_ -match "^FEISHU_OWNER_OPEN_IDS\s*=" } | Select-Object -First 1
      if ($line) {
        $ownerOpenIds = ($line -replace "^FEISHU_OWNER_OPEN_IDS\s*=", "").Trim()
      }
    }
    if ([string]::IsNullOrWhiteSpace($ownerOpenIds)) {
      $ownerOpenIds = "ou_43fa065b3cf3f7b8b2d1a92905c6752c"
    }
    $targets = $ownerOpenIds.Split(",") | ForEach-Object { $_.Trim() } | Where-Object { $_ }
  } else {
    $targets = @($Target)
  }

  foreach ($item in $targets) {
    node ".\feishu-im.mjs" send-file $item $resolvedReport
  }

  if ([string]::IsNullOrWhiteSpace($DailyReportDoc) -and (Test-Path -LiteralPath ".env")) {
    $docLine = Get-Content -LiteralPath ".env" | Where-Object { $_ -match "^FEISHU_DAILY_REPORT_DOC\s*=" } | Select-Object -First 1
    if ($docLine) {
      $DailyReportDoc = ($docLine -replace "^FEISHU_DAILY_REPORT_DOC\s*=", "").Trim()
    }
  }

  if (-not [string]::IsNullOrWhiteSpace($DailyReportDoc)) {
    $reportText = Get-Content -LiteralPath $resolvedReport -Raw -Encoding UTF8
    $reportText = $reportText.TrimStart([char]0xFEFF)
    $dateMatch = [regex]::Match($reportText, "\d{4}-\d{2}-\d{2}")
    if ($dateMatch.Success) {
      $reportDate = $dateMatch.Value
    } else {
      $reportDate = Get-Date -Format "yyyy-MM-dd"
    }

    $body = [regex]::Replace($reportText, "^.*$reportDate.*(\r?\n)+", "", 1).Trim()
    $dailyMarkdown = "#### $reportDate 日报`r`n`r`n$body`r`n"
    $dailyFile = Join-Path ([System.IO.Path]::GetTempPath()) ("daily-report-doc-" + $reportDate + "-" + [guid]::NewGuid().ToString("N") + ".md")
    Set-Content -LiteralPath $dailyFile -Value $dailyMarkdown -Encoding UTF8

    node ".\feishu-daily-report-doc.mjs" upsert $DailyReportDoc $dailyFile
  }
} finally {
  Pop-Location
}
