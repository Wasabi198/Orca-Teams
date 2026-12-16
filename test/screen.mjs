// Browser fixture uses local synthetic identities only.
import { mount } from '../src/panel.mjs'
import { makeBridge } from '../src/bridge.mjs'
import { sid } from '../src/core.mjs'
export async function scenario(css){
 const s={projects:[],repos:[],worktreesByRepo:{},folderWorkspaces:[]}
 const entries=[],facts=[],events=[]
 function push(name,id,kind,projectId){
   const raw={id,hostId:'local',name,projectId,folderWorkspaceId:id}
   entries.push({kind,[kind]:raw,home:{id}})
   if(kind==='bot')facts.push({bot:raw,status:['r1','r3'].includes(id)?'working':'idle',unread:id==='r5',attention:id==='r5'})
   return raw
 }
 const rows=['林间小镇','公路影像','工作室']
 for(const [i,label] of rows.entries()){
   const id='p'+i
   s.projects.push({id,displayName:label,sourceRepoIds:[id]})
   s.repos.push({id,path:'D:/demo/'+label})
   s.worktreesByRepo[id]=[{id:'w'+i,displayName:label+' · 主工作区'}]
 }
 push('小镇制作组','g','group','p0')
 for(const [i,name] of ['秘书','策划','场景','灯光','动画','验收'].entries())push(name,'r'+i,'bot','p0')
 push('制片','extra','bot','p1');push('跨项目助理','chief','bot')
 const local=makeBridge(()=>({openModal:id=>events.push(id)}),
  async(_,arg)=>{events.push(arg);return push(arg.name,'new'+entries.length,'bot',arg.projectId)},
  (b,opts)=>events.push([b.name,opts?.draft]),g=>events.push(g.name),
  async(_,verb,arg)=>{events.push(verb);return {group:push(arg.name,'newroom','group')}},
  async()=>{},async()=>({bots:entries.filter(e=>e.bot).map(e=>e.bot),groups:entries.filter(e=>e.group).map(e=>e.group)}),
  ()=>true,w=>events.push(w))
 const store=new Map(), storage={setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)}
 const node=document.querySelector('#preview')
 let view=mount(node,local,css,storage)
 function render(){view.render(s,entries,facts,sid('bot','local','r2'))}
 render()
 let count=0
 const check=(ok,label)=>{if(!ok)throw Error(label);count++}
 const $=s=>node.shadowRoot.querySelector(s)
 const $$=s=>Array.from(node.shadowRoot.querySelectorAll(s))
 const click=async l=>{const b=$$('button').find(x=>x.title===l||x.textContent===l);if(!b)throw Error('Missing button '+l);b.click();await new Promise(r=>setTimeout(r,12))}
 check($$('article').length===5,'rows')
 await click('小镇制作组');check(events.pop()==='小镇制作组','group')
 await click('策划');check(events.pop()[0]==='策划','home')
 await click('工作区 林间小镇 · 主工作区');check(events.pop()==='w0','tree')
 await click('林间小镇')
 view.dispose();view=mount(node,local,css,storage);render()
 check(!$('article').querySelector('.row'),'persist fold')
 const find=$('.find')
 find.value='策划';find.dispatchEvent(new Event('input'))
 check($$('.row').length===1,'filter')
 find.value='';find.dispatchEvent(new Event('input'));await click('林间小镇')
 const drag=async (n,to,share)=>{
   const dataTransfer=new DataTransfer()
   $$('.entry')[n].dispatchEvent(new DragEvent('dragstart',{dataTransfer,bubbles:true}))
   $$('article .folder')[to].parentElement.dispatchEvent(new DragEvent('drop',{dataTransfer,ctrlKey:share,bubbles:true,cancelable:true}))
 }
 await drag(2,1,true);check($$('button[title="策划"]').length===3,'share')
 await click('管理 策划')
 check($$('input[type=checkbox]:checked').length===2,'shared projects')
 await click('关闭')
 await drag(3,1,false)
 check($$('article')[1].textContent.includes('场景')&&!$('article').textContent.includes('场景'),'move')
 await click('管理 公路影像')
 const sec=$$('dialog select').at(-1);sec.selectedIndex=1;sec.dispatchEvent(new Event('change'))
 await click('关闭')
 await click('跨项目汇总与交接')
 const manager=$('dialog select'); manager.value=sid('bot','local','chief');manager.dispatchEvent(new Event('change'))
 check($$('dialog select').at(-1).options.length===2,'manager')
 const recipient=$$('dialog select').at(-1);recipient.selectedIndex=1
 $('textarea').value='请检查镜头'
 await click('预览交接')
 check($('textarea').value.includes('公路影像')&&!$('textarea').value.includes('林间小镇'),'no other project')
 await click('打开对话并填入草稿');check(events.pop()[1].includes('请检查镜头'),'draft')
 await click('管理 工作室');await click('从模板建组')
 $('textarea').value='秘书 | 汇总进度\n美术 | 设计环境'
 $$('dialog input')[1].value='工作室两人组'
 await click('同名模板会更新')
 check($('dialog select').options.length===2,'template')
 await click('预览名单');await click('确认创建或续建')
 render()
 check(events.filter(x=>x.projectId==='p2').length===2,'created')
 check($$('article')[2].textContent.includes('工作室 · 制作组'),'room receipt')
 await click('切换侧栏视图');check(node.hasAttribute('data-native'),'back')
 await click('切换侧栏视图');check(!node.hasAttribute('data-native'),'native')
 await click('工作室');await click('公路影像');await click('公共助手')
 await click('管理 林间小镇');await click('批量归类已有团队')
 const filter=$('dialog input');filter.value='制片';filter.dispatchEvent(new Event('input'))
 await click('勾选筛选结果')
 check($$('dialog input[type=checkbox]:checked').length===1,'filtered batch')
 await click('批量移入')
 check($('article').textContent.includes('制片'),'batch')
 check(!$('article').querySelector('input'),'no inputs')
 return count
}
