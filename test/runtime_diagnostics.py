"""Opt-in DNS checks and native PNG decoding. No window, account, or WebRTC call."""
import json,os,sys,tempfile,subprocess as sp
from pathlib import Path
import desktop
from desktop import build

JS=r"""
const {app,session,nativeImage} = require('electron')
const fs=require('node:fs'),path=require('node:path')
const root=process.cwd()
app.setPath('userData',path.join(root,'data'))
app.disableHardwareAcceleration()
app.whenReady().then(async()=>{
 const samples=fs.readdirSync(process.env.TEST_RESOURCES,{recursive:true})
  .filter(name=>name.toLowerCase().endsWith('.png'))
 let empty=0
 for(const name of samples) {
   const image=nativeImage.createFromPath(path.join(process.env.TEST_RESOURCES,name))
   if(image.isEmpty())empty++
 }
 const report={images:samples.length,empty,dns:{}}
 if(process.env.TEST_LOOKUP==='1'){
   for(const host of ['stun.l.google.com','stun1.l.google.com','stun.cloudflare.com']){
     try {report.dns[host]=(await session.defaultSession.resolveHost(host)).endpoints.length>0}
     catch(e){report.dns[host]=false}
   }
 }
 fs.writeFileSync(path.join(root,'probe.json'),JSON.stringify(report))
 app.exit(0)
}).catch(()=>app.exit(1))
"""

def main():
    with tempfile.TemporaryDirectory(dir=build.LOCAL,ignore_cleanup_errors=True) as tmp:
        tmp=Path(tmp)
        desktop.MAIN=JS
        desktop.runner(tmp)
        (tmp/'data').mkdir()
        env={k:v for k,v in os.environ.items() if not k.startswith(('ORCA_', 'ELECTRON_'))}
        env.update({k:str(tmp) for k in ['TEMP','TMP','APPDATA','LOCALAPPDATA','USERPROFILE','HOME']})
        env.update(TEST_RESOURCES=str(build.APP/'resources/app.asar.unpacked'),
                   TEST_LOOKUP='1' if '--dns' in sys.argv else '0')
        run=sp.run([str(tmp/'Orca.exe'),'--disable-background-networking','--mute-audio'],env=env,cwd=tmp,
                   capture_output=True,creationflags=sp.CREATE_NO_WINDOW,timeout=40,check=True)
        report=json.loads((tmp/'probe.json').read_bytes())
        report['icc_warnings']=(run.stdout+run.stderr).count(b'known incorrect sRGB profile')
        print(report)
        assert not report['empty'] and not report['icc_warnings'] and all(report['dns'].values())

if __name__=='__main__':main()
