"""Exercise the renderer without starting Orca or contacting bots."""
import os,sys,json,subprocess as sp,re,tempfile,shutil
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import build
def check():
 build.ensure_local()
 test=Path(__file__).with_suffix('.mjs').read_text(encoding='utf8')
 js='\n'.join(build.module(n) for n in ('core','packs','package-drop','pack-panel','panel','bridge'))
 js+='\n'+re.sub(r'^(?:import .*?$|export )','',test,flags=re.M)
 js+='\nscenario('+json.dumps(build.source('panel.css'))+').then(n=>document.title="PASS-"+n).catch(e=>document.title="FAIL-"+e.message)'
 html="""<!doctype html><html style="color-scheme:dark"><meta charset="utf-8"><title>RUNNING</title><style>
 body{background:#202227;margin:0}#preview{width:286px;height:760px;display:flex;flex-direction:column;padding:5px;box-sizing:border-box}
 </style><div data-sidebar-bots-split><div id="preview"></div></div><script>""" +js+'</script></html>'
 sample=build.LOCAL/'fixture.html'
 sample.write_text(html,encoding='utf8')
 browser=next(x for x in [Path(os.environ['ProgramFiles'])/'Google/Chrome/Application/chrome.exe',Path(os.environ['ProgramFiles(x86)'])/'Microsoft/Edge/Application/msedge.exe'] if x.is_file())
 with tempfile.TemporaryDirectory(dir=build.LOCAL,ignore_cleanup_errors=True) as temp:
  cmd=[str(browser),'--headless=new','--user-data-dir='+temp,'--no-first-run','--disable-background-networking','--no-default-browser-check','--disable-sync','--mute-audio','--disable-gpu','--window-size=296,760','--virtual-time-budget=25000','--run-all-compositor-stages-before-draw','--dump-dom','--screenshot='+str(build.LOCAL/'sidebar.png'),sample.as_uri()]
  r=sp.run(cmd,creationflags=sp.CREATE_NO_WINDOW,capture_output=True,timeout=42)
  title=re.search(r'<title>(.*?)</title>',r.stdout.decode('utf8','replace'))
  print(title[1] if title else 'No output',r.returncode)
  if not title or not title[1].startswith('PASS-'):raise SystemExit(1)
if __name__=='__main__':check()
