param([switch]$Check,[switch]$UseExisting,[string]$ProfileRoot,[switch]$Official,[switch]$Isolated,[switch]$Prepare)
$ErrorActionPreference='Stop'
$Base=Split-Path -Parent $PSScriptRoot
if ($Isolated -and ($Official -or $UseExisting -or $ProfileRoot)) {exit 2}
$desktop=Join-Path $Base '.local\desktop-v021'
$mode='custom'
if ($Official) {
    $desktop=Join-Path $env:LOCALAPPDATA 'Programs\orca'
    $mode='official'
}
$exe=Join-Path $desktop 'Orca.exe'
if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) {throw "Missing $mode executable"}
if ($Isolated) {
    $mode='test'
    $Root=Join-Path $Base '.local\profile'
    $data=Join-Path $Root 'data'
} else {
    if (-not $ProfileRoot) {
        $pointer=Join-Path $Base '.local\shared-profile.txt'
        if (-not [IO.File]::Exists($pointer)) {exit 35}
        $ProfileRoot=[IO.File]::ReadAllText($pointer,[Text.Encoding]::UTF8).Trim()
        if ($ProfileRoot -notmatch '^[A-Za-z]:[\\/]' -or $ProfileRoot -match '[\r\n]') {exit 35}
    }
    if (-not (Test-Path -LiteralPath $ProfileRoot -PathType Container)) {exit 35}
    $Root=(Resolve-Path -LiteralPath $ProfileRoot).ProviderPath
    $data=Join-Path $Root 'profile'
    if (-not $UseExisting -and -not (Test-Path -LiteralPath (Join-Path $data 'bots') -PathType Container)) {exit 35}
}
$profileEnv=@{
    ORCA_USER_DATA_PATH=$data
    ORCA_USER_DATA_DIR=$data
    ORCA_STATE_DIR=$data
    ORCA_HOME=(Join-Path $Root 'home\.orca')
    APPDATA=(Join-Path $Root 'Roaming')
    LOCALAPPDATA=(Join-Path $Root 'Local')
    TEMP=(Join-Path $Root 'temp')
    TMP=(Join-Path $Root 'temp')
}
if (-not $Isolated) {
    foreach ($path in $profileEnv.Values) {
        if (-not (Test-Path -LiteralPath $path -PathType Container)) {exit 35}
    }
}
$previous=@((Join-Path $Base '.local\desktop-v020\Orca.exe'),(Join-Path $Base '.local\desktop-v018\Orca.exe'),(Join-Path $Base '.local\desktop\Orca.exe'),(Join-Path $Base '.local\desktop-v012\Orca.exe'),(Join-Path $Base '.local\desktop-v015\Orca.exe'),(Join-Path $Base '.local\desktop-v016\Orca.exe'))
. (Join-Path $PSScriptRoot 'Codex-Path.ps1')
$cli=Set-OrcaTeamsChildPath $desktop
if (-not $Official) {$profileEnv.ORCA_TEAMS_TOAST_MODE=Get-OrcaTeamsToastMode}
if ($Check) {
    if (-not $Official) {Write-Output "Windows notifications: $($profileEnv.ORCA_TEAMS_TOAST_MODE)"}
    $resolvedOpenCode=Find-OrcaTeamsOpenCode $env:USERPROFILE
    if ($resolvedOpenCode -and (Get-Command opencode.exe -CommandType Application -ErrorAction SilentlyContinue).Source -eq $resolvedOpenCode) {
        Write-Output 'OpenCode: valid executable preferred over failed download'
    }
    if ($cli -and (Get-Command codex.exe -CommandType Application -ErrorAction SilentlyContinue).Source -eq $cli) {
        Write-Output 'Codex CLI found on launch PATH'
    } else {Write-Output 'Codex CLI not confirmed on launch PATH'}
}
. (Join-Path $PSScriptRoot 'Desktop-Guard.ps1')
if ($Check) {
    $hash=[Security.Cryptography.SHA256]::Create()
    try {
        $bytes=[Text.Encoding]::UTF8.GetBytes($data.ToUpperInvariant())
        $id=[BitConverter]::ToString($hash.ComputeHash($bytes),0,6).Replace('-','')
        Write-Output "mode=$mode data=$id"
    } finally {$hash.Dispose()}
}
# Serialize the process check and handoff even for two near-simultaneous clicks.
$gate=[Threading.Mutex]::new($false,'Local\OrcaTeamsDesktopHandoff')
$held=$false
try {
    try {$held=$gate.WaitOne(3000)} catch [Threading.AbandonedMutexException] {$held=$true}
    if (-not $held) {exit 33}
    $clients=@(Get-CimInstance -ClassName Win32_Process -Filter "Name='Orca.exe'" -Property ExecutablePath,CommandLine -ErrorAction Stop)
    $block=Get-OrcaTeamsLaunchBlock -Processes $clients -Previous $previous -Existing:(-not $Isolated)
    Remove-Variable clients
    if ($block -ne 0) {
        if ($Check) {Write-Output "Orca desktop still running (guard $block)."}
        exit $block
    }
    if ($Check) {Write-Output 'OK | executable found | no window launched';return}
    if ($Isolated) {
        foreach ($path in $profileEnv.Values) {[IO.Directory]::CreateDirectory($path)|Out-Null}
    }
    foreach ($name in $profileEnv.Keys) {[Environment]::SetEnvironmentVariable($name,$profileEnv[$name],'Process')}
    $env:ORCA_ENVIRONMENT=$null
    $env:ORCA_PAIRING_CODE=$null
    if ($Prepare) {
        # One-shot private pipe to the GUI launcher. Retain the mutex until
        # the new desktop exists. Neither the payload nor PATH is logged.
        if (-not [Console]::IsInputRedirected -or -not [Console]::IsOutputRedirected) {exit 2}
        $profileEnv.EXE=$exe
        $profileEnv.PATH=$env:PATH
        $packet=[Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -InputObject $profileEnv -Compress))
        [Console]::Out.WriteLine('READY '+[Convert]::ToBase64String($packet))
        [Console]::Out.Flush()
        [void][Console]::In.ReadLine()
        return
    }
    $argument="--user-data-dir=$data"
    # User-initiated desktop launch only. Check mode always returns above.
    Set-Location -LiteralPath $desktop
    & $exe $argument
} finally {
    if ($held) {$gate.ReleaseMutex()}
    $gate.Dispose()
}
