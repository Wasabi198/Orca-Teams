"""No real user profile, client, task or popup. Use an instrumented console child."""
from pathlib import Path
import os, shutil, struct, subprocess as sp, sys, tempfile

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from build_quiet import CSC, NAME, LOCAL, compile_gui

PROBE=r"""
using System;
using System.IO;
using System.Runtime.InteropServices;
class Probe {
  [DllImport("kernel32.dll")] static extern IntPtr GetConsoleWindow();
  static int Main(string[] args){
    string data=Environment.GetEnvironmentVariable("EXPECT");
    if(GetConsoleWindow()!=IntPtr.Zero)return 8;
    if(args.Length!=1||args[0]!="--user-data-dir="+data)return 9;
    if(Environment.GetEnvironmentVariable("ORCA_STATE_DIR")!=data)return 10;
    if(!Console.IsOutputRedirected||!Console.IsErrorRedirected)return 11;
    if(Environment.GetEnvironmentVariable("ORCA_PAIRING_CODE")!=null)return 12;
    if(Environment.GetEnvironmentVariable("EXPECT_MODE")=="custom"&&
       String.IsNullOrEmpty(Environment.GetEnvironmentVariable("ORCA_TEAMS_TOAST_MODE")))return 13;
    Console.WriteLine("private-sample do not copy");
    for(int i=0;i<2000;i++)Console.Error.WriteLine("libpng warning: private-sample");
    Console.Error.WriteLine("notification failed to show private-sample");
    System.Threading.Thread.Sleep(200);
    return Environment.GetEnvironmentVariable("EARLY_CRASH")=="1"?15:0;
  }
}
"""

def check():
    assert [p.name for p in ROOT.glob('Start-*.exe')]==[NAME]
    assert not list(ROOT.glob('Start-*.cmd'))
    buf=(ROOT/NAME).read_bytes()
    pe=struct.unpack_from('<I',buf,60)[0]
    assert buf[pe:pe+4]==b'PE\0\0' and struct.unpack_from('<H',buf,pe+24+68)[0]==2
    # A resident input method may briefly hold a LocalLow log in the mock profile.
    with tempfile.TemporaryDirectory(prefix='窗口 & test ',dir=LOCAL,ignore_cleanup_errors=True) as tmp:
        base=Path(tmp)
        scripts=base/'scripts'
        scripts.mkdir()
        for file in ('Codex-Path.ps1','Desktop-Guard.ps1'):
            shutil.copyfile(ROOT/'scripts'/file,scripts/file)
        launch=(ROOT/'scripts/Start-Teams.ps1').read_text(encoding='ascii').replace('OrcaTeamsDesktopHandoff','OrcaTeamsQuietTest'+str(os.getpid()))
        # Avoid inspecting user processes, running the real CLI or presenting a dialog.
        launch=launch.replace("$ErrorActionPreference='Stop'", """$ErrorActionPreference='Stop'
function Get-CimInstance {return @()}
function Get-AppxPackage {return @()}
""")
        (scripts/'Start-Teams.ps1').write_text(launch,encoding='ascii')
        src=(ROOT/'scripts/QuietLauncher.cs').read_text(encoding='utf8')
        dialog=next(line for line in src.splitlines() if 'MessageBox.Show(' in line)
        (base/'Gui.cs').write_text(src.replace(dialog,'File.WriteAllText(Path.Combine(Root,"error"),rc.ToString());'), encoding='utf8')
        compile_gui(base/'Gui.cs',base/NAME)
        (base/'Probe.cs').write_text(PROBE,encoding='ascii')
        env=dict(os.environ,TEMP=tmp,TMP=tmp,LOCALAPPDATA=str(base/'stock'),ORCA_PAIRING_CODE='fake')
        sp.run([str(CSC),'/nologo','/target:exe','/out:Probe.exe','Probe.cs'],cwd=tmp,env=env,check=True,creationflags=sp.CREATE_NO_WINDOW)
        local=base/'.local'
        exe=local/'desktop-v025/Orca.exe'
        exe.parent.mkdir(parents=True)
        shutil.copyfile(base/'Probe.exe',exe)
        profile=base/'资料 & data'
        def run(expected,*args,**extra):
            rc=sp.run([str(base/NAME),*args],cwd=base,env=dict(env,**extra),timeout=42).returncode
            assert rc==expected,(rc,expected, [p.read_text() for p in (local/'logs').glob('*.log')])
        run(35)
        assert (base/'error').read_text()=='35'
        for sub in ['profile/bots','home/.orca','Roaming','Local','temp']:
            (profile/sub).mkdir(parents=True)
        (local/'shared-profile.txt').write_text(str(profile),encoding='utf8')
        run(0,EXPECT_MODE='custom',EXPECT=str(profile/'profile'))
        logs=(local/'logs/custom.log').read_text()
        assert 'private-sample' not in logs and str(base) not in logs
        assert 'exit-0' in logs and logs.count('image-profile-warning')==1 and 'notification-blocked' in logs
        stock=base/'stock/Programs/orca/Orca.exe'
        stock.parent.mkdir(parents=True)
        shutil.copyfile(base/'Probe.exe',stock)
        run(0,'--official',EXPECT_MODE='official',EXPECT=str(profile/'profile'))
        run(0,'--official','--check')
        run(37,EXPECT=str(profile/'profile'),EARLY_CRASH='1')
        assert (base/'error').read_text()=='37'
        print('PASS GUI subsystem, no attached console, single Teams entry, filtered output, missing profile, early exit')

        if '--electron' in sys.argv:
            import json, desktop, build
            build.verify_install()
            fixture=local/'electron-check'
            fixture.mkdir()
            desktop.runner(fixture)
            (fixture/'data').mkdir()
            assets=(build.APP/build.RENDER).as_uri()+'/'
            (fixture/'fixture.html').write_text(desktop.PAGE.replace('BASE',json.dumps(assets)),encoding='utf8')
            assert "desktop-v025" in launch
            (scripts/'Start-Teams.ps1').write_text(launch.replace('desktop-v025','electron-check'),encoding='ascii')
            for key in list(env):
                if key.startswith(('ORCA_', 'ELECTRON_')):del env[key]
            env.update(USERPROFILE=tmp,HOME=tmp,APPDATA=tmp)
            run(0)
            result=(fixture/'result.txt').read_text(encoding='utf8')
            assert result.startswith('PASS'),result
            print('Quiet launcher + offline Electron:',result)

if __name__=='__main__':check()
