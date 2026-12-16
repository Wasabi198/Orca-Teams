param([switch]$Check,[switch]$UseExisting)
$ErrorActionPreference='Stop'
$Base=Split-Path -Parent $PSScriptRoot
$desktop=Join-Path $Base '.local\desktop'
$exe=Join-Path $desktop 'Orca.exe'
if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) {throw 'Run python -B scripts/build.py first'}
if ($UseExisting) {
   if (Get-Process -Name Orca -ErrorAction SilentlyContinue) {throw 'Please close both Orca editions yourself before choosing an existing profile.'}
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
Start-Process -FilePath $exe -WorkingDirectory $desktop -ArgumentList $argument -WindowStyle Hidden
