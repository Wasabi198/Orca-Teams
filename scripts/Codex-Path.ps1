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
function Set-OrcaTeamsChildPath([string]$Desktop) {
    $cli=Find-OrcaTeamsCodex
    $parts=@((Join-Path $Desktop 'resources\bin'))
    if ($cli) {$parts+=Split-Path -Parent $cli}
    $parts+=$env:PATH
    $env:PATH=$parts -join ';'
    return $cli
}
