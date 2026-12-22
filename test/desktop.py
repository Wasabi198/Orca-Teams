"""Test the real file:// ASAR loader in a dedicated offline Electron fixture.
No Orca backend, user accounts, IPC bridges, agents or existing profiles are used.
"""
from pathlib import Path
import tempfile,subprocess,os,sys,json
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import archive,build

MAIN=r"""
const {app,BrowserWindow,session}=require('electron')
const fs=require('node:fs'),path=require('node:path')
const root=process.cwd()
app.setPath('userData',path.join(root,'data'))
app.disableHardwareAcceleration()
app.on('window-all-closed',()=>app.quit())
let win,done=false
function finish(title){
 if(done)return
 done=true
 fs.writeFileSync(path.join(root,'result.txt'),title.slice(0,350))
 app.exit(0)
}
setTimeout(()=>finish('FAIL timeout'),16000)
app.whenReady().then(()=>{
 session.defaultSession.webRequest.onBeforeRequest((d,next)=>next({cancel:!d.url.startsWith('file:')&&!d.url.startsWith('data:')}))
 win=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false,contextIsolation:true,nodeIntegration:false,sandbox:true}})
 win.webContents.setAudioMuted(true)
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 win.webContents.on('page-title-updated',(_,title)=>{if(/^(PASS|FAIL)/.test(title))finish(title)})
 win.webContents.on('render-process-gone',()=>finish('FAIL renderer quit'))
 win.loadFile(path.join(root,'fixture.html')).catch(e=>finish('FAIL '+e.message))
}).catch(e=>finish('FAIL '+e.message))
"""
PAGE="""<!doctype html><meta charset="utf-8"><title>Testing</title>
<div id="layout"><div data-sidebar-bots-split id="root"></div><div data-sidebar-projects-list></div></div>
<script type="module">
const fail=e=>document.title='FAIL '+String(e?.message||e).slice(0,190)
window.addEventListener('error',e=>fail(e.error||e.message))
try{
 const url=BASE
 const app=await import(url+'App-BMgtZmvP.js')
 const sb=await import(url+'SidebarBotsSection-CVV6pzaM.js')
 if(!app.localTeamApi?.teamHome||!app.localTeamApi.pack?.teamEncode) throw Error('Missing transfer bridge')
 const {Tct:Tooltip,wIt:getReact,z:store}=await import(url+'client-B4OL45yn.js')
 const {tt:Provider}=await import(url+'space-window-state-CqgV1v4C.js')
 const {t:root}=await import(url+'react-renderer-root-BEzFyiTP.js')
 const R=getReact(),h=R.createElement
 const repos=[{id:'one',displayName:'Smoke'}]
 store.setState({repos,projects:[{id:'team',displayName:'Smoke',sourceRepoIds:['one']}],projectHostSetups:[],worktreesByRepo:{one:[{id:'ws',displayName:'Test workspace'}]},folderWorkspaces:[]})
 const node=document.querySelector('#root')
 const r=root(node)
 r.render(h(Tooltip,null,h(Provider,null,h(sb.SidebarBotsSection,{reorderable:true,onOpenBot:()=>{}}))))
 await new Promise(resolve=>setTimeout(resolve,900))
 const sh=node.querySelector('.ot-shell')?.shadowRoot
 if(!sh?.querySelector('article')||!sh.textContent.includes('Test workspace'))throw Error('Native project list not mounted')
 sh.querySelector('button.pack-mode').click()
 if(!sh.querySelector('.dropzone')||!sh.querySelector('dialog').open)throw Error('Package dialog absent')
 sh.querySelector('.exit').click()
 sh.querySelector('.more').click()
 const create=[...sh.querySelectorAll('dialog button')].find(el=>el.textContent==='新建 Bot')
 if(!create)throw Error('Creation action absent')
 create.click()
 if(sh.querySelectorAll('dialog select')[1]?.value!=='')throw Error('Inheritance not opt-in')
 sh.querySelector('.exit').click()
 const sample={name:'Sample',bot:{},memory:[],skills:[],chats:[]}
 const bytes=await app.localTeamApi.pack.teamEncode([sample,{...sample,name:'Other'}],[{name:'Demo',members:[0,1]}])
 const transfer=new DataTransfer()
 transfer.items.add(new File([bytes],'test.orcateam'))
 const emit=()=>document.body.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,composed:true,dataTransfer:transfer}))
 const waitFor=async f=>{for(let i=0;i<50&&!f();i++)await new Promise(resolve=>setTimeout(resolve,25));return f()}
 if(emit()||!await waitFor(()=>sh.querySelector('dialog[open] .import-room')))throw Error('Window package missed')
 sh.querySelector('.exit').click()
 await new Promise(resolve=>setTimeout(resolve,50))
 const priorList=app.localTeamApi.list
 app.localTeamApi.list=async()=>[]
 node.style.setProperty('display','none','important')
 if(emit())throw Error('Fallback missed')
 const alt=await waitFor(()=>document.querySelector('.ot-detached')?.shadowRoot?.querySelector('dialog[open] .import-room'))
 if(!alt)throw Error('No preview with hidden sidebar')
 alt.getRootNode().querySelector('.exit').click()
 if(!await waitFor(()=>!document.querySelector('.ot-detached')))throw Error('Fallback not released')
 app.localTeamApi.list=priorList
 node.style.display=''
 const b=sh.querySelector('button.folder')
 b.click()
 if(sh.querySelector('.workspace'))throw Error('Collapse failed')
 sh.querySelector('button.folder').click()
 if(!sh.querySelector('.workspace'))throw Error('Expand failed')
 sh.querySelector('.mode').click()
 if(node.hasAttribute('data-teams'))throw Error('Restore failed')
 sh.querySelector('.mode').click()
 if(!node.hasAttribute('data-teams'))throw Error('Return failed')
 const badge=document.createElement('div')
 document.body.append(badge)
 root(badge).render(h((await import(url+'BotAvatar-RL6zlaeI.js')).t,{bot:{name:'Test',id:'mock',hostId:'local',avatar:'mascot:J1'}}))
 await new Promise(resolve=>setTimeout(resolve,650))
 const image=badge.querySelector('img')
 if(!image?.complete||!image.naturalWidth)throw Error('Native ASAR mascot failed to load')
 document.title='PASS native ASAR, window/group drop, hidden sidebar, opt-in, workspace, fold, expand, view switch, mascot'
}catch(e){fail(e)}
</script>"""
def runner(tmp):
 # Use only the Electron runtime files. The fixture package has its own entry point.
 for f in build.APP.iterdir():
  if f.is_file() and f.suffix.lower() in {'.dll','.pak','.bin','.dat','.exe','.json'}:
   os.link(f,tmp/f.name)
 (tmp/'locales').mkdir()
 for f in (build.APP/'locales').glob('*.pak'):os.link(f,tmp/'locales'/f.name)
 r=tmp/'resources';r.mkdir()
 files={};buf=bytearray()
 for k,v in [('package.json','{"name":"teams-render-check","version":"0.0.1","main":"check.js"}'),('check.js',MAIN)]:
  b=v.encode()
  files[k]={'size':len(b),'offset':str(len(buf)),'integrity':archive.metadata(b,4194304)}
  buf.extend(b)
 (r/'app.asar').write_bytes(archive.encode({'files':files})+buf)
def run(package):
 build.ensure_local()
 with tempfile.TemporaryDirectory(dir=build.LOCAL,ignore_cleanup_errors=True) as tmp:
  tmp=Path(tmp).resolve()
  if tmp.parent!=build.LOCAL.resolve():raise ValueError('Wrong test location')
  runner(tmp)
  base=(package/'resources/app.asar/out/renderer/assets').as_uri()+'/'
  (tmp/'fixture.html').write_text(PAGE.replace('BASE',json.dumps(base)),encoding='utf8')
  env=os.environ.copy()
  for key in list(env):
   if key.startswith(('ORCA_','ELECTRON_')):del env[key]
  for key in ['APPDATA','LOCALAPPDATA','USERPROFILE','HOME','TEMP','TMP']:
   env[key]=str(tmp)
  (tmp/'data').mkdir()
  p=subprocess.run([str(tmp/'Orca.exe'),'--user-data-dir='+str(tmp/'data'),'--disable-background-networking','--mute-audio'],env=env,creationflags=subprocess.CREATE_NO_WINDOW,cwd=tmp,timeout=23,capture_output=True)
  out=tmp/'result.txt'
  result=out.read_text(encoding='utf8') if out.exists() else 'No result '+str(p.returncode)
  print(package.name,result)
  return result
if __name__=='__main__':
 if '--compare' in sys.argv and (build.BASE/'resources/app.asar').exists():run(build.BASE)
 build.verify_install()
 if not run(build.APP).startswith('PASS'):raise SystemExit(1)
