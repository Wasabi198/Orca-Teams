"""Run actual assembled renderer modules on synthetic host rows in a clean headless browser."""
import sys,json,subprocess as sp,re,tempfile,os,secrets,threading,urllib.parse
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import build
html="""<!doctype html><html class="native-shell" style="color-scheme:dark"><meta charset="utf-8"><title>WAIT</title>
<style>body{background:#212327;margin:0}.size-6{height:24px;width:24px}.size-full{width:100%;height:100%}.relative{position:relative}.absolute{position:absolute}.block{display:block}.flex{display:flex}#pane{height:760px;width:290px;display:flex;flex-direction:column}</style>
<div id="pane"><div id="teams" data-sidebar-bots-split></div><div data-sidebar-projects-list>Legacy projects</div></div>
<script type="module">
const fail=e=>document.title="FAIL "+String(e?.stack||e).slice(0,340)
window.addEventListener('error',e=>fail(e.error||e.message))
try {
 const sb=await import("./SIDEBAR")
 const app=await import("./MAIN")
 const {t:root}=await import("./react-renderer-root-DsgUlLav.js")
 if(!app.localTeamApi?.open)throw Error("No host bridge")
 const {React,store,render}=sb.orcaTeamsCheck
 const entry=(name,id,projectId)=>({kind:'bot',bot:{name,id,hostId:'local',projectId,folderWorkspaceId:id},home:{id}})
 const entries=['秘书','策划','场景','灯光','动画','验收'].map((name,i)=>entry(name,'b'+i,'p1'))
 entries.forEach(({bot},i)=>bot.avatar='mascot:'+['J1','T1','A1','B1','I1','K2'][i])
 entries.unshift({kind:'group',group:{members:entries.map(({bot})=>({botId:bot.id})),name:'小镇制作组',id:'g1',hostId:'local',projectId:'p1'},home:{id:'g1'}})
 entries.push(entry('制片','b7','p2'),entry('录音','b8','p2'),entry('公共助理','b9'))
 const facts=entries.slice(1).map(({bot},i)=>({bot,status:[1,2].includes(i)?'working':'idle',unread:i===4,attention:i===4}))
 const projects=['林间小镇','公路影像','设计工作室'].map((displayName,i)=>({id:'p'+(i+1),displayName,sourceRepoIds:['src'+i]}))
 const repos=projects.map(p=>({id:p.sourceRepoIds[0],displayName:p.displayName}))
 store.setState({projects,repos,worktreesByRepo:{src0:[{id:'w0',displayName:'小镇主工作区'}]},folderWorkspaces:[],projectHostSetups:[]})
 const node=document.querySelector('#teams')
 const view=root(node)
 const paint=items=>view.render(render(React.createElement('div',null,'Legacy bots'),items,facts,null,'folder:b2'))
 paint(entries)
 await new Promise(r=>setTimeout(r,600))
 const sh=node.querySelector('.ot-shell')?.shadowRoot
 if(!sh||!sh.querySelector('article')||!sh.textContent.includes('小镇主工作区'))throw Error('Mount failed: '+node.innerText)
 if(getComputedStyle(document.querySelector('[data-sidebar-projects-list]')).display!=='none')throw Error('Duplicate projects')
 if(sh.querySelectorAll('article').length!==5)throw Error('Expected three projects and two special sections')
 const images=name=>[...sh.querySelector('button[title="'+name+'"] slot').assignedElements()[0].querySelectorAll('img')]
 const portrait=name=>images(name)[0]
 const loaded=img=>img?.complete&&img.naturalWidth>0
 if(!loaded(portrait('秘书'))||!loaded(portrait('策划'))||portrait('秘书').src===portrait('策划').src)throw Error('Different mascots missing')
 if(images('小镇制作组').length<2||!images('小镇制作组').every(loaded))throw Error('Group images missing')
 const old=portrait('秘书').src
 paint(entries.map((e,i)=>i===1?{...e,bot:{...e.bot,avatar:'mascot:I1'}}:e))
 await new Promise(r=>setTimeout(r,700))
 if(!loaded(portrait('秘书'))||portrait('秘书').src===old||images('小镇制作组').some(x=>x.src===old))throw Error('Profile did not update')
 sh.querySelectorAll('article button.folder')[1].click()
 if(sh.querySelectorAll('article')[1].textContent.includes('制片'))throw Error('Fold failure')
 const {oct:Tooltip}=await import("./client-CbSR-CuJ.js")
 const {Ft:Provider}=await import("./space-window-state-BllDpnEI.js")
 const native=document.createElement('div')
 native.setAttribute('data-sidebar-bots-split','');document.body.append(native)
 const nr=root(native)
 nr.render(React.createElement(Tooltip,null,React.createElement(Provider,null,React.createElement(sb.SidebarBotsSection,{reorderable:true,onOpenBot:()=>{}}))))
 await new Promise(r=>setTimeout(r,1000))
 if(!native.querySelector('.ot-shell')?.shadowRoot?.querySelector('.folder')){if(!document.title.startsWith('FAIL'))throw Error('Native component mount error')}
 nr.unmount();native.remove()
 if(!document.title.startsWith('FAIL'))document.title='PASS renderer'
} catch(e){fail(e)}
</script>""".replace('SIDEBAR',build.SIDE).replace('MAIN',build.MAIN)
def check():
 build.ensure_local()
 mod=build.build()
 if build.verify_install()!=mod:raise RuntimeError('desktop archive does not match current source')
 assets=build.APP/build.RENDER
 for nm,raw in mod.items():
  if (assets/nm).read_bytes()!=raw:raise RuntimeError('stale desktop')
 prefix='/'+secrets.token_hex(16)+'/'
 class Handler(BaseHTTPRequestHandler):
  def log_message(self,*args):pass
  def do_GET(self):
   n=self.path.removeprefix(prefix)
   if self.path!=prefix+n or not self.path.startswith(prefix):return self.send_error(404)
   if not n:b=html.encode()
   elif re.fullmatch(r'[\w.-]+\.(?:m?js|svg)',n) and (assets/n).is_file():
    b=(assets/n).read_bytes()
    if n==build.SIDE:b+=b'\nexport const orcaTeamsCheck={React:Q,store:k,render:renderTeams};'
   else:return self.send_error(404)
   self.send_response(200)
   self.send_header('Content-Type','image/svg+xml' if n.endswith('.svg') else 'text/javascript' if n else 'text/html; charset=utf-8')
   self.send_header('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'none'")
   self.send_header('Content-Length',str(len(b)));self.end_headers()
   self.wfile.write(b)
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
 threading.Thread(target=server.serve_forever,daemon=True).start()
 try:
  browser=next(x for x in [Path(os.environ['ProgramFiles'])/'Google/Chrome/Application/chrome.exe',Path(os.environ['ProgramFiles(x86)'])/'Microsoft/Edge/Application/msedge.exe'] if x.is_file())
  with tempfile.TemporaryDirectory(dir=build.LOCAL,ignore_cleanup_errors=True) as tmp:
   args=[str(browser),'--headless=new','--user-data-dir='+tmp,'--disable-background-networking','--no-first-run','--disable-sync','--mute-audio','--disable-gpu','--window-size=290,760','--virtual-time-budget=12000','--dump-dom','--screenshot='+str(build.LOCAL/'renderer.png'),'http://127.0.0.1:'+str(server.server_port)+prefix]
   out=sp.run(args,creationflags=sp.CREATE_NO_WINDOW,capture_output=True,timeout=30)
   title=re.search('<title>(.*?)</title>',out.stdout.decode('utf8','replace'),re.S)
   print(title[1] if title else 'no output')
   if not title or title[1]!='PASS renderer':raise SystemExit(1)
 finally:
  server.shutdown();server.server_close()
if __name__=='__main__':check()
