"""Respect Windows notification policy at the desktop dispatch boundary."""
import hashlib
from pathlib import Path
import archive

MODULE='out/main/chunks/main-lazy-misc-CQF_Bs76.js'
SHA='da6bbf461d202b7320c8422b6cecdd35c337b6b72cb18994ea7e5411f4b0e5cd'
MARK=b'if(!e.isNotificationSupported())return{delivered:!1,reason:`not-supported`};let _=e.reserveNative?.(c)'
# Leave read state, source filters, mobile routing and the existing inbox alone.
POLICY=(b'if(e.platform==="win32"&&process.env.ORCA_TEAMS_TOAST_MODE==="inbox")'
        b'return{delivered:false,reason:"disabled"};')

def extract(data):
    index,buf=archive.decode(data)
    node=archive.entry(index,MODULE)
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
    body=raw.replace(MARK,POLICY+MARK)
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
 env:process.env,core:require("electron").app.getVersion(),version:"0.2.2"})
})();\n"""
    return init+body

def update(data):
    raw=extract(data)
    body=transform(raw)
    index,buf=archive.decode(data)
    node=archive.entry(index,MODULE)
    node.update(offset=str(len(buf)),size=len(body),integrity=archive.metadata(body,node['integrity']['blockSize']))
    result=archive.encode(index)+buf+body
    if extract(result)!=body:raise ValueError('Notification write failed')
    return result
