"""Produce a separate, version-locked desktop from a locally installed Orca.
Rebuild the local ASAR directory alongside the three extended renderer modules.
"""
from pathlib import Path
import json,os,shutil,hashlib,struct,subprocess,sys,re

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'src'
LOCAL = ROOT / '.local'
import archive,notification_policy
BASE = LOCAL / 'desktop'
APP = LOCAL / 'desktop-v024'
ORIGINAL = Path(os.environ['LOCALAPPDATA']) / 'Programs' / 'orca'
BACKUP=LOCAL/'official-update-1.4.318/previous-1.4.310'
if BACKUP.is_dir() and BACKUP.resolve()==BACKUP and hashlib.sha256((BACKUP/'resources/app.asar').read_bytes()).hexdigest()=='8f5bb4ba2229bc9bfa3eebf0443fe58a674c4c1e7f14a1be16b30bac1c792d67':
 ORIGINAL=BACKUP
RENDER = Path('resources/app.asar.unpacked/out/renderer/assets')
MAIN = 'App-B9wldr1J.js'
SIDE = 'SidebarBotsSection-DHg_jQ8c.js'
ROW = 'BotRow-CasUdTWb.js'
HASH = {
 ROW:'0bf69128f8c9110ccc6a8cc53fa5c7f50659b206e7ecdb378578fc2c7d85e24f',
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
 a,b,row=[(ORIGINAL/RENDER/name).read_text(encoding='utf8') for name in [MAIN,SIDE,ROW]]
 for signature in ['function x6(','function jLe(','function jIe(','function C3(','function A3(','function E4(']:
  if a.count(signature)!=1: raise RuntimeError(signature)
 a+='\nimport {i as teamOpenTree} from "./worktree-activation-SmE15t-T.js";\n'
 a+='import {CSt as team_j,dc as team_d,uR as team_m,hR as team_r,pR as team_w,cPt as team_e,mPt as team_h} from "./client-CbSR-CuJ.js";\n'
 a+='export const localTeamApi=(()=>{\n'+module('bridge')+'\n'+module('skills')+'\n'+module('packs')+'\n'+module('package-drop')+'\n'+module('chime')+"""
 const api=makeBridge(()=>K.getState(),jLe,x6,jIe,A3,C3,method=>oc(E4('local'),method,method==='bots.list'?undefined:{}),Lm,teamOpenTree)
 api.teamHome=teamHomePort((method,args)=>oc(E4("local"),method,args),team_h)
 api.drops=teamWindowDrops(window,async files=>(await import("./"""+SIDE+"""")).openTeamsPackage(files))
 api.chime=createChime(window.api?.teamsChime)
 api.pack={teamEncode,teamRead,teamGroups,teamInstall,teamIdentity,teamValidate}
 api.install=kitInstaller(()=>K.getState(),{join:team_j,dir:team_d,mkdir:team_m,read:team_r,write:team_w,missing:team_e,hash:team_h},()=>oc(E4("local"),"bots.list",undefined))
 return api
})();\n"""
 marker='Dt=t[170],Dt}function qc('
 if b.count(marker)!=1:raise RuntimeError('Unknown sidebar')
 b=b.replace(marker,'Dt=t[170],s&&!c?renderTeams(Dt,q,fe,j,m):Dt}function qc(')
 # cn renders both native group and bot rows. Mirror its already formatted age
 # inside the matching sidebar tree, without running a second activity query.
 hook='function cn(e){'
 if row.count(hook)!=1:raise RuntimeError('Unknown native row')
 row=row.replace(hook,hook+'useTeamAge(e);')
 row+="""
export const TeamAgeContext=Dt.createContext(null);
function useTeamAge({hostId,workspaceId,age,windowBadge}){
 const channel=Dt.useContext(TeamAgeContext);
 Dt.useLayoutEffect(()=>channel&&!windowBadge?channel.publish(hostId,workspaceId,age):undefined,
     [channel,hostId,workspaceId,age,windowBadge]);
}
"""
 b+='\nimport {TeamAgeContext} from "./'+ROW+'";\n'
 b+='\nimport {localTeamApi} from "./'+MAIN+'";\n'
 b+='const renderTeams=(()=>{const {teamEncode,teamRead,teamGroups,teamInstall,teamIdentity,teamValidate}=localTeamApi.pack;\n'+'\n'.join(module(n) for n in ['core','ages','pack-panel','panel','adapter'])
 b+='\nconst css='+json.dumps(source('panel.css'))+r'''
 const render=connect(Q,k,localTeamApi,css,{Avatar:ln,GroupFaces:Zr,layoutFaces:Xr,resolveMembers:zt,AgeContext:TeamAgeContext})
 render.drop=async files=>{
  const root=document.createElement("div")
  root.className="ot-detached"
  root.style.cssText="position:fixed;inset:0 auto auto 0;width:1px;height:1px;overflow:hidden"
  document.body.append(root)
  let panel
  const release=()=>{panel?.dispose();root.remove()}
  try{
   panel=mount(root,localTeamApi,css)
   const entries=(await localTeamApi.list()).map(x=>({kind:x.kind,[x.kind]:{...x,hostId:"local"}}))
   panel.render(k.getState(),entries,[])
   panel.modal.addEventListener("close",release,{once:true})
   await panel.openPackage(files)
   if(!panel.modal.open)release()
  }catch(e){release();throw e}
 }
 return render
})();
export const openTeamsPackage=files=>renderTeams.drop(files);
'''
 policy=notification_policy.transform(notification_policy.extract((ORIGINAL/'resources/app.asar').read_bytes()))
 preload=notification_policy.preload(notification_policy.extract((ORIGINAL/'resources/app.asar').read_bytes(),notification_policy.PRELOAD))
 for body in (a,b,row,policy.decode('utf8'),preload.decode('utf8')):
  subprocess.run(['node','--input-type=module','--check'],input=body.encode(),check=True,creationflags=subprocess.CREATE_NO_WINDOW)
 return {MAIN:a.encode(),SIDE:b.encode(),ROW:row.encode()}
def ensure_local():
 if LOCAL.is_symlink() or LOCAL.is_junction() or LOCAL.resolve().parent!=ROOT:raise RuntimeError('Not local')
 LOCAL.mkdir(exist_ok=True)
def packaged(files):
 return {'out/renderer/assets/'+name:body for name,body in files.items()}
def verify_install(folder=APP):
 modules={name:(folder/RENDER/name).read_bytes() for name in (MAIN,SIDE,ROW)}
 data=(folder/'resources/app.asar').read_bytes()
 archive.verify(data,packaged(modules))
 original=notification_policy.extract((ORIGINAL/'resources/app.asar').read_bytes())
 if notification_policy.extract(data)!=notification_policy.transform(original):raise RuntimeError('Notification gate mismatch')
 orig=notification_policy.extract((ORIGINAL/'resources/app.asar').read_bytes(),notification_policy.PRELOAD)
 if notification_policy.extract(data,notification_policy.PRELOAD)!=notification_policy.preload(orig):raise RuntimeError('Chime bridge mismatch')
 return modules
def stage_static(src,dst):
 # The older independent desktop and this one only share unmodified static files.
 source=Path(src)
 relative=source.relative_to(ORIGINAL)
 prior=BASE/relative
 if (relative!=Path('resources/app.asar') and relative not in {RENDER/MAIN,RENDER/SIDE,RENDER/ROW}
     and prior.is_file() and prior.resolve()==prior and prior.stat().st_size==source.stat().st_size):
  def digest(p):
   with p.open('rb') as f:return hashlib.file_digest(f,'sha256').digest()
  if digest(prior)==digest(source):
   os.link(prior,dst)
   return dst
 return shutil.copy2(src,dst)
def assemble():
 ensure_local()
 files=build()
 marker=LOCAL/'desktop-v024.owned'
 source=(ORIGINAL/'resources/app.asar').read_bytes()
 patched=notification_policy.update(source)
 rebuilt=archive.update(patched,packaged(files))
 archive.verify(rebuilt,packaged(files))
 if not APP.exists():
  needed=210 if (BASE/'Orca.exe').is_file() else 1190
  if shutil.disk_usage(LOCAL).free<needed*2**20:raise RuntimeError(f'Need {needed} MiB free on the build volume')
  def ignore(folder,files):
   skip={'node-compile-cache','debug.log','Uninstall Orca.exe','app-update.yml'}
   for n in files:
    f=Path(folder)/n
    if f.is_symlink() or f.is_junction():raise RuntimeError('Unexpected link in installation')
   return set(files)&skip
  shutil.copytree(ORIGINAL,APP,ignore=ignore,copy_function=stage_static)
  marker.write_text('Orca Teams 1.4.310',encoding='ascii')
 if not marker.is_file() or marker.read_text()!='Orca Teams 1.4.310':raise RuntimeError('Not our desktop')
 if APP.resolve()!=APP or (APP/RENDER).resolve()!=(APP/RENDER):raise RuntimeError('Unexpected link')
 meta=APP/'resources/app.asar'
 current=meta.read_bytes()
 if current!=source and current!=archive.update(patched,packaged(verify_install())):raise RuntimeError('Version mismatch')
 for name,body in [*((RENDER/n,b) for n,b in files.items()),(Path('resources/app.asar'),rebuilt)]:
  dst=APP/name
  if dst.is_symlink() or dst.stat().st_nlink!=1 or dst.samefile(ORIGINAL/name):raise RuntimeError('Not an independent file')
  if dst.read_bytes()==body:continue
  tmp=dst.with_suffix('.new')
  with tmp.open('xb') as file:file.write(body)
  tmp.replace(dst)
  if dst.read_bytes()!=body:raise RuntimeError('Write failed')
 if verify_install(APP)!=files:raise RuntimeError('Post-build verification failed')
 checked_assets()
 print('Orca Teams |',version(),'| local desktop ready')
if __name__=='__main__':
 if '--check' in sys.argv:print('Syntax and local build inputs OK',list(build().keys()))
 else:
  assemble()
  import build_quiet
  if build_quiet.CSC.is_file():build_quiet.build()
  else:print('No .NET Framework compiler. CMD launchers remain available.')
