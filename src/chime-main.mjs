export function completionCue(){
 const seen=new Map()
 return (event,win,now)=>{
   if(event.source!=='agent-task-complete'||event.agentState!=='done'||
     (event.agentTurnOutcome!==undefined&&event.agentTurnOutcome!=='success'))return
   try{
     const target=win?.webContents
     if(!target||target.isDestroyed()||target.isCrashed())return
     const id=event.notificationId
     if(id&&seen.has(id)&&now-seen.get(id)<600000)return
     const ids=[event.worktreeId,event.structuredOrigin?.scope?.workspaceId].filter(x=>typeof x==='string')
     target.send('orca-teams:complete',ids)
     if(id){
       if(seen.size>=512)seen.delete(seen.keys().next().value)
       seen.set(id,now)
     }
   }catch{} // A closing window cannot interfere with tray or notification delivery.
 }
}
