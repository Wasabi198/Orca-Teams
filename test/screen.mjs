// Browser fixture uses local synthetic identities only.
import { mount } from '../src/panel.mjs'
import { makeBridge } from '../src/bridge.mjs'
import {teamWindowDrops} from '../src/package-drop.mjs'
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
 push('小镇制作组','g','group','p0').members=['r1','r2'].map(botId=>({botId,sessionId:'session-private'}))
 for(const [i,name] of ['秘书','策划','场景','灯光','动画','验收'].entries())push(name,'r'+i,'bot','p0')
 push('制片','extra','bot','p1');push('跨项目助理','chief','bot')
 const local=makeBridge(()=>({openModal:id=>events.push(id)}),
  async(_,arg)=>{events.push(arg);return push(arg.name,'new'+entries.length,'bot',arg.projectId)},
  (b,opts)=>events.push([b.name,opts?.draft]),g=>events.push(g.name),
  async(_,verb,arg)=>{events.push(verb);const group=push(arg.name,'room'+entries.length,'group');group.members=arg.botIds.map(botId=>({botId}));return {group}},
  async()=>{},async()=>({bots:entries.filter(e=>e.bot).map(e=>e.bot),groups:entries.filter(e=>e.group).map(e=>e.group)}),
  ()=>true,w=>events.push(w))
 local.drops=teamWindowDrops(window,()=>{throw Error('unexpected detached panel')})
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
 // Test only in-memory fixtures. Nothing is sent to native chat sessions.
 const homes=new Map()
 const fixture=id=>{
  const bot=entries.find(e=>e.bot?.id===id)?.bot
  if(!homes.has(id)){
   const values=new Map([['SOUL.md','岗位说明'],['MEMORY.md','可复用的经验']])
   homes.set(id,{bot,values,read:async p=>values.get(p),memory:async()=>['MEMORY.md'],
     archives:async()=>[],skills:async()=>['sample'],skill:async()=>({name:'sample',files:[{path:'SKILL.md',text:'# Example'}]}),
     chats:async()=>[{chatId:'first',origin:'home',title:'第一段'}],chat:async()=>({title:'第一段',messages:[{role:'user',text:'公开例子'}]}),
     write:async(p,text)=>values.set(p,text),exists:async p=>values.has(p),lookup:async()=>[]})
  }
  return homes.get(id)
 }
 local.teamHome=async id=>fixture(id)
 const settle=async()=>{await new Promise(r=>setTimeout(r,40))}
 const until=async ready=>{for(let i=0;i<30&&!ready();i++)await settle()}
 const cb=text=>$$('dialog label.ck').find(l=>l.textContent.includes(text))?.querySelector('input')
 const groupClick=async text=>{const g=$$('summary').find(el=>el.textContent.startsWith(text));if(!g)throw Error('Missing section '+text);g.click();await settle()}
 const ck=async text=>{if(!cb(text))throw Error('Missing '+text);cb(text).click();await settle()}
 const change=(sel,value)=>{sel.value=value;sel.dispatchEvent(new Event('change'))}
 await click('管理 工作室');await click('新建 Bot')
 const from=$$('dialog select').at(-1)
 check(from.value===''&&from.selectedOptions[0].text==='无'&&!$('.pack-card'),'default no inheritance')
 change(from,'r2');await settle()
 check(!cb('职责').checked&&!$('.pack-entry textarea'),'nothing inherited by default')
 await groupClick('经验');await ck('MEMORY.md')
 check($('.packet-text').value==='可复用的经验','memory preview')
 change(from,'');await settle()
 check(!$('.pack-card')&&!$('.packet-text'),'reset selection')
 change(from,'r2');await settle()
 await groupClick('技能');await ck('sample')
 await ck('我已核对')
 $('dialog section>label input').value='读者'
 await click('创建 Bot');await settle()
 const made=entries.find(e=>e.bot?.name==='读者')?.bot
 check(made&&made.projectId==='p2'&&fixture(made.id).values.get('skills/sample/SKILL.md')==='# Example','create and skill only '+$('output').textContent)
 check(fixture(made.id).values.get('SOUL.md')==='岗位说明'&&events.at(-1).takingOver===true,'no kickoff')
 await click('完成');render()
 check($$('article')[2].textContent.includes('读者'),'render in target')
 await click('管理 读者');await click('复制 Bot');await settle()
 check($$('dialog select').at(-1).value===made.id&&cb('职责').checked,'right-click preset')
 await click('关闭')
 await click('管理 读者');await click('导出单文件包');await settle()
 await groupClick('聊天记录');await ck('主聊天')
 check($('.pack-person')&&$$('.pack-person').length===1&&!$('.pack-choice'),'only current member visible')
 await click('收起 读者')
 check($('.pack-options').hidden&&cb('主聊天').checked,'collapse keeps selection')
 await click('展开 读者')
 check(!$('.pack-options').hidden&&cb('主聊天').checked,'expand keeps selection')
 await click('新增 Bot')
 check(!$$('.pack-choice').some(b=>b.title==='添加 读者'),'exclude selected')
 const search=$('.pack-picker input')
 search.value='灯光';search.dispatchEvent(new Event('input'))
 check($$('.pack-choice').length===1,'member filter')
 await click('添加 灯光')
 check($$('.pack-person').length===2&&$('.pack-picker').hidden,'add just one')
 await click('收起 灯光')
 check(!$('.pack-options').hidden&&$$('.pack-options')[1].hidden,'independent collapse')
 await click('移除 灯光')
 check($$('.pack-person').length===1&&cb('主聊天').checked,'independent removal')
 await click('生成单文件包');await until(()=>$('dialog h2').textContent.includes('保存'))
 check($('dialog h2').textContent.includes('保存')&&$('dialog pre').textContent.includes('1 段聊天'),'assembled '+$('output').textContent)
 let saved
 window.showSaveFilePicker=async()=>({name:'demo.orcateam',getFile:async()=>saved,createWritable:async()=>({write:async v=>{saved=new File([v],'demo.orcateam')},close:async()=>{}})})
 await click('保存 .orcateam 文件');await settle()
 check(saved?.size>0&&!$('dialog').open,'single package saved')
 const send=async (file,el)=>{
  const transfer=new DataTransfer();transfer.items.add(file)
  el.dispatchEvent(new DragEvent('drop',{bubbles:true,composed:true,dataTransfer:transfer,cancelable:true}))
  await settle()
 }
 await send(saved,$$('article')[1].querySelector('.line'));await until(()=>$('dialog h2').textContent==='安装 Teams 包')
 check($('dialog h2').textContent==='安装 Teams 包'&&$$('dialog select')[1].value==='p1','drop into project')
 check(!cb('存档').checked,'chat opt in')
 await ck('存档')
 $('input[placeholder="新成员名称"]').value='副本'
 await ck('我已核对')
 await click('确认安装');await until(()=>$('dialog h2').textContent==='已完成')
 const clone=entries.find(e=>e.bot?.name==='副本')?.bot
 check(clone&&clone.projectId==='p1'&&[...fixture(clone.id).values.keys()].some(k=>k.startsWith('team-archives/')),'archive install '+$('output').textContent)
 await click('完成');render()
 await click('Teams 包')
 const file=$('input[type=file]'),transfer=new DataTransfer();transfer.items.add(saved)
 file.files=transfer.files;file.dispatchEvent(new Event('change'));await until(()=>$('dialog h2').textContent==='安装 Teams 包')
 check($('dialog h2').textContent==='安装 Teams 包','file chooser')
 await click('关闭')
 const n=entries.length
 await send(new File(['invalid'],'invalid.orcateam'),$('main'))
 await until(()=>$('aside').textContent.includes('损坏'))
 check(entries.length===n&&$('aside').textContent.includes('损坏'),'bad package blocked '+$('aside').textContent)
 const chat=document.createElement('textarea');document.body.append(chat)
 let attachments=0;chat.addEventListener('drop',()=>attachments++)
 await send(new File(['ok'],'notes.txt'),chat)
 check(attachments===1&&!$('dialog').open,'ordinary file left to app')
 await send(saved,chat);await until(()=>$('dialog').open)
 check(attachments===1&&$('dialog h2').textContent==='安装 Teams 包','chat drop intercepted')
 await click('关闭')
 await send(saved,document.body);await until(()=>$('dialog').open)
 check($('dialog').open&&$('dialog h2').textContent==='安装 Teams 包','blank window drop')
 await click('关闭')
 await click('Teams 包');await click('导出 Bot、小组与能力包')
 check(!$('.pack-person')&&!$('.pack-choice'),'no automatic list')
 await click('新增小组');await click('添加 小镇制作组')
 check($$('.pack-person').length===2&&$$('.pack-options').every(v=>v.hidden),'group members start collapsed')
 await click('新增小组');await click('添加 工作室 · 制作组')
 check($$('.pack-group').length===2&&$$('.pack-person').length===4,'multi group')
 await click('关闭')
 await click('管理 小镇制作组');await click('导出小组包')
 check($$('.pack-person').length===2&&$('.pack-group').textContent.includes('小镇制作组'),'direct group export')
 await click('展开 场景');await groupClick('经验');await ck('MEMORY.md')
 await send(saved,chat)
 check(attachments===1&&cb('MEMORY.md').checked&&$('dialog h2').textContent==='导出 Teams 包','no loss of in-progress export')
 await click('生成单文件包');await until(()=>$('dialog h2').textContent.includes('保存'))
 check($('dialog pre').textContent.includes('小镇制作组'),'group summary '+$('output').textContent)
 await click('保存 .orcateam 文件');await settle()
 const pack=JSON.parse(await saved.text())
 check(pack.version===2&&pack.groups[0].members.join(',')==='0,1'&&!JSON.stringify(pack).includes('session-private'),'portable references')
 await send(saved,$$('article')[1].querySelector('.line'));await until(()=>$('dialog h2').textContent==='安装 Teams 包')
 check(!!$('.import-room')&&$('.import-room').textContent.includes('2 位'),'restore group preview')
 const names=$$('input[placeholder="新成员名称"]')
 names[0].value='新策划';names[1].value='新场景'
 await ck('经验 · MEMORY.md');await ck('我已核对')
 const originalCount=entries.length
 await click('确认安装');await settle()
 check(entries.length===originalCount&&$('output').textContent.includes('同名小组'),'preflight conflict before writes')
 $('.import-room input[placeholder]').value='创作一组'
 await click('确认安装');await until(()=>$('dialog h2').textContent==='已完成')
 const group=entries.find(e=>e.group?.name==='创作一组')?.group
 check(group?.members.length===2&&group.members.every(m=>entries.slice(originalCount).some(e=>e.bot?.id===m.botId)),'native group with fresh member ids '+$('output').textContent)
 await click('完成');render()
 check($$('article')[1].textContent.includes('创作一组'),'restored group project')
 chat.remove()
 return count
}
