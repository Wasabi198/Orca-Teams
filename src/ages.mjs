// Mirror only the short age already computed by the native sidebar.
// No timers, transcript reads, persistent timestamps or cross-window cache.
export function makeAgeChannel(){
 const ages=new Map(),targets=new Map()
 const key=(host,id)=>JSON.stringify([host||'local',id])
 function update(k,value){
   for(const node of targets.get(k)||[])node.textContent=value
 }
 return {
   publish(host,workspaceId,text){
     if(!workspaceId||typeof text!=='string'||!text.trim())return
     const k=key(host,workspaceId),entry={text}
     ages.set(k,entry);update(k,text)
     return ()=>{
       if(ages.get(k)!==entry)return
       ages.delete(k);update(k,'')
     }
   },
   bind(rows){
     targets.clear()
     for(const {member,node} of rows){
       const id=member.workspace?.id||member.raw.folderWorkspaceId
       if(!id)continue
       const k=key(member.host,'folder:'+id)
       if(!targets.has(k))targets.set(k,[])
       targets.get(k).push(node)
       node.textContent=ages.get(k)?.text||''
     }
   }
 }
}
