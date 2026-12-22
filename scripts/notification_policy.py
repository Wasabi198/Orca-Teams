"""Respect Windows notification policy at the desktop dispatch boundary."""
import hashlib
from pathlib import Path
import archive

MODULE='out/main/chunks/main-lazy-misc-CQF_Bs76.js'
PRELOAD='out/preload/index.js'
SOURCE=Path(__file__).resolve().parents[1]/'src'
SHA='da6bbf461d202b7320c8422b6cecdd35c337b6b72cb18994ea7e5411f4b0e5cd'
MARK=b'if(!e.isNotificationSupported())return{delivered:!1,reason:`not-supported`};let _=e.reserveNative?.(c)'
# Leave read state, source filters, mobile routing and the existing inbox alone.
POLICY=(b'if(e.platform==="win32"&&process.env.ORCA_TEAMS_TOAST_MODE==="inbox")'
        b'return{delivered:false,reason:"disabled"};')

def extract(data,path=MODULE):
    index,buf=archive.decode(data)
    node=archive.entry(index,path)
    if node.get('unpacked') or node['integrity']['algorithm']!='SHA256':
        raise ValueError('Unsupported notification module')
    start=int(node['offset'])
    raw=buf[start:start+node['size']]
    if node['integrity']!=archive.metadata(raw,node['integrity']['blockSize']):
        raise ValueError('Unexpected notification module digest')
    return raw

def transform(raw):
    if hashlib.sha256(raw).hexdigest()!=SHA or raw.count(MARK)!=1:
        raise ValueError('Unsupported notification dispatcher')
    cue=(SOURCE/'chime-main.mjs').read_bytes().replace(b'export function completionCue',b'function completionCue')
    factory=b';return{dispatch:c=>{'
    if raw.count(factory)!=1 or raw.count(MARK)!=1:raise ValueError('Unknown dispatch')
    raw=raw.replace(factory,b';const teamCue=('+cue+b')()'+factory)
    body=raw.replace(MARK,b'if(!u&&e.platform==="win32")teamCue(c,g??orcaTeamsUpdate.mainWindow(),e.now());'+POLICY+MARK)
    # The desktop copy has no electron-updater feed. Keep the original policy
    # callbacks and IPC channels, never invoke its installer or timers.
    hooks={
        b'let r=s.A();if(r&&(s.Ct(': b'return orcaTeamsUpdate.start(this);let r=s.A();if(r&&(s.Ct(',
        b'function Gv(e){$.checkForUpdatesFromMenu(e)}': b'function Gv(e){return orcaTeamsUpdate.check()}',
        b'function Wv(){$.checkForUpdates()}':b'function Wv(){return orcaTeamsUpdate.check(true)}',
        b'function qv(){$.downloadUpdate()}':b'function qv(){return orcaTeamsUpdate.check()}',
        b'function Jv(){return $.quitAndInstall(':b'function Jv(){return orcaTeamsUpdate.check();return $.quitAndInstall(',
        b'getUpdateStatus(){return this.currentStatus}':b'getUpdateStatus(){return {...this.currentStatus,teamsUpdate:orcaTeamsUpdate.status()}}',
        b'applyAutomaticUpdatesSetting(){this.areBackgroundUpdateChecksEnabled()?':b'applyAutomaticUpdatesSetting(){return;this.areBackgroundUpdateChecksEnabled()?'
    }
    for before,after in hooks.items():
        if body.count(before)!=1:raise ValueError('Unknown update hook '+str(before))
        body=body.replace(before,after)
    js=(Path(__file__).resolve().parents[1]/'src/update.mjs').read_bytes().replace(b'export function teamUpdater',b'function teamUpdater')
    init=b"\nconst orcaTeamsUpdate=(()=>{\n"+js+b"""
return teamUpdater({electron:require("electron"),child:require("node:child_process"),path:require("node:path"),
 env:process.env,core:require("electron").app.getVersion(),version:"0.2.3"})
})();\n"""
    return init+body

def preload(raw):
    hook=b'updater:Pf,'
    if hashlib.sha256(raw).hexdigest()!='37c47c282c9ee6c81988e3128425228da6867fe0dc992b90cf03c68ea73f1ef6' or raw.count(hook)!=1:
        raise ValueError('Unknown preload')
    return raw.replace(hook,hook+b'teamsChime:{onComplete:fn=>{e.ipcRenderer.on("orca-teams:complete",(_event,ids)=>fn(ids))}},')

def update(data):
    index,buf=archive.decode(data)
    for path,edit in [(MODULE,transform),(PRELOAD,preload)]:
        body=edit(extract(data,path))
        node=archive.entry(index,path)
        node.update(offset=str(len(buf)),size=len(body),integrity=archive.metadata(body,node['integrity']['blockSize']))
        buf+=body
    return archive.encode(index)+buf
