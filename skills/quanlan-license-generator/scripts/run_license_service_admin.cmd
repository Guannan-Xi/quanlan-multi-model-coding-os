@echo off
setlocal

net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Requesting administrator privileges...
  powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "Start-Process -FilePath '%~f0' -Verb RunAs -WindowStyle Hidden"
  exit /b
)

cd /d "%~dp0"

rem Keep exactly one local license service instance. Old non-admin or wrong-port
rem instances cause the Feishu worker to hit the wrong backend.
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*license_service.py*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }" >nul 2>nul

"C:\Users\XGN\miniconda3\python.exe" "%~dp0license_service.py" --host 127.0.0.1 --port 18765 1>> "%~dp0license-service.log" 2>> "%~dp0license-service.err.log"
