"""Produce a separate, version-locked desktop from a locally installed Orca.
Only the two unpacked renderer modules in the private build directory change.
"""
from pathlib import Path
import json,os,shutil,hashlib,struct,subprocess,sys,re

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'src'
LOCAL = ROOT / '.local'
APP = LOCAL / 'desktop'
ORIGINAL = Path(os.environ['LOCALAPPDATA']) / 'Programs' / 'orca'
RENDER = Path('resources/app.asar.unpacked/out/renderer/assets')
MAIN = 'App-B9wldr1J.js'
SIDE = 'SidebarBotsSection-DHg_jQ8c.js'
HASH = {
 MAIN:'2994d9f95ed88f9cae30aca7698e3ff9bbfd2618f3e7679f60990107a899aea7',
 SIDE:'4e002f8251fea2183d72fe2a06108a991b23b1cbb5cc4edb4a61a304362cb002',
 'client-CbSR-CuJ.js':'d6000e7a4d722ee96f1cf1b807fe07225aa6368a704de0ba577c0703153df29c'
}
def version():
 with (ORIGINAL/'resources/app.asar').open('rb') as f:
  h=struct.unpack('<IIII',f.read(16))
  meta=json.loads(f.read(h[3]))['files']['package.json']
  f.seek(8+h[1]+int(meta['offset']))
  return json.loads(f.read(meta['size']))['version']
def checked_assets():
 if version()!='1.4.310':raise RuntimeError('This adapter requires Orca 1.4.310')
 for name,sha in HASH.items():
  if hashlib.sha256((ORIGINAL/RENDER/name).read_bytes()).hexdigest()!=sha:raise RuntimeError('Unknown renderer '+name)
def source(name):
 return (SRC/name).read_text(encoding='utf8')
def module(name):
 return re.sub(r'^(?:import .*?$|export )','',source(name+'.mjs'),flags=re.M)
def build():
 checked_assets()
 a,b=[(ORIGINAL/RENDER/name).read_text(encoding='utf8') for name in [MAIN,SIDE]]
 for signature in ['function x6(','function jLe(','function jIe(','function C3(','function A3(','function E4(']:
  if a.count(signature)!=1: raise RuntimeError(signature)
 a+='\nimport {i as teamOpenTree} from "./worktree-activation-SmE15t-T.js";\n'
 a+='import {CSt as team_j,dc as team_d,uR as team_m,hR as team_r,pR as team_w,cPt as team_e,mPt as team_h} from "./client-CbSR-CuJ.js";\n'
 a+='export const localTeamApi=(()=>{\n'+module('bridge')+'\n'+module('skills')+"""
 const api=makeBridge(()=>K.getState(),jLe,x6,jIe,A3,C3,method=>oc(E4('local'),method,method==='bots.list'?undefined:{}),Lm,teamOpenTree)
 api.install=kitInstaller(()=>K.getState(),{join:team_j,dir:team_d,mkdir:team_m,read:team_r,write:team_w,missing:team_e,hash:team_h},()=>oc(E4("local"),"bots.list",undefined))
 return api
})();\n"""
 marker='Dt=t[170],Dt}function qc('
 if b.count(marker)!=1:raise RuntimeError('Unknown sidebar')
 b=b.replace(marker,'Dt=t[170],s&&!c?renderTeams(Dt,q,fe,j,m):Dt}function qc(')
 b+='\nimport {localTeamApi} from "./'+MAIN+'";\n'
 b+='const renderTeams=(()=>{\n'+'\n'.join(module(n) for n in ['core','panel','adapter'])
 b+='\nreturn connect(Q,k,localTeamApi,'+json.dumps(source('panel.css'))+');})();\n'
 for body in (a,b):
  subprocess.run(['node','--input-type=module','--check'],input=body.encode(),check=True,creationflags=subprocess.CREATE_NO_WINDOW)
 return {MAIN:a.encode(),SIDE:b.encode()}
def ensure_local():
 if LOCAL.is_symlink() or LOCAL.is_junction() or LOCAL.resolve().parent!=ROOT:raise RuntimeError('Not local')
 LOCAL.mkdir(exist_ok=True)
def assemble():
 ensure_local()
 files=build()
 marker=LOCAL/'desktop.owned'
 if not APP.exists():
  if shutil.disk_usage(LOCAL).free<1190*2**20:raise RuntimeError('Need 1190 MiB free on the build volume')
  def ignore(folder,files):
   skip={'node-compile-cache','debug.log','Uninstall Orca.exe','app-update.yml'}
   for n in files:
    f=Path(folder)/n
    if f.is_symlink() or f.is_junction():raise RuntimeError('Unexpected link in installation')
   return set(files)&skip
  shutil.copytree(ORIGINAL,APP,ignore=ignore)
  marker.write_text('Orca Teams 1.4.310',encoding='ascii')
 if not marker.is_file() or marker.read_text()!='Orca Teams 1.4.310':raise RuntimeError('Not our desktop')
 if APP.resolve()!=APP or (APP/RENDER).resolve()!=(APP/RENDER):raise RuntimeError('Unexpected link')
 if (APP/'resources/app.asar').read_bytes()!=(ORIGINAL/'resources/app.asar').read_bytes():raise RuntimeError('Version mismatch')
 for name,body in files.items():
  dst=APP/RENDER/name
  if dst.is_symlink() or dst.stat().st_nlink!=1 or dst.samefile(ORIGINAL/RENDER/name):raise RuntimeError('Not an independent file')
  tmp=dst.with_suffix('.new')
  with tmp.open('xb') as file:file.write(body)
  tmp.replace(dst)
  if dst.read_bytes()!=body:raise RuntimeError('Write failed')
 checked_assets()
 print('Orca Teams |',version(),'| local desktop ready')
if __name__=='__main__':
 if '--check' in sys.argv:print('Syntax and local build inputs OK',list(build().keys()))
 else:assemble()
