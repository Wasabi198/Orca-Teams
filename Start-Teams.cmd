@echo off
setlocal
pwsh.exe -NoLogo -NoProfile -File "%~dp0scripts\Start-Teams.ps1"
if errorlevel 1 pause
