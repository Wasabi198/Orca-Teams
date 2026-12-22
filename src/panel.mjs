import {TEAM_KEY, director, COMMON, LOOSE, sid, loadState, catalog, locate, assign, orderBefore, groups, rolesFromText, digest, provision, payload} from './core.mjs'

import {teamPanel} from './pack-panel.mjs'
export function mount(root, host, css, storage=localStorage,showFaces=null,ages=null){
 const sh=root.shadowRoot||root.attachShadow({mode:'open'})
 const el=(tag,cl='',text='')=>{const e=document.createElement(tag);e.className=cl;e.textContent=text;return e}
 const style=el('style','',css),header=el('header'),body=el('main'),foot=el('footer'),notice=el('aside')
 const modal=el('dialog'), title=el('h2'), content=el('section'),msg=el('output')
 const find=el('input','find')
 find.type='search';find.placeholder='搜索项目、群聊、成员';find.setAttribute('aria-label','搜索')
 let data={projects:[],members:[]},t=loadState(storage.getItem(TEAM_KEY)),native=false,locked=false,active=null
 function notify(text){
   const x=modal.open?msg:notice;x.textContent=text
   if(x===notice){clearTimeout(notify.timer);notify.timer=setTimeout(()=>{notice.textContent=''},5000)}
 }
 function call(fn){return async evt=>{try{await fn(evt)}catch(e){notify(e.message||'操作未完成')}}}
 function btn(label,desc,on,cl=''){
   const b=el('button',cl,label);b.type='button';b.title=desc;b.setAttribute('aria-label',desc)
   b.onclick=call(on);return b
 }
 function save(next){
   storage.setItem(TEAM_KEY,JSON.stringify(next));t=next;paint()
 }
 function close(){if(!locked)modal.close()}
 function dialog(name){
   if(locked)return false
   modal.scrollTop=0;modal.classList.remove('wide');title.textContent=name;msg.textContent='';content.replaceChildren()
   if(!modal.open)modal.showModal()
   return true
 }
 const add=(...kids)=>content.append(...kids)
 const tip=text=>el('p','tip',text)
 const action=(label,fn)=>btn(label,label,fn,'action')
 function field(name,value='',tag='input'){
   const l=el('label','',name),input=el(tag);input.value=value;l.append(input);add(l);return input
 }
 function select(name,items,current){
   const s=field(name,'','select')
   for(const [id,label] of items)s.add(new Option(label,id))
   if(current!==undefined)s.value=current
   return s
 }
 function aliasName(p){
   dialog('项目显示名称')
   const input=field('只改变本机侧栏，留空恢复原名',p.name)
   add(action('保存',()=>{save({...t,aliases:{...t.aliases,[p.key]:input.value.trim()}});close()}))
 }
 const rows=()=>groups(data,t)
 function soundOptions(){
   if(!dialog('任务完成提示音'))return
   const audio=host.chime,draft=audio.prefs()
   const on=el('label','ck','成功完成任务时播放'),enabled=el('input')
   enabled.type='checkbox';enabled.checked=draft.enabled;on.prepend(enabled)
   add(on,tip('只在本机播放。沿用 Orca 的通知来源、专注和静音规则，不需要打开 Windows 通知。'))
   const items=[['bubble','清脆气泡'],['glass','玻璃轻叮'],['pop','短促泡泡'],['round','圆润气泡（旧版）'],['soft','柔和水滴'],['pair','双气泡']]
   if(draft.clip)items.push(['custom',draft.label||'我的声音'])
   const kind=select('声音',items,draft.kind)
   const upload=el('input')
   upload.type='file';upload.accept='.wav,.mp3,.ogg,.m4a';upload.hidden=true
   const pick=btn('选择本机音频','上传本机音频，最长 4 秒，最大 1 MB',()=>upload.click(),'opt')
   const clear=btn('移除自定义音频','保存后移除本机副本',()=>{
     kind.querySelector('option[value="custom"]')?.remove()
     kind.value='bubble';draft.clip='';draft.label='';clear.hidden=true
   },'opt')
   clear.hidden=!draft.clip
   add(upload,pick,clear,tip('支持 WAV、MP3、OGG、M4A，最长 4 秒，最大 1 MB。'))
   const level=el('label','sound-level'),volume=el('input'),value=el('span')
   volume.type='range';volume.min=0;volume.max=100;volume.value=draft.volume
   volume.setAttribute('aria-label','提示音音量')
   volume.oninput=()=>value.textContent=volume.value+'%'
   volume.oninput()
   level.append('音量',volume,value)
   const read=()=>({enabled:enabled.checked,kind:kind.value,volume:Number(volume.value),clip:draft.clip,label:draft.label})
   const preview=btn('试听','试听提示音',async()=>{
     if(!Number(volume.value))return notify('音量为零，请先调高音量。')
     await audio.play(read())
   },'opt')
   const apply=action('保存',()=>{audio.save(read());close();notify('提示音设置已保存')})
   const line=el('div','sound-actions');line.append(preview,apply)
   add(level,line)
   modal.addEventListener('close',()=>audio.stop(),{once:true})
   upload.onchange=call(async()=>{
     const file=upload.files[0]
     if(!file)return
     upload.value=''
     apply.disabled=preview.disabled=pick.disabled=true
     try{
       const imported=await audio.importClip(file)
       if(!kind.isConnected)return
       Object.assign(draft,imported)
       kind.querySelector('option[value="custom"]')?.remove()
       kind.add(new Option(draft.label,'custom'));kind.value='custom'
       clear.hidden=false;msg.textContent=''
     }finally{apply.disabled=preview.disabled=pick.disabled=false}
   })
 }
 const member=key=>data.members.find(x=>x.key===key)
 const packs=teamPanel({host,el,btn,add,tip,action,field,select,modal,msg,call,close,exclusive,notify,rows,members:()=>data.members,
   dialog:name=>{if(!dialog(name))return false;modal.classList.add('wide');return true},
   place:(id,p,kind='bot')=>{const next=assign(t,{key:sid(kind,'local',id)},p.key)
    save({...next,collapsed:{...next.collapsed,[p.key]:false}})}
 })
 function move(x){
   dialog(x.name+' · 管理归属')
   if(host.chime&&x.raw.folderWorkspaceId){
     const key='folder:'+x.raw.folderWorkspaceId
     const status=host.chime.prefs().muted.includes(key)
     add(btn(status?'恢复完成提示音':'静音此成员的完成提示音','只影响这个工作区的气泡音',()=>{
       const muted=new Set(host.chime.prefs().muted)
       if(status)muted.delete(key);else muted.add(key)
       host.chime.save({muted:[...muted]});close();notify(status?'已恢复提示音':'已静音')
     },'opt'))
   }
   add(tip('分类只调整显示。共享保留同一份聊天和记忆。只在选中项目工作，请用模板创建专属成员。'))
   if(x.kind==='bot'&&x.host==='local'){
    const p=rows().find(y=>y.id===x.raw.projectId)
    add(action('复制 Bot',()=>packs.create(p,x)),btn('导出单文件包','导出单文件包',()=>packs.exportBots(x),'opt'),
        btn('查看聊天存档','查看聊天存档',()=>packs.archives(x),'opt'))
   }
   if(x.kind==='group'&&x.host==='local')add(action('导出小组包',()=>packs.exportBots(x)))
   const options=rows().filter(p=>p.key!==LOOSE)
   const selected=locate(x,t)
   const checks=options.map(p=>{
     const l=el('label','ck',p.name),cb=el('input');cb.type='checkbox';cb.checked=selected.includes(p.key);l.prepend(cb);add(l);return [p.key,cb]
   })
   add(action('应用分类',()=>{
     const list=checks.filter(([,x])=>x.checked).map(([k])=>k)
     let next=t
     for(const k of list) next=assign(next,x,k,'share')
     for(const k of selected)if(!list.includes(k))next=assign(next,x,k,'remove')
     if(!list.length)next=assign(next,x,LOOSE)
     save(next);close()
   }))
 }
 function batch(p){
   dialog('批量归类 · '+p.name)
   add(tip('勾选团队成员及群聊。只保存侧栏归属，不移动聊天、记忆或工作目录。'))
   const filter=field('按名称筛选','')
   const choices=[]
   add(btn('勾选筛选结果','勾选筛选结果',()=>{for(const [l,c] of choices)if(!l.hidden)c.checked=true},'opt'))
   for(const x of data.members.filter(x=>!locate(x,t).includes(p.key))){
     const l=el('label','ck',(x.kind==='group'?'群聊 · ':'')+x.name+' · '+x.host+' · '+x.id.slice(-5))
     const cb=el('input');cb.type='checkbox';l.prepend(cb);add(l);choices.push([l,cb,x])
   }
   filter.oninput=()=>{for(const [l,,x] of choices)l.hidden=!x.name.toLowerCase().includes(filter.value.trim().toLowerCase())}
   function apply(mode){
     const selected=choices.filter(([,c])=>c.checked)
     if(!selected.length)throw Error('请至少勾选一项')
     save(selected.reduce((state,[,,x])=>assign(state,x,p.key,mode),t))
     close();notify('已更新 '+selected.length+' 项')
   }
   add(action('批量移入',()=>apply('move')),btn('保留原归属并共享','批量共享',()=>apply('share'),'opt'))
 }
 function settings(p){
   dialog(p.name+' · 项目管理')
   if(p.host==='local'&&p.sources.some(x=>x.host==='local')){
    add(action('新建 Bot',()=>packs.create(p)),btn('导入或导出 Teams 包','导入或导出 Teams 包',()=>packs.packages(p),'opt'))
   }
   const candidates=data.members.filter(x=>!(locate(x,t).includes(p.key))).map(x=>[x.key,x.name+' · '+x.host+' · '+x.id.slice(-5)])
   if(candidates.length){
     add(btn('批量归类已有团队','批量归类已有团队',()=>batch(p),'opt'))
     const sel=select('已有成员或群聊',candidates)
     add(action('移入此项目',()=>{save(assign(t,member(sel.value),p.key));close()}),
         btn('共享到这里','共享到这里',()=>{save(assign(t,member(sel.value),p.key,'share'));close()},'opt'))
   }
   const sec=select('项目秘书',[['','未指定'],...p.all.filter(x=>x.kind==='bot').map(x=>[x.key,x.name+' · '+x.id.slice(-5)])],t.secretaries[p.key]||'')
   sec.onchange=call(()=>save({...t,secretaries:{...t.secretaries,[p.key]:sec.value}}))
   add(btn('从模板建组','从模板建组',()=>templates(p),'opt'),btn('编辑显示名','编辑显示名',()=>aliasName(p),'opt'),tip('项目实际路径和权限由 Orca 管理。通过侧栏右上角切回原生视图，可管理群成员、技能和历史会话。'))
 }
 async function exclusive(f){
   if(locked)return
   locked=true;modal.classList.add('pending')
   try{await f()}finally{locked=false;modal.classList.remove('pending')}
 }
 function templates(p,chosen=0){
   dialog('创建团队 · '+p.name)
   const s=select('模板',t.templates.map((a,i)=>[String(i),a.name]),String(chosen));s.onchange=()=>templates(p,+s.value)
   const current=t.templates[chosen]
   const prefix=field('成员名前缀',p.name+' · '),roles=field('岗位 | 任务说明',current.roles.map(x=>x.join(' | ')).join('\n'),'textarea')
   const label=field('模板名称',current.name)
   add(btn('保存模板','同名模板会更新',()=>{
     const copy={name:label.value.trim(),roles:rolesFromText(roles.value)}
     if(!copy.name)throw Error('请填写模板名')
     save({...t,templates:[...t.templates.filter(x=>x.name!==copy.name),copy]});templates(p,t.templates.length-1);notify('已保存到当前客户端')
   },'opt'))
   const cb=el('input');cb.type='checkbox';cb.checked=true
   const l=el('label','ck','同时建原生群聊');l.prepend(cb)
   const kit=el('input');kit.type='checkbox';kit.checked=typeof host.install==='function';kit.disabled=!kit.checked
   const k=el('label','ck','为新成员安装岗位技能和本地经验索引');k.prepend(kit);add(l,k,tip('本机创建 Codex 成员并绑定当前项目。不会自动发消息或开启定时任务。'))
   add(action('预览名单',()=>{
     const a=rolesFromText(roles.value)
     if(!prefix.value.trim())throw Error('成员名前缀不能为空')
     const plan={project:p,prefix:prefix.value,roles:a,room:cb.checked,skills:kit.checked}
     dialog('确认建组')
     add(tip(p.name+' · '+p.sources.map(s=>s.path).join(' / ')),el('pre','',a.map(([name])=>plan.prefix+name).join('\n')+(cb.checked?'\n群聊 · '+plan.prefix+'制作组':'')))
     if(kit.checked)add(tip('使用新建 Bot 的 Home，新增 skills/orca-team-role。保留已有文件，不修改项目源码。'))
     add(tip('同一模板中断后可重新运行。已确认创建的同名成员将跳过。'))
     add(action('确认创建或续建',async()=>{
       await exclusive(()=>provision(plan,{
         ...host,receipt:k=>t.journal[k],stage:n=>{msg.textContent='核对并创建 '+n},
         save:(key,id,kind,role)=>{
           const m={key:sid(kind,'local',id)}
           const next=assign(t,m,p.key)
           if(role==='秘书') next.secretaries={...next.secretaries,[p.key]:m.key}
           save({...next,journal:{...next.journal,[key]:id}})
         }
       }))
       close();notify('建组完成')
     }))
   }))
 }
 function manager(){
   dialog('总秘书')
   const list=data.members.filter(x=>x.kind==='bot'&&x.host==='local')
   const pick=select('指定已有本机成员',[['','未指定'],...list.map(x=>[x.key,x.name+' · '+x.id.slice(-5)])],t.chief||'')
   pick.onchange=call(()=>{save({...t,chief:pick.value||null});manager()})
   if(!t.chief)add(btn('创建独立总秘书','确认后创建',()=>{
     dialog('创建独立总秘书')
     const name=field('新成员名称',director[0]);add(tip(director[1]),action('确认创建',async()=>{
       await exclusive(async()=>{
         const req=payload(name.value,director[1])
         if((await host.list()).some(x=>x.name.toLowerCase()===req.name.toLowerCase()))throw Error('已有同名成员，请从列表指定')
         const x=await host.create(req);if(!x?.id)throw Error('创建结果未确认')
         save({...t,chief:sid('bot','local',x.id)})
       });close()
     }))
   },'opt'))
   const reports=digest(rows())
   add(el('pre','',reports||'尚未添加项目'),tip('汇总仅含当前侧栏状态。选择接收人并检查草稿，最后由你在聊天中发送。'))
   const to=[['chief','总秘书'],...rows().filter(x=>x.id&&member(t.secretaries[x.key])).map(x=>[x.key,x.name+' · '+member(t.secretaries[x.key]).name])]
   const dest=select('交接给',to)
   const txt=field('需求或补充说明','','textarea')
   add(action('预览交接',()=>{
     const main=dest.value==='chief',p=rows().find(x=>x.key===dest.value)
     const bot=member(main?t.chief:t.secretaries[dest.value])
     if(!bot||bot.paused)throw Error('请先指定可用的秘书')
     const prompt=(main?'请汇总下列项目并列出需要我决定的事。\n'+reports:'项目「'+p.name+'」。仅在该项目内协调。')+'\n'+txt.value.trim()
     dialog('交接给 '+bot.name)
     const draft=field('写入草稿前请确认内容',prompt,'textarea')
     add(tip('会打开所选秘书的原生对话并填入草稿。请先保存该会话的旧草稿。'),action('打开对话并填入草稿',async()=>{await host.open(bot,draft.value);close()}))
   }))
 }
 function drag(node,x,p){
   node.draggable=true
   node.ondragstart=e=>{e.stopPropagation();e.dataTransfer.setData('application/x-orca-team',JSON.stringify([x.key,p.key]));e.dataTransfer.effectAllowed='copyMove'}
 }
 function drop(node,p,target){
   node.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-orca-team')){e.preventDefault();e.stopPropagation();node.classList.add('over')}}
   node.ondragleave=()=>node.classList.remove('over')
   node.ondrop=call(e=>{
     node.classList.remove('over');const raw=e.dataTransfer.getData('application/x-orca-team')
     if(!raw)return
     e.preventDefault();e.stopPropagation()
     const [id,from]=JSON.parse(raw)
     if(!rows().some(x=>x.key===from))return
     if(id===from){
       if(p.id&&from!==p.key&&!target)save({...t,order:orderBefore(rows().filter(x=>x.id).map(x=>x.key),id,p.key).concat(t.order.filter(k=>!!member(k)))})
       return
     }
     const x=member(id);if(!x||id===target?.key)return
     let next=from===p.key?t:assign(t,x,p.key,e.ctrlKey?'share':'move')
     if(target)next={...next,order:[...rows().filter(x=>x.id).map(x=>x.key),...orderBefore([...new Set(rows().flatMap(g=>g.all.map(o=>o.key)))],id,target.key)]}
     save(next)
   })
 }
 function paint(){
   const r=groups(data,t,find.value),frag=document.createDocumentFragment(),faces=[],times=[]
   const botsByHost=new Map()
   if(showFaces)for(const x of data.members)if(x.kind==='bot'){
     if(!botsByHost.has(x.host))botsByHost.set(x.host,new Map())
     botsByHost.get(x.host).set(x.id,x.raw)
   }
   const lead=btn('总秘书','跨项目汇总与交接',manager,'lead')
   lead.prepend(el('span','diamond','✦'))
   lead.append(el('small','',data.members.filter(x=>x.busy).length+' 忙 · '+data.members.filter(x=>x.unread).length+' 未读'))
   frag.append(lead)
   if(!r.length)frag.append(tip('没有匹配项'))
   for(const p of r){
     const box=el('article'),line=el('div','line'),head=btn('',p.name,()=>save({...t,collapsed:{...t.collapsed,[p.key]:!t.collapsed[p.key]}}),'folder')
     head.setAttribute('aria-expanded',String(!p.folded))
     head.append(el('span','caret',p.folded?'▸':'▾'),el('strong','',p.name),el('small','',p.busy?p.busy+' 忙':String(p.all.length)))
     if(p.attention||p.unread)head.append(el('b','count',p.attention?'! '+p.attention:p.unread))
     line.append(head)
     if(p.id){
       line.append(btn('···','管理 '+p.name,()=>settings(p),'more'))
       drag(head,p,p)
     }
     drop(line,p);if(p.id)packs.drag(line,p);box.append(line)
     if(!p.folded){
       for(const x of p.items){
         const row=el('div','line entry'+(x.key===active?' current':''))
         const label=btn('',x.name,()=>host.open(x),'row')
         const status=x.paused?'paused':x.alert?'attention':x.busy?'busy':'idle'
         const role=t.secretaries[p.key]===x.key?'秘书':x.key===t.chief?'总秘书':''
         const tag=x.kind==='group'?'群':Array.from(x.name.replace(p.name,'').replace(/^[ ·-]+/,''))[0]||'人'
         const icon=el('i',status)
         const slot=el('slot','',tag)
         slot.name='face-'+faces.length
         icon.append(slot)
         if(showFaces)faces.push({slot:slot.name,key:JSON.stringify([p.key,x.key]),item:x,bots:botsByHost.get(x.host)})
         label.append(icon,el('span','name',x.name))
         if(role)label.append(el('small','role',role))
         if(locate(x,t).length>1)label.append(el('small','shared','共享'))
         if(x.unread)label.append(el('b','unread','●'))
         if(status!=='idle')label.append(el('small',status,x.paused?'暂停':x.alert?'待办':'工作中'))
         if(ages){
           const time=el('span','age')
           label.append(time);times.push({member:x,node:time})
         }
         row.append(label,btn('···','管理 '+x.name,()=>move(x),'more'))
         drag(row,x,p);drop(row,p,x)
         row.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();move(x)}
         box.append(row)
       }
       if(!p.items.length&&p.id)box.append(btn('＋ 加入成员或创建团队','创建团队 '+p.name,()=>settings(p),'empty'))
       for(const w of p.work)box.append(btn('↳  '+w.name,'工作区 '+w.name,()=>host.activate(w),'workspace'))
     }
     frag.append(box)
   }
   const pos=body.scrollTop;body.replaceChildren(frag);body.scrollTop=pos
   ages?.bind(times)
   showFaces?.(faces)
 }
 function switchMode(){
   native=!native;root.toggleAttribute('data-native',native)
   toggle.textContent=native?'项目视图':'原生';root.closest('[data-sidebar-bots-split]')?.toggleAttribute('data-teams',!native)
 }
 const toggle=btn('原生','切换侧栏视图',switchMode,'mode')
 header.append(el('strong','','项目与团队'),btn('包','Teams 包',()=>packs.packages(),'pack-mode'),toggle,btn('＋','添加 Orca 项目',()=>host.addProject(),'plus'))
 const dismiss=btn('×','关闭',close,'exit')
 modal.append(dismiss,title,content,msg)
 modal.onclose=()=>{if(!modal.open){content.replaceChildren();msg.textContent=''}}
 packs.drag(body)
 const unbind=host.drops?.register({root,modal,open:packs.receive})
 modal.oncancel=e=>{if(locked)e.preventDefault()}
 find.oninput=paint
 if(host.chime)foot.append(btn('提示音','任务完成提示音',soundOptions,'team-chime'))
 else foot.textContent='拖动归类 · Ctrl 共享'
 let updateTimer
 if(window.api?.updater?.check){
   const updates=window.api.updater
   const refresh=async()=>{
     try{
       const status=(await updates.getStatus())?.teamsUpdate
       update.textContent=({available:'有新版本',restart:'待重启',busy:'检查中…',incompatible:'待适配',unverified:'验证失败'})[status]||'检查更新'
       update.disabled=status==='busy'
     }catch{}
   }
   const update=btn('检查更新','Teams 与 Orca 版本管理',async()=>{
     update.disabled=true;update.textContent='检查中…'
     try{await updates.check()}finally{update.disabled=false;update.textContent='检查更新';refresh()}
   },'team-update')
   foot.append(update)
   refresh()
   updateTimer=setInterval(refresh,30000)
 }
 sh.replaceChildren(style,header,find,body,notice,foot,modal)
 const split=root.closest('[data-sidebar-bots-split]')
 const reload=e=>{if(e.key===TEAM_KEY){t=loadState(storage.getItem(TEAM_KEY));paint()}}
 window.addEventListener('storage',reload)
 return {openPackage:packs.receive,modal,render(s,entries,facts,current){
   data=catalog(s,entries,facts);active=current;paint()
   if(!native)split?.setAttribute('data-teams','')
 },dispose(){clearInterval(updateTimer);unbind?.();ages?.bind([]);split?.removeAttribute('data-teams');window.removeEventListener('storage',reload);sh.replaceChildren()}}
}
