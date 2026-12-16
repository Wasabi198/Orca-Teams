"""Run the shipped dispatch function against stub delivery, never a real toast."""
from pathlib import Path
import subprocess as sp,sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import build,notification_policy as policy

fixture="""
const assert=require('node:assert/strict')
const T={Ku:x=>x.enabled,Vu:()=>true,Uu:()=>({title:'probe',body:'probe'})},s={}
function probe(mode,platform,enabled,read,expected){
 process.env.ORCA_TEAMS_TOAST_MODE=mode
 let sends=0,tray=0,reserved=0
 const channel=es({
   platform,now:()=>100,readNotificationSettings:()=>({enabled,mutedNotificationSourceIds:[]}),
   wasRead:()=>read,findActiveWindow:()=>null,isWindowVisible:()=>false,
   setTrayAttention:()=>tray++,isNotificationSupported:()=>true,
   reserveNative:()=>{reserved++;return {release(){},isCurrent:()=>true}},
   deliverNative:()=>{sends++;return {delivered:true}}
 })
 const result=channel.dispatch({source:'agent-task-complete',agentState:'done'})
 assert.equal(result.delivered,expected)
 assert.equal(sends,Number(expected))
 assert.equal(reserved,sends)
 assert.equal(tray,read?0:1)
}
probe('inbox','win32',true,false,false)
probe('system','win32',true,false,true)
probe('unknown','win32',true,false,true)
probe('system','win32',false,false,false)
probe('inbox','win32',true,true,false)
probe('inbox','linux',true,false,true)
console.log('PASS 6 policy cases: blocked, allowed, unknown, muted, read, non-Windows')
"""
if __name__=='__main__':
    original=policy.extract((build.ORIGINAL/'resources/app.asar').read_bytes())
    actual=policy.extract((build.APP/'resources/app.asar').read_bytes())
    assert actual==policy.transform(original)
    text=actual.decode('utf8')
    start=text.index('function es(e){let t=new Map,n=new Map')
    stop=text.index('var ts=e.r({startWslMoveStartupInMain',start)
    sp.run(['node','-'],input=(text[start:stop]+fixture).encode('utf8'),
           creationflags=sp.CREATE_NO_WINDOW,check=True)
