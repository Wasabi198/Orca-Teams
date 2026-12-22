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
APP = LOCAL / 'desktop-v025'
ORIGINAL = Path(os.environ['LOCALAPPDATA']) / 'Programs' / 'orca'
RENDER = Path('resources/app.asar.unpacked/out/renderer/assets')
MAIN = 'App-BMgtZmvP.js'
SIDE = 'SidebarBotsSectionContent-CZZqUx-5.js'
ROW = 'BotPairedAskNeedRow-BzPwbG31.js'
HASH = {
 'worktree-activation-BV4Q8W33.js':'c85f48ed275dfbf17e08ab003edc9380a21eeb1b8640bdd4de6c8a456ccaa7ca',
 'runtime-file-read-client-C5eRniCC.js':'1a07f2a5c2fc2334f126c153a79dfe897bf9596e2864c37cde528585f9d99ca3',
 'runtime-file-mutation-client-CHSXayTg.js':'de37cfeb32e0b5d1c8822e937ecba1f75332e1d8d9f515ef2eec9bad38dc1234',
 'runtime-directory-read-B9BCSoQj.js':'48a74b2430dfebdfd829ed144fd9e581f3701ea63272bdf84f895e3630c23b63',
 'bot-group-catalog-DF9Y3BkY.js':'d8e51f52e1124f301879cfc783562da76a8641944876c50696c51b2ef4f964f4',
 ROW:'5e7c79a5d07fed0935565773c493da433304dae199a022bc242e58c2f825d821',
 MAIN:'2f899b029571066d48721f0e68b4c44a839891bdd2a98d52e384de406a82e33d',
 SIDE:'3bdf583aedbba2ca8d7d2fbc8773ac911698d472b65937093a04204218609f95',
 'client-B4OL45yn.js':'d9b1503b36cc729d87f83690d3671d30c506c933791d782a02be24faae6af129'
}
def version():
 with (ORIGINAL/'resources/app.asar').open('rb') as f:
  h=struct.unpack('<IIII',f.read(16))
  meta=json.loads(f.read(h[3]))['files']['package.json']
  f.seek(8+h[1]+int(meta['offset']))
  return json.loads(f.read(meta['size']))['version']
def checked_assets():
 if version()!='1.4.318':raise RuntimeError('This adapter requires Orca 1.4.318')
 for name,sha in HASH.items():
  if hashlib.sha256((ORIGINAL/RENDER/name).read_bytes()).hexdigest()!=sha:raise RuntimeError('Unknown renderer '+name)
def source(name):
 return (SRC/name).read_text(encoding='utf8')
def module(name):
 return re.sub(r'^(?:import .*?$|export )','',source(name+'.mjs'),flags=re.M)
def build():
 checked_assets()
 a,b,row=[(ORIGINAL/RENDER/name).read_text(encoding='utf8') for name in [MAIN,SIDE,ROW]]
 for signature in ['function o6(','function Lse(','function A6(','function Q4(']:
  if a.count(signature)!=1: raise RuntimeError(signature)
 a+='\nimport {i as teamOpenTree} from "./worktree-activation-BV4Q8W33.js";\n'
 a+='import {aSt as team_j,yFt as team_e,TFt as team_h} from "./client-B4OL45yn.js";\n'
 a+="""
import {t as team_d} from "./runtime-directory-read-B9BCSoQj.js";
import {n as team_r} from "./runtime-file-read-client-C5eRniCC.js";
import {r as team_m,s as team_w} from "./runtime-file-mutation-client-CHSXayTg.js";
const teamsCatalog=()=>import("./bot-group-catalog-DF9Y3BkY.js");
"""
 a+='export const localTeamApi=(()=>{\n'+module('bridge')+'\n'+module('skills')+'\n'+module('packs')+'\n'+module('package-drop')+'\n'+module('chime')+"""
 const api=makeBridge(()=>q.getState(),Lse,o6,async x=>(await teamsCatalog()).r(x),async(...args)=>(await teamsCatalog()).l(...args),A6,method=>Wo(Q4('local'),method,method==='bots.list'?undefined:{}),vm,teamOpenTree)
 api.teamHome=teamHomePort((method,args)=>Wo(Q4("local"),method,args),team_h)
 api.drops=teamWindowDrops(window,async files=>(await import("./"""+SIDE+"""")).openTeamsPackage(files))
 api.chime=createChime(window.api?.teamsChime)
 api.pack={teamEncode,teamRead,teamGroups,teamInstall,teamIdentity,teamValidate}
 api.install=kitInstaller(()=>q.getState(),{join:team_j,dir:team_d,mkdir:team_m,read:team_r,write:team_w,missing:team_e,hash:team_h},()=>Wo(Q4("local"),"bots.list",undefined))
 return api
})();\n"""
 marker='Pt=t[121],Pt}function Pc('
 if b.count(marker)!=1:raise RuntimeError('Unknown sidebar')
 b=b.replace(marker,'Pt=t[121],ae&&f?renderTeams(Pt,q,be,z,w):Pt}function Pc(')
 # Rr renders both native group and bot rows. Mirror its already formatted age
 # inside the matching sidebar tree, without running a second activity query.
 hook='function Rr(e){'
 if row.count(hook)!=1:raise RuntimeError('Unknown native row')
 row=row.replace(hook,hook+'useTeamAge(e);')
 row+="""
export const TeamAgeContext=Q.createContext(null);
function useTeamAge({hostId,workspaceId,age,windowBadge}){
 const channel=Q.useContext(TeamAgeContext);
 Q.useLayoutEffect(()=>channel&&!windowBadge?channel.publish(hostId,workspaceId,age):undefined,
     [channel,hostId,workspaceId,age,windowBadge]);
}
"""
 b+='\nimport {TeamAgeContext} from "./'+ROW+'";\n'
 b+='\nimport {localTeamApi} from "./'+MAIN+'";\n'
 b+='const renderTeams=(()=>{const {teamEncode,teamRead,teamGroups,teamInstall,teamIdentity,teamValidate}=localTeamApi.pack;\n'+'\n'.join(module(n) for n in ['core','ages','pack-panel','panel','adapter'])
 b+='\nconst css='+json.dumps(source('panel.css'))+r'''
 const render=connect(Z,Ie,localTeamApi,css,{Avatar:er,GroupFaces:Er,layoutFaces:Tr,resolveMembers:Vt,AgeContext:TeamAgeContext})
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
   panel.render(Ie.getState(),entries,[])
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
 deferred=notification_policy.updates(notification_policy.extract((ORIGINAL/'resources/app.asar').read_bytes(),notification_policy.UPDATES))
 for body in (a,b,row,policy.decode('utf8'),preload.decode('utf8'),deferred.decode('utf8')):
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
 origin=notification_policy.extract((ORIGINAL/'resources/app.asar').read_bytes(),notification_policy.UPDATES)
 if notification_policy.extract(data,notification_policy.UPDATES)!=notification_policy.updates(origin):raise RuntimeError('Update integration mismatch')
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
 marker=LOCAL/'desktop-v025.owned'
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
  marker.write_text('Orca Teams 1.4.318',encoding='ascii')
 if not marker.is_file() or marker.read_text()!='Orca Teams 1.4.318':raise RuntimeError('Not our desktop')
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
