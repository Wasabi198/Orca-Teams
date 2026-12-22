"""Exercise the packaged update entry in a windowless Electron main process.
Intercept the native dialog. --online performs only read-only version queries.
"""
import os,sys,tempfile,subprocess
from pathlib import Path
import desktop,build,notification_policy

def run(online):
    body=notification_policy.extract((build.APP/'resources/app.asar').read_bytes(),notification_policy.UPDATES).decode()
    init=body[:body.index('const e=require("./node-rolldown-runtime')]
    start=body.index('function t3(e){')
    entry=body[start:body.index('function n3(){',start)]
    assert 'return orcaTeamsUpdate.check()' in entry and len(entry)<100
    assert 'return orcaTeamsUpdate.start(this)' in body
    setup=r"""
const {app,dialog}=require('electron'),fs=require('fs'),path=require('path')
app.setPath('userData',path.join(process.cwd(),'data'))
app.disableHardwareAcceleration()
app.setVersion('1.4.318')
let seen=''
dialog.showMessageBox=async opts=>{seen=opts.message+'\n'+opts.detail;return {response:opts.cancelId}}
function finish(s){fs.writeFileSync('result.txt',s);app.exit(s.startsWith('PASS')?0:1)}
app.on('uncaughtException',()=>finish('FAIL exception'))
process.on('uncaughtException',()=>finish('FAIL exception'))
setTimeout(()=>finish('FAIL timeout'),60000)
"""
    desktop.MAIN=setup+init+entry+r"""
app.whenReady().then(async()=>{
    orcaTeamsUpdate.start({getEffectiveAutomaticUpdateMode:()=>'off'})
    await t3()
    const mode=orcaTeamsUpdate.status()
    if(!seen.includes('Teams   0.2.5')||seen.includes('ENOENT'))return finish('FAIL '+seen)
    finish('PASS '+mode+' '+seen)
}).catch(()=>finish('FAIL rejected'))
"""
    with tempfile.TemporaryDirectory(dir=build.LOCAL,ignore_cleanup_errors=True) as td:
        tmp=Path(td)
        desktop.runner(tmp)
        (tmp/'data').mkdir()
        env={k:v for k,v in os.environ.items() if not k.startswith(('ORCA_','ELECTRON_'))}
        env.update(ORCA_TEAMS_ROOT=str(build.ROOT),ORCA_TEAMS_PYTHON=sys.executable,
                   ORCA_TEAMS_STOCK=env['LOCALAPPDATA'],APPDATA=td,LOCALAPPDATA=td,TEMP=td,TMP=td)
        if not online:env.update(PATH=os.environ['SystemRoot']+'/System32',HTTPS_PROXY='http://127.0.0.1:1')
        p=subprocess.run([str(tmp/'Orca.exe'),'--user-data-dir='+str(tmp/'data'),'--disable-background-networking','--mute-audio'],
            env=env,cwd=tmp,creationflags=subprocess.CREATE_NO_WINDOW,capture_output=True,timeout=72)
        report=(tmp/'result.txt').read_text(encoding='utf8')
        print(report)
        assert p.returncode==0 and report.startswith('PASS')
        if not online:assert report.startswith('PASS offline')
if __name__=='__main__': run('--online' in sys.argv)
