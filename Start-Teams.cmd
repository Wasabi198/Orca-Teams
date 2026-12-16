@echo off
setlocal DisableDelayedExpansion
set "ps=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
set "entry=%~dp0scripts\Start-Teams.ps1"
chcp 65001 >nul
if not exist "%ps%" goto missing
set "quiet=%~dp0Start-Teams.exe"
set "mode="
if /i "%~1"=="--existing" goto existing
if /i "%~1"=="--official" goto official
if /i "%~1"=="--test" goto isolated
goto start
:official
set "quiet=%~dp0Start-Official.exe"
set "mode=-Official"
shift
goto start
:isolated
set "quiet=%~dp0Start-Test.exe"
set "mode=-Isolated"
shift
:start
if not "%~2"=="" exit /b 2
if /i "%~1"=="--check" goto check
if not "%~1"=="" exit /b 2
if exist "%quiet%" goto quiet
"%ps%" -NoLogo -NoProfile -NonInteractive -File "%entry%" %mode%
goto done
:quiet
start "" "%quiet%"
exit /b %errorlevel%
:check
"%ps%" -NoLogo -NoProfile -NonInteractive -File "%entry%" %mode% -Check
exit /b %errorlevel%
:existing
if "%~2"=="" exit /b 2
if /i "%~3"=="--check" goto checkexisting
echo 载入已有团队将沿用原来的 Orca 配置和数据。请先自行退出原版 Orca。
"%SystemRoot%\System32\choice.exe" /C YN /N /M "是否继续？[Y/N] "
if not "%errorlevel%"=="1" exit /b 0
"%ps%" -NoLogo -NoProfile -NonInteractive -File "%entry%" -UseExisting -ProfileRoot "%~2"
goto done
:checkexisting
"%ps%" -NoLogo -NoProfile -NonInteractive -File "%entry%" -UseExisting -ProfileRoot "%~2" -Check
exit /b %errorlevel%
:missing
echo Windows PowerShell missing at "%ps%".
if /i "%~1"=="--check" exit /b 1
if /i "%~2"=="--check" exit /b 1
if /i "%~3"=="--check" exit /b 1
pause
exit /b 1
:done
set "rc=%errorlevel%"
if "%rc%"=="33" echo 请先保存工作，从系统托盘完全退出当前 Orca，再打开所选版本。原窗口不会被强制关闭。
if "%rc%"=="35" echo 找不到已绑定的团队资料。请核对 .local\shared-profile.txt 中的目录。独立测试请使用 Start-Test.cmd。
if "%rc%"=="34" echo 旧定制版仍在运行。请先保存工作，并从托盘完全退出旧定制版，再双击本入口。
if not "%rc%"=="0" pause
exit /b %rc%
