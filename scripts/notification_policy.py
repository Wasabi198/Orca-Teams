"""Respect Windows notification policy at the desktop dispatch boundary."""
import hashlib
from pathlib import Path
import archive

MODULE='out/main/chunks/main-lazy-misc-CuhJzkpu.js'
PRELOAD='out/preload/index.js'
SOURCE=Path(__file__).resolve().parents[1]/'src'
SHA='0fabf4a03ac42857135fdfb659ebe05dc964431ab08ad77572d40dce4738b42d'
MARK=b'if(!e.isNotificationSupported())return{delivered:!1,reason:`not-supported`};let g=e.reserveNative?.(s)'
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
    factory=b';return{dispatch:s=>{'
    if raw.count(factory)!=1 or raw.count(MARK)!=1:raise ValueError('Unknown dispatch')
    raw=raw.replace(factory,b';const teamCue=('+cue+b')()'+factory)
    body=raw.replace(MARK,b'if(!l&&e.platform==="win32")teamCue(s,h??globalThis.orcaTeamsUpdate?.mainWindow(),e.now());'+POLICY+MARK)
    return body

UPDATES='out/main/chunks/main-lazy-deferred-4NPHR6IP.js'
def updates(raw):
    if hashlib.sha256(raw).hexdigest()!='955df325a710f4cd6a8d56b0db1cefd35064195698f10c612d83434124df8aae':
        raise ValueError('Unknown update module')
    body=raw
    # The desktop copy has no electron-updater feed. Keep the original policy
    # callbacks and IPC channels, never invoke its installer or timers.
    hooks={
        b'let n=s.On();if(n&&(s.X(': b'return orcaTeamsUpdate.start(this);let n=s.On();if(n&&(s.X(',
        b'function t3(e){$.checkForUpdatesFromMenu(e)}': b'function t3(e){return orcaTeamsUpdate.check()}',
        b'function e3(){$.checkForUpdates()}':b'function e3(){return orcaTeamsUpdate.check(true)}',
        b'function r3(){$.downloadUpdate()}':b'function r3(){return orcaTeamsUpdate.check()}',
        b'function i3(){return $.quitAndInstall(':b'function i3(){return orcaTeamsUpdate.check();return $.quitAndInstall(',
        b'getUpdateStatus(){return this.currentStatus}':b'getUpdateStatus(){return {...this.currentStatus,teamsUpdate:orcaTeamsUpdate.status()}}',
        b'applyAutomaticUpdatesSetting(){this.areBackgroundUpdateChecksEnabled()?':b'applyAutomaticUpdatesSetting(){return;this.areBackgroundUpdateChecksEnabled()?'
    }
    for before,after in hooks.items():
        if body.count(before)!=1:raise ValueError('Unknown update hook '+str(before))
        body=body.replace(before,after)
    js=(Path(__file__).resolve().parents[1]/'src/update.mjs').read_bytes().replace(b'export function teamUpdater',b'function teamUpdater')
    init=b"\nconst orcaTeamsUpdate=globalThis.orcaTeamsUpdate=(()=>{\n"+js+b"""
return teamUpdater({electron:require("electron"),child:require("node:child_process"),path:require("node:path"),
 env:process.env,core:require("electron").app.getVersion(),version:"0.2.5"})
})();\n"""
    return init+body

def preload(raw):
    hook=b'updater:ra,'
    if hashlib.sha256(raw).hexdigest()!='7022c21931a23978742e6aea0229c401b3e92d0100b105adb7ee42dc73676ce1' or raw.count(hook)!=1:
        raise ValueError('Unknown preload')
    return raw.replace(hook,hook+b'teamsChime:{onComplete:fn=>{e.ipcRenderer.on("orca-teams:complete",(_event,ids)=>fn(ids))}},')

def update(data):
    index,buf=archive.decode(data)
    for path,edit in [(MODULE,transform),(UPDATES,updates),(PRELOAD,preload)]:
        body=edit(extract(data,path))
        node=archive.entry(index,path)
        node.update(offset=str(len(buf)),size=len(body),integrity=archive.metadata(body,node['integrity']['blockSize']))
        buf+=body
    return archive.encode(index)+buf
