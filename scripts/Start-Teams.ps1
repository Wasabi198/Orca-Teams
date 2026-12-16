param([switch]$Check,[switch]$UseExisting,[string]$ProfileRoot)
$ErrorActionPreference='Stop'
$Base=Split-Path -Parent $PSScriptRoot
$desktop=Join-Path $Base '.local\desktop-v012'
$exe=Join-Path $desktop 'Orca.exe'
if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) {throw 'Run python -B scripts/build.py first'}
$previous=Join-Path $Base '.local\desktop\Orca.exe'
. (Join-Path $PSScriptRoot 'Desktop-Guard.ps1')
$clients = @(Get-CimInstance -ClassName Win32_Process -Filter "Name='Orca.exe'" -Property ExecutablePath,CommandLine -ErrorAction Stop)
$block = Get-OrcaTeamsLaunchBlock -Processes $clients -Previous $previous -Existing:$UseExisting
Remove-Variable clients
if ($block -ne 0) {
   if ($Check) {Write-Output "Orca desktop still running (guard $block)."}
   exit $block
}
if ($UseExisting) {
   if ($ProfileRoot) {
      $Root=(Resolve-Path -LiteralPath $ProfileRoot -ErrorAction Stop).Path
      foreach($sub in @('profile','home\.orca','Roaming','Local','temp')){
          if(-not (Test-Path -LiteralPath (Join-Path $Root $sub) -PathType Container)){throw "Missing profile component $sub"}
      }
      $env:ORCA_USER_DATA_PATH=Join-Path $Root 'profile'
      $env:ORCA_USER_DATA_DIR=$env:ORCA_USER_DATA_PATH
      $env:ORCA_STATE_DIR=$env:ORCA_USER_DATA_PATH
      $env:ORCA_HOME=Join-Path $Root 'home\.orca'
      $env:APPDATA=Join-Path $Root 'Roaming'
      $env:LOCALAPPDATA=Join-Path $Root 'Local'
      $env:TEMP=Join-Path $Root 'temp'
      $env:TMP=$env:TEMP
   }
   if (-not $env:ORCA_USER_DATA_PATH -or -not $env:ORCA_HOME) {throw 'Load your Orca environment first. Refusing to guess a profile.'}
   if (-not (Test-Path -LiteralPath $env:ORCA_USER_DATA_PATH -PathType Container)) {throw 'Missing existing profile'}
} else {
   $data=Join-Path $Base '.local\profile'
   $env:ORCA_USER_DATA_PATH=Join-Path $data 'data'
   $env:ORCA_USER_DATA_DIR=$env:ORCA_USER_DATA_PATH
   $env:ORCA_STATE_DIR=$env:ORCA_USER_DATA_PATH
   $env:ORCA_HOME=Join-Path $data 'home\.orca'
   $env:APPDATA=Join-Path $data 'roaming'
   $env:LOCALAPPDATA=Join-Path $data 'local'
   $env:TEMP=Join-Path $data 'temp'
   $env:TMP=$env:TEMP
   if (-not $Check) {
     foreach($path in @($env:ORCA_USER_DATA_PATH,$env:ORCA_HOME,$env:APPDATA,$env:LOCALAPPDATA,$env:TEMP)){
       [System.IO.Directory]::CreateDirectory($path)|Out-Null
     }
   }
}
if($Check){Write-Output 'OK | executable found | no window launched';return}
$env:PATH=(Join-Path $desktop 'resources\bin')+';'+$env:PATH
$argument='--user-data-dir="'+$env:ORCA_USER_DATA_PATH+'"'
# Invoked interactively by the user. Do not call this path from background checks.
Set-Location -LiteralPath $desktop
& $exe $argument
