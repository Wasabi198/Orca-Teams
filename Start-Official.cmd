@echo off
setlocal DisableDelayedExpansion
if not "%~2"=="" exit /b 2
if /i "%~1"=="--check" goto check
if not "%~1"=="" exit /b 2
"%~dp0Start-Teams.cmd" --official
:check
"%~dp0Start-Teams.cmd" --official --check
