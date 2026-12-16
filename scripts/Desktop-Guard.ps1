# The desktop, renderer and long-lived service executables all use Orca.exe.
# Keep checks local. Never emit a command line or save a process inventory.
function Get-OrcaTeamsLaunchBlock {
    param([object[]]$Processes, [string[]]$Previous, [switch]$Existing)
    foreach ($entry in $Processes) {
        $path = [string]$entry.ExecutablePath
        $line = [string]$entry.CommandLine
        if ($line -match '(?:^|\s)"?--type=(?:crashpad-handler|gpu-process|utility|renderer)"?(?=\s|$)') {continue}
        if ($path -match '\\daemon-host-profiles\\' -and $line -match '(?:^|[\\/])daemon-entry\.js"?(?=\s|$)') {continue}
        # A minimized or tray-only client is still a desktop owner.
        if ($Previous -contains $path) {return 34}
        if ($Existing) {return 33}
    }
    return 0
}
