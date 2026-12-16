@echo off
setlocal DisableDelayedExpansion
set "ps=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
set "entry=%~dp0scripts\Start-Teams.ps1"
chcp 65001 >nul
if not exist "%ps%" goto missing
if /i "%~1"=="--check" goto check
if /i "%~1"=="--existing" goto existing
if not "%~1"=="" exit /b 2
"%ps%" -NoLogo -NoProfile -NonInteractive -File "%entry%"
goto done
:check
"%ps%" -NoLogo -NoProfile -NonInteractive -File "%entry%" -Check
exit /b %errorlevel%
:existing
if "%~2"=="" exit /b 2
if /i "%~3"=="--check" goto checkexisting
echo 载入已有团队将沿用原来的 Orca 配置和数据。请先自行退出原版 Orca。
"%SystemRoot%\System32\choice.exe" /C YN /N /M "是否继续？[Y/N] "
if not "%errorlevel%"=="1" exit /b 0
"%ps%" -NoLogo -NoProfile -NonInteractive -File "%entry%" -UseExisting -ProfileRoot "%~2"
if "%errorlevel%"=="33" goto busy
goto done
:checkexisting
"%ps%" -NoLogo -NoProfile -NonInteractive -File "%entry%" -UseExisting -ProfileRoot "%~2" -Check
exit /b %errorlevel%
:busy
echo 检测到 Orca 正在运行。请先保存工作并完全退出原版和定制版，或用 Start-Teams.cmd 独立试用。
pause
exit /b 33
:missing
echo Windows PowerShell missing at "%ps%".
if /i "%~1"=="--check" exit /b 1
if /i "%~3"=="--check" exit /b 1
pause
exit /b 1
:done
set "rc=%errorlevel%"
if "%rc%"=="34" echo 旧定制版仍在运行。请先保存工作，并从托盘完全退出旧定制版，再双击本入口。
if not "%rc%"=="0" pause
exit /b %rc%
