# Resolve before switching LOCALAPPDATA to the isolated Orca directory.
# Keep any explicitly available CLI ahead of the desktop package.
function Find-OrcaTeamsCodex {
    $known=Get-Command -Name codex.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($known) {return $known.Source}
    try {
        $packages=@(Get-AppxPackage -Name OpenAI.Codex -ErrorAction Stop | Sort-Object Version -Descending)
    } catch {return}
    foreach ($package in $packages) {
        if (-not $package.InstallLocation) {continue}
        foreach ($rel in @('app\resources\codex.exe','app\resources\codex-cli\bin\codex.exe')) {
            $path=Join-Path $package.InstallLocation $rel
            if ([IO.File]::Exists($path)) {return $path}
        }
    }
}
# A failed download can leave a nine-byte HTTP response in a CLI directory.
# Preserve explicit working installations; only route around that exact artifact.
function Find-OrcaTeamsOpenCode([string]$HomeDir) {
    if (-not $HomeDir) {return}
    $bad=Join-Path $HomeDir '.local\bin\opencode.exe'
    $valid=Join-Path $HomeDir '.opencode\bin\opencode.exe'
    try {
        if (-not [IO.File]::Exists($bad) -or ([IO.FileInfo]$bad).Length -ne 9 -or
            [IO.File]::ReadAllText($bad) -cne 'Not Found' -or -not [IO.File]::Exists($valid)) {return}
        $existing=Get-Command opencode.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($existing -and $existing.Source -ne $bad -and $existing.Source -ne $valid) {return}
        $reader=[IO.BinaryReader]::new([IO.File]::OpenRead($valid))
        try {
            if ($reader.BaseStream.Length -lt 256 -or $reader.ReadUInt16() -ne 0x5a4d) {return}
            $reader.BaseStream.Position=60
            $header=$reader.ReadUInt32()
            if ($header -gt $reader.BaseStream.Length-24) {return}
            $reader.BaseStream.Position=$header
            if ($reader.ReadUInt32() -ne 0x4550) {return}
        } finally {$reader.Dispose()}
        return $valid
    } catch {return}
}

function Get-OrcaTeamsToastMode {
    try {
        $api=[Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime]
        $setting=$api::CreateToastNotifier('com.stablyai.orca').Setting.ToString()
        if ($setting -in @('DisabledForApplication','DisabledForUser','DisabledByGroupPolicy','DisabledByManifest')) {
            return 'inbox'
        }
        if ($setting -eq 'Enabled') {return 'system'}
    } catch {}
    return 'unknown'
}

function Set-OrcaTeamsChildPath([string]$Desktop) {
    $cli=Find-OrcaTeamsCodex
    $parts=@((Join-Path $Desktop 'resources\bin'))
    if ($cli) {$parts+=Split-Path -Parent $cli}
    $openCode=Find-OrcaTeamsOpenCode $env:USERPROFILE
    if ($openCode) {$parts+=Split-Path -Parent $openCode}
    $parts+=$env:PATH
    $env:PATH=$parts -join ';'
    return $cli
}
