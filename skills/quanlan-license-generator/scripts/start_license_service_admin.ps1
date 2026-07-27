$ErrorActionPreference = 'Stop'

$python = 'C:\Users\XGN\miniconda3\python.exe'
$serviceScript = 'C:\Users\XGN\.agents\skills\quanlan-license-generator\scripts\license_service.py'
$workDir = 'C:\Users\XGN\.agents\skills\quanlan-license-generator\scripts'
$log = Join-Path $workDir 'license-service.log'
$err = Join-Path $workDir 'license-service.err.log'

$command = @"
Set-Location '$workDir'
& '$python' '$serviceScript' --host 127.0.0.1 --port 18765 *> '$log'
"@

Start-Process -FilePath 'powershell.exe' `
  -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $command) `
  -WorkingDirectory $workDir `
  -Verb RunAs `
  -WindowStyle Normal

Write-Host "Started Quanlan license service as administrator."
Write-Host "Log: $log"
Write-Host "Err: $err"
