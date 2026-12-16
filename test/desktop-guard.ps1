$ErrorActionPreference='Stop'
. (Join-Path (Split-Path -Parent $PSScriptRoot) 'scripts\Desktop-Guard.ps1')
$old='E:\Sample App\desktop\Orca.exe'
$stock='C:\Program Files\Orca\Orca.exe'
function New-TestEntry([string]$Path,[string]$Arguments) {
    [pscustomobject]@{ExecutablePath=$Path;CommandLine=$Arguments}
}
$reports=New-TestEntry $old '"E:\Sample App\desktop\Orca.exe" --type=crashpad-handler --monitor-self-annotation'
$service=New-TestEntry 'E:\Sample\daemon-host-profiles\build\Orca.exe' 'Orca.exe "E:\Sample App\resources\app.asar\out\main\daemon-entry.js" --socket example'
$tray=New-TestEntry $old '"E:\Sample App\desktop\Orca.exe" --user-data-dir="E:\Example"'
$desktop=New-TestEntry $stock 'Orca.exe'
$prior='E:\Sample App\desktop-v012\Orca.exe'
$unknown=New-TestEntry $old ''
$cases=@(
  @{p=@();a=0;b=0}
  @{p=@($reports);a=0;b=0}
  @{p=@($service);a=0;b=0}
  @{p=@($reports,$service);a=0;b=0}
  @{p=@($reports,$service,$tray);a=34;b=34}
  @{p=@($desktop,$reports,$service);a=0;b=33}
  @{p=@($unknown);a=34;b=34}
  @{p=@((New-TestEntry $prior 'Orca.exe'));a=34;b=34}
  @{p=@((New-TestEntry $prior 'Orca.exe --type=crashpad-handler'));a=0;b=0}
  @{p=@((New-TestEntry $old 'Orca.exe --type=crashpad-handler-extra'));a=34;b=34}
  @{p=@((New-TestEntry $stock 'Orca.exe "C:\demo\daemon-entry.js"'));a=0;b=33}
)
foreach($case in $cases) {
  $a=Get-OrcaTeamsLaunchBlock -Processes $case.p -Previous @($old,$prior)
  $b=Get-OrcaTeamsLaunchBlock -Processes $case.p -Previous @($old,$prior) -Existing
  if ($a -ne $case.a -or $b -ne $case.b) {throw "guard $a/$b expected $($case.a)/$($case.b)"}
}
Write-Output "PASS $($cases.Count) desktop guard scenarios, both modes"
