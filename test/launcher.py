"""Exercise the Windows launchers without opening a real client or reading chats."""
from pathlib import Path
import os, shutil, subprocess as sp, tempfile

root = Path(__file__).resolve().parents[1]
local = root / '.local'
system = Path(os.environ['SystemRoot']) / 'System32'


def run(path, *args, overrides=None):
    env = dict(os.environ, PATH=str(system))
    env.update(overrides or {})
    assert not (system / 'pwsh.exe').exists()
    line = '"'+str(system/'cmd.exe')+'" /d /s /c ""'+str(path)+'"'+''.join(' "'+str(a)+'"' for a in args)+'"'
    result = sp.run(line, env=env, cwd=local, capture_output=True, stdin=sp.DEVNULL,
                    creationflags=sp.CREATE_NO_WINDOW, timeout=20)
    return result.returncode, (result.stdout+result.stderr).decode('utf8', 'replace').strip()


def sandbox_checks(base):
    # Both desktop paths contain empty placeholders. Intercept the launch in the copy.
    scripts = base / 'scripts'
    scripts.mkdir()
    custom = base / '.local/desktop-v025/Orca.exe'
    official = base / 'stock/Programs/orca/Orca.exe'
    for exe in (custom, official):
        exe.parent.mkdir(parents=True)
        exe.touch()
    shutil.copyfile(root/'scripts/Start-Teams.cmd', scripts/'Start-Teams.cmd')
    for lib in ('Desktop-Guard.ps1', 'Codex-Path.ps1'):
        shutil.copyfile(root/'scripts'/lib,scripts/lib)
    package = base/'Mock Codex'
    cli = package/'app/resources/codex.exe'
    cli.parent.mkdir(parents=True)
    cli.touch()
    userdir=base/'sample profile'
    bad=userdir/'.local/bin/opencode.exe'
    good=userdir/'.opencode/bin/opencode.exe'
    for target in (bad,good):
        target.parent.mkdir(parents=True)
    bad.write_bytes(b'Not Found')
    shutil.copyfile(system/'where.exe',good)
    source = (root/'scripts/Start-Teams.ps1').read_text(encoding='ascii').replace('OrcaTeamsDesktopHandoff','OrcaTeamsLaunchTest'+str(os.getpid()))
    assert source.count('& $exe $argument') == 1
    spy = r"""
    function Test-Dispatch([string]$Arg) {
        if ($PSVersionTable.PSEdition -ne 'Desktop' -or $exe -ne $env:EXPECT_EXE) {exit 5}
        $d=$env:EXPECT_DATA
        $r=Split-Path -Parent $d
        if ($Arg -ne "--user-data-dir=$d" -or $args.Count -ne 0) {exit 6}
        if ($env:ORCA_USER_DATA_DIR -ne $d -or $env:ORCA_USER_DATA_PATH -ne $d -or $env:ORCA_STATE_DIR -ne $d) {exit 7}
        if ($env:ORCA_HOME -ne "$r\home\.orca" -or $env:TEMP -ne "$r\temp" -or $env:TMP -ne $env:TEMP) {exit 8}
        if ($env:APPDATA -ne "$r\Roaming" -or $env:LOCALAPPDATA -ne "$r\Local") {exit 9}
        if ($env:ORCA_ENVIRONMENT -or $env:ORCA_PAIRING_CODE) {exit 10}
        if ((Get-Command codex.exe -CommandType Application).Source -ne $env:EXPECT_CLI) {exit 11}
        if ((Get-Command opencode.exe -CommandType Application).Source -ne $env:EXPECT_OPENCODE) {exit 12}
        if (-not $Official -and $env:ORCA_TEAMS_TOAST_MODE -notin @('inbox','system','unknown')) {exit 13}
        Write-Output 'dispatch ok'
    }
    Test-Dispatch $argument
    """
    source = source.replace('& $exe $argument', spy).replace(
        "$ErrorActionPreference='Stop'", "$ErrorActionPreference='Stop'\nfunction Get-CimInstance {return @()}\n"
        "function Get-AppxPackage { [pscustomobject]@{InstallLocation=$env:MOCK_PACKAGE} }")
    (scripts/'Start-Teams.ps1').write_text(source, encoding='ascii')
    teams = scripts/'Start-Teams.cmd'
    modes = [(),('--official',),('--test',)]
    env = dict(LOCALAPPDATA=str(base/'stock'), ORCA_USER_DATA_PATH='ignored',
               USERPROFILE=str(userdir), EXPECT_OPENCODE=str(good),
               MOCK_PACKAGE=str(package), EXPECT_CLI=str(cli),
               ORCA_PAIRING_CODE='synthetic', ORCA_ENVIRONMENT='synthetic')
    pointer = base/'.local/shared-profile.txt'
    shared = base/'资料 & data'
    isolated = base/'.local/profile/data'
    for flags in modes[:2]:
        assert run(teams, *flags, '--check', overrides=env)[0] == 35
    pointer.write_text(str(shared), encoding='utf8')
    assert run(teams,'--check',overrides=env)[0] == 35 and not shared.exists()
    for sub in ('profile/bots','home/.orca','Roaming','Local','temp'):
        (shared/sub).mkdir(parents=True)
    before = set(shared.rglob('*'))
    ids = []
    for flags in modes:
        code,out = run(teams,*flags,'--check',overrides=env)
        assert code == 0 and 'OK | executable found' in out, (code,out)
        ids.append(out.split('data=')[1].split()[0])
    assert ids[0] == ids[1] != ids[2] and not isolated.exists()
    code,out = run(teams,'--existing',shared,'--check',overrides=env)
    assert code == 0 and 'data='+ids[0] in out, (code,out)
    for flags,exe,data in zip(modes,(custom,official,custom),(shared/'profile',shared/'profile',isolated)):
        code,out = run(teams,*flags,overrides=dict(env, EXPECT_EXE=str(exe), EXPECT_DATA=str(data)))
        assert code == 0 and 'dispatch ok' in out, (code,out)
    assert bad.read_bytes()==b'Not Found'
    bad.write_bytes(b'otherfile')
    code,out=run(teams,'--check',overrides=env)
    assert code==0 and 'valid executable preferred' not in out
    assert isolated.is_dir() and before == set(shared.rglob('*'))
    print('PASS shared custom + official, isolated test, explicit profile, missing data, Unicode dispatch')


if __name__ == '__main__':
    local.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='启动 测试 & ',dir=local) as td:
        sandbox_checks(Path(td))
