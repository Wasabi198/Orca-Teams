import {makeAgeChannel} from './ages.mjs'
import {mount} from './panel.mjs'
import {sid} from './core.mjs'
export function connect(React,store,host,css,{Avatar,GroupFaces,layoutFaces,resolveMembers,AgeContext}){
 // Keep Orca's own avatar components in the light DOM so theme and outfit styles
 // apply. Each placement gets its own slot, including cross-project duplicates.
 class SafeFace extends React.Component {
   state={failed:false}
   static getDerivedStateFromError(){return {failed:true}}
   render(){return this.state.failed?null:this.props.children}
 }
 function Face({record}){
   const {item,slot,bots}=record
   let content
   if(item.kind==='group'){
     if(!bots||!Array.isArray(item.raw.members))return null
     const members=resolveMembers(item.raw,bots)
     if(!members.length)return null
     content=React.createElement(GroupFaces,{faces:layoutFaces(members,m=>m.id),slot:24,className:'size-6'})
   }else content=React.createElement(Avatar,{bot:item.raw,size:'small',className:'size-6'})
   return React.createElement('span',{slot,'aria-hidden':true,style:{display:'block',width:24,height:24,pointerEvents:'none'}},content)
 }
 const layout='[data-sidebar-bots-split][data-teams]{flex:1 1 auto!important;max-height:none!important;height:auto!important;min-height:0!important;overflow:hidden!important;display:flex!important;flex-direction:column!important}[data-sidebar-bots-split][data-teams]>:not(.ot-shell){display:none!important}:has(>[data-sidebar-bots-split][data-teams])>[data-sidebar-projects-list]{display:none!important}.ot-shell{min-height:0;display:flex;flex-direction:column;flex:1}.ot-shell[data-native]{flex:none}'
 function Teams({entries,facts,groupId,activeId,ages}){
   const [faces,setFaces]=React.useState([])
   const ref=React.useRef(null),mountRef=React.useRef(null)
   const repos=store(s=>s.repos), projects=store(s=>s.projects), projectHostSetups=store(s=>s.projectHostSetups)
   const worktreesByRepo=store(s=>s.worktreesByRepo),folderWorkspaces=store(s=>s.folderWorkspaces)
   React.useLayoutEffect(()=>{
     const node=ref.current
     const split=node?.closest('[data-sidebar-bots-split]')
     if(!split||node.parentElement!==split)return
     const style=document.createElement('style')
     style.textContent=layout;document.head.append(style)
     try{mountRef.current=mount(node,host,css,localStorage,setFaces,ages)}catch(e){node.textContent='项目视图未加载 · 已保留原生侧栏';console.error(e)}
     return ()=>{mountRef.current?.dispose();mountRef.current=null;style.remove()}
   },[])
   React.useLayoutEffect(()=>{
     if(!mountRef.current)return
     const selected=entries.find(x=>x.kind==='group'?groupId===x.group.id:!groupId&&activeId==='folder:'+x.bot.folderWorkspaceId)
     const obj=selected?.bot||selected?.group
     try{mountRef.current.render({repos,projects,projectHostSetups,worktreesByRepo,folderWorkspaces},entries,facts,obj&&sid(selected.kind,obj.hostId,obj.id))}
     catch(e){mountRef.current.dispose();mountRef.current=null;console.error(e)}
   },[repos,projects,projectHostSetups,worktreesByRepo,folderWorkspaces,entries,facts,groupId,activeId])
   return React.createElement('div',{ref,className:'ot-shell'},faces.map(record=>
     React.createElement(SafeFace,{key:record.key},React.createElement(Face,{record}))))
 }
 function Linked({original,...props}){
   const [ages]=React.useState(makeAgeChannel)
   return React.createElement(AgeContext.Provider,{value:ages},
     React.createElement(Teams,{...props,ages}),original)
 }
 return (original,entries,facts,groupId,activeId)=>React.createElement(Linked,{original,entries,facts,groupId,activeId})
}
