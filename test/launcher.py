"""Check Explorer-style CMD invocation without a pwsh executable on PATH."""
from pathlib import Path
import os,shutil,subprocess as sp,tempfile
root=Path(__file__).resolve().parents[1]
local=root/'.local'
system=Path(os.environ['SystemRoot'])/'System32'
def run(path,*args):
 env=dict(os.environ,PATH=str(system))
 assert not (system/'pwsh.exe').exists()
 env['TEST_EXPECTED']=str(local/'测试 & data')
 # The full command is quoted for cmd /s, including the script path.
 line='"'+str(system/'cmd.exe')+'" /d /s /c ""'+str(path)+'"'+''.join(' "' + str(a)+'"' for a in args)+'"'
 result=sp.run(line,env=env,cwd=local,capture_output=True,stdin=sp.DEVNULL,creationflags=sp.CREATE_NO_WINDOW,timeout=20)
 return result.returncode,(result.stdout+result.stderr).decode('utf8','replace').strip()
if __name__=='__main__':
 local.mkdir(exist_ok=True)
 code,out=run(root/'Start-Teams.cmd','--check')
 assert code==0 and 'OK | executable found' in out,(code,out)
 print('Isolated preflight passed')
 # Exercise normal entry and profile arguments against a stub, never start a GUI.
 with tempfile.TemporaryDirectory(prefix='启动 测试 & ',dir=local) as td:
  sandbox=Path(td)
  (sandbox/'scripts').mkdir()
  stub=sandbox/'scripts/Start-Teams.ps1'
  stub.write_text("""param([switch]$Check,[switch]$UseExisting,[string]$ProfileRoot)
if ($PSVersionTable.PSEdition -ne 'Desktop') {exit 5}
if ($UseExisting) {
 if (-not $Check -or $ProfileRoot -ne $env:TEST_EXPECTED) {exit 4}
 'profile path ok'
} else {'normal path ok'}
""",encoding='ascii')
  cmd=sandbox/'Start-Teams.cmd'
  shutil.copyfile(root/cmd.name,cmd)
  code,out=run(cmd)
  assert code==0 and 'normal path ok' in out,(code,out)
  code,out=run(cmd,'--existing',local/'测试 & data','--check')
  assert code==0 and 'profile path ok' in out,(code,out)
  print('Normal launch dispatch and Unicode profile argument passed')
