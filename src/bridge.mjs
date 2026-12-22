// Adapt the local Orca 1.4.318 renderer. The assembler verifies the exact input
// digests before combining these functions with the user's own desktop copy.
export function makeBridge(get, create, chat, openGroup, createGroup, refresh, list, folder, tree){
 return {
   async list(){
     const [b,g]=await Promise.all([list('bots.list'),list('bots.groups.list')])
     if(!Array.isArray(b?.bots)||!Array.isArray(g?.groups))throw Error('无法核实本机名单')
     return [...b.bots.map(x=>({kind:'bot',id:x.id,name:x.name})),...g.groups.map(x=>({kind:'group',id:x.id,name:x.name}))]
   },
   create:args=>create('local',args),
   async group(args){
     const {group}=await createGroup({hostId:'local'},'bots.groups.create',args)
     await refresh('local')
     return group
   },
   async open(x,draft){
     if(x.kind==='group')return openGroup(x.raw)
     const ok=await chat(x.raw,draft?{draft}:undefined)
     if(ok===false)throw Error('Orca 未能打开所选会话')
   },
   activate(w){
     if(!(w.type==='tree'?tree:folder)(w.id,{executionHostId:w.host}))throw Error('工作区未打开，请用原生视图检查连接')
   },
   addProject:()=>get().openModal('add-repo',{})
 }
}
