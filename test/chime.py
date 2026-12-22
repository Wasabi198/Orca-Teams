"""Run the packaged Teams bridge, isolated and muted, with synthetic IPC."""
import sys, json, tempfile, os, subprocess
from pathlib import Path
import desktop, build, notification_policy as policy

def test():
    build.verify_install()
    data=(build.APP/'resources/app.asar').read_bytes()
    preload=policy.extract(data,policy.PRELOAD).decode()
    fragment=preload.split('updater:Pf,',1)[1].split('docPreview:',1)[0]
    assert fragment.startswith('teamsChime:')
    desktop.MAIN=desktop.MAIN.replace('webPreferences:{','webPreferences:{preload:path.join(root,"fixture-preload.js"),').replace(
      "win.webContents.setAudioMuted(true)", """win.webContents.setAudioMuted(true)
      require('electron').ipcMain.on('test-cue',()=>win.webContents.send('orca-teams:complete',['folder:demo']))""")
    desktop.PAGE=desktop.PAGE.split(" sh.querySelector('button.pack-mode').click()")[0]+r"""
 let count=0
 const start=AudioBufferSourceNode.prototype.start
 AudioBufferSourceNode.prototype.start=function(...args){
   if(this.buffer?.numberOfChannels===1&&this.buffer.length===9840)count++
   return start.apply(this,args)
 }
 const wait=ms=>new Promise(r=>setTimeout(r,ms))
 const cue=()=>window.api.simulate()
 sh.querySelector('.team-chime').click()
 const sound=app.localTeamApi.chime
 if(!sh.querySelector('dialog[open] .sound-actions'))throw Error('sound settings missing')
 if(sh.querySelector('select').value!=='bubble')throw Error('bubble not default')
 for(const id of ['bubble','glass','pop','round','soft','pair']){
   if(!sh.querySelector('select option[value="'+id+'"]'))throw Error('missing preset '+id)
 }
 cue()
 await wait(600)
 if(count!==1)throw Error('background sound count '+count)
 sh.querySelector('.sound-actions .opt').click()
 await wait(150)
 if(count!==2)throw Error('preview failed')
 sh.querySelector('input[type=range]').value='26'
 sh.querySelector('input[type=checkbox]').click()
 sh.querySelector('.sound-actions .action').click()
 await wait(1000)
 cue()
 await wait(250)
 if(count!==2||sound.prefs().volume!==26||sound.prefs().enabled)throw Error('mute or save failed')
 const sample=new Uint8Array(48+4800)
 const dv=new DataView(sample.buffer)
 for(const [at,text] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])sample.set(new TextEncoder().encode(text),at)
 for(const [at,n] of [[4,sample.length-8],[16,16],[24,24000],[28,48000],[40,sample.length-44]])dv.setUint32(at,n,true)
 for(const [at,n] of [[20,1],[22,1],[32,2],[34,16]])dv.setUint16(at,n,true)
 for(let i=44;i<sample.length;i+=2)dv.setInt16(i,Math.sin(i/8)*13000,true)
 const imported=await sound.importClip(new File([sample],'sample.wav'))
 if(!imported.clip||imported.kind!=='custom')throw Error('custom import')
 await sound.play({...sound.prefs(),...imported})
 document.title='PASS hidden Electron IPC + autoplay + preview + persisted mute + custom WAV'
}catch(e){fail(e)}
</script>"""
    with tempfile.TemporaryDirectory(dir=build.LOCAL,ignore_cleanup_errors=True) as folder:
        tmp=Path(folder)
        desktop.runner(tmp)
        (tmp/'fixture-preload.js').write_text('const e=require("electron");e.contextBridge.exposeInMainWorld("api",{'+fragment+
            'simulate:()=>e.ipcRenderer.send("test-cue")})',encoding='utf8')
        base=(build.APP/'resources/app.asar/out/renderer/assets').as_uri()+'/'
        (tmp/'fixture.html').write_text(desktop.PAGE.replace('BASE',json.dumps(base)),encoding='utf8')
        env={k:v for k,v in os.environ.items() if not k.startswith(('ORCA_','ELECTRON_'))}
        for k in ['APPDATA','LOCALAPPDATA','USERPROFILE','HOME','TEMP','TMP']:env[k]=str(tmp)
        (tmp/'data').mkdir()
        subprocess.run([str(tmp/'Orca.exe'),'--user-data-dir='+str(tmp/'data'),'--disable-background-networking','--mute-audio'],
                       cwd=tmp,env=env,creationflags=subprocess.CREATE_NO_WINDOW,timeout=24,capture_output=True)
        report=(tmp/'result.txt').read_text(encoding='utf8')
        print(report)
        assert report.startswith('PASS')
if __name__=='__main__':test()
