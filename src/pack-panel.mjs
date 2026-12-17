import {teamEncode,teamRead,teamGroups,teamInstall,teamIdentity,teamValidate} from './packs.mjs'
import {payload} from './core.mjs'
export function teamPanel({host,el,btn,add,tip,action,field,select,dialog,modal,msg,call,close,exclusive,notify,rows,members,place}){
 const local=()=>members().filter(x=>x.kind==='bot'&&x.host==='local')
 const choices=()=>local().map(x=>[x.id,x.name+' · '+x.id.slice(-5)])
 const projects=()=>rows().filter(p=>p.id&&p.host==='local'&&p.sources.some(x=>x.host==='local'))
 const target=p=>select('目标项目',projects().map(x=>[x.id,x.name]),p?.id)
 const primary=(label,fn)=>{
  const button=action(label,fn)
  button.classList.add('pack-submit')
  return button
 }
 const required=(ok,m)=>{if(!ok)throw Error(m)}
 const info=(parent,t)=>parent.append(tip(t))
 function check(parent,name,value=false){
  const label=el('label','ck',name),input=el('input')
  input.type='checkbox';input.checked=value;label.prepend(input);parent.append(label);return input
 }
 function group(parent,label){
  const d=el('details','packet'),summary=el('summary','',label)
  d.append(summary);parent.append(d);return d
 }
 const textInput=(parent,text)=>{
  const edit=el('textarea','packet-text');edit.value=text;edit.spellcheck=false
  parent.append(edit);return edit
 }
 const readable=log=>log.messages.map(m=>(m.role==='user'?'用户':'助手')+'\n'+m.text).join('\n\n')
 function inspect(parent,s){
  const box=group(parent,'技能文件 · '+s.files.length)
  for(const f of s.files){
   const row=group(box,f.path)
   row.append(f.text!==undefined?el('pre','',f.text):tip('二进制素材 · '+atob(f.base64).length+' 字节'))
  }
 }
 function trust(parent){
  const ck=check(parent,'我已核对所选内容及来源，允许安装其中的指令与脚本')
  info(parent,'经验和对话可能含业务资料。技能可含代码，安装不执行脚本，使用时可能执行。包体未加密，请勿公开。')
  return ck
 }
 function sourcePanel(parent,home,mode){
  const bundle=mode==='export',copy=mode==='copy'
  const card=el('div','pack-card');parent.append(card)
  const label=home.bot.name
  const identity=teamIdentity(home.bot)
  const bot=bundle?check(card,'Bot 身份 · '+label,true):null
  const face=identity.avatar?check(card,'头像 · '+identity.avatar,copy):null
  const model=identity.model||identity.effort?check(card,'模型与档位 · '+[identity.model,identity.effort].filter(Boolean).join(' / '),false):null
  if(bundle)bot.onchange=()=>{for(const opt of [face,model])if(opt){opt.disabled=!bot.checked;if(opt.disabled)opt.checked=false}}
  const picked=[]
  let busy=0
  function lazy(parent,title,init){
   const box=group(parent,title)
   let loaded=false
   box.ontoggle=async()=>{
    if(!box.open||loaded)return
    loaded=true;busy++
    const tmp=el('div'),hint=tip('正在读取…');box.append(hint)
    try{await init(tmp);box.append(tmp);hint.remove()}
    catch(e){hint.textContent=e.message||'读取失败，请重试'}
    finally{busy--}
   }
  }
  function entry(root,name,kind,read,initial=false){
   const block=el('div','pack-entry'),ck=check(block,name,initial);root.append(block)
   let get,version=0
   const body=el('div');block.append(body)
   ck.onchange=async()=>{
    const n=++version
    get=undefined;body.replaceChildren()
    if(!ck.checked)return
    busy++;info(body,'正在读取…')
    try{
     const v=await read()
     if(n!==version)return
     body.replaceChildren()
     if(kind==='role'||kind==='memory'){
      const input=textInput(body,kind==='role'?v:v.text)
      input.setAttribute('aria-label','审阅 '+name)
      get=()=>kind==='role'?input.value:{...v,text:input.value}
     }else{
      if(kind==='skills')inspect(body,v)
      else group(body,'预览 · '+v.messages.length+' 条文字').append(el('pre','',readable(v)))
      get=()=>v
     }
    }catch(e){if(n===version){ck.checked=false;body.replaceChildren(tip(e.message||'读取失败'))}}
    finally{busy--}
   }
   if(initial)ck.onchange()
   picked.push({ck,kind,get:()=>get?.()})
  }
  entry(card,'职责与工作规则 · SOUL.md','role',()=>home.read('SOUL.md'),copy)
  lazy(card,'经验 · 逐份勾选',async box=>{
   const files=await home.memory()
   if(!files.length)info(box,'没有经验文件')
   for(const path of files)entry(box,path,'memory',async()=>({path,text:await home.read(path)}))
  })
  lazy(card,'技能 · 包含所选 Skill 的文件',async box=>{
   const names=await home.skills()
   if(!names.length)info(box,'没有独立的本机技能目录')
   for(const name of names)entry(box,name,'skills',()=>home.skill(name))
  })
  lazy(card,'聊天记录 · 只读存档',async box=>{
   info(box,'仅本机主聊天和支线中的用户、助手文字。不会接续原会话、传递附件或执行历史指令。')
   const logs=await home.chats(),archives=await home.archives()
   if(!logs.length&&!archives.length)info(box,'暂无可用聊天')
   for(const c of logs)entry(box,(c.origin==='home'?'主聊天 · ':'支线 · ')+(c.title||'未命名')+' · '+c.chatId.slice(-5),'chats',()=>home.chat(c.chatId))
   for(const id of archives)entry(box,'已导入存档 · '+id.slice(0,8),'chats',()=>home.archive(id))
  })
  return ()=>{
   required(!busy,'正在读取所选内容，请稍候')
   const useBot=!bundle||bot.checked
   if(!bundle&&!picked.some(i=>i.ck.checked)&&!face?.checked&&!model?.checked)throw Error('请选择要继承的内容，或将继承自改为「无」')
   const x={name:useBot?label:'能力包',skills:[],memory:[],chats:[]}
   if(useBot)x.bot={...face?.checked?{avatar:identity.avatar}:{},...model?.checked?{...identity.model?{model:identity.model}:{},...identity.effort?{effort:identity.effort}:{}}:{}}
   for(const i of picked)if(i.ck.checked){
    const v=i.get();required(v,'所选内容未就绪或已清空')
    if(i.kind==='role')x.role=v
    else x[i.kind].push(v)
   }
   return teamValidate([x])[0]
  }
 }
 async function saveFile(bytes){
  const filename='Orca-Teams-'+new Date().toISOString().slice(0,10)+'.orcateam'
  if(typeof window.api?.fs?.saveDownloadedFile==='function'){
   const result=await window.api.fs.saveDownloadedFile({suggestedName:filename,content:new TextDecoder().decode(bytes),encoding:'utf8'})
   if(result?.canceled)return '已取消保存'
   required(result?.destinationPath,'未收到保存结果，请核对目标路径')
   return /\.orcateam$/i.test(result.destinationPath)?'文件已保存':'文件已保存，请保留 .orcateam 后缀'
  }
  if(typeof window.showSaveFilePicker==='function'){
   try{
    const h=await window.showSaveFilePicker({suggestedName:filename,types:[{description:'Orca Teams',accept:{'application/octet-stream':['.orcateam']}}]})
    required(h.name.toLowerCase().endsWith('.orcateam'),'请使用 .orcateam 扩展名')
    const out=await h.createWritable()
    try{await out.write(bytes);await out.close()}catch(e){await out.abort().catch(()=>{});throw e}
    required((await h.getFile()).size===bytes.length,'请核对导出文件大小')
    return '文件已保存'
   }catch(e){
    if(e.name==='AbortError')return '已取消保存'
    if(!['SecurityError','NotSupportedError'].includes(e.name))throw e
   }
  }
  const anchor=el('a'),url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}))
  anchor.href=url;anchor.download=filename;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
  return '已请求下载，请核对下载目录'
 }
 function exportBots(first){
  if(!dialog('导出 Teams 包'))return
  const area=el('div','pack-list'),rooms=el('div','pack-rooms'),actions=el('div','pack-actions')
  const picker=el('div','pack-picker'),filter=el('input'),list=el('div','pack-results')
  const empty=tip('先添加 Bot 或小组，再选择需要导出的内容。')
  const panels=new Map(),sets=new Map()
  const groups=()=>members().filter(x=>x.kind==='group'&&x.host==='local')
  const total=el('span','pack-count')
  let kind=null
  picker.hidden=true;filter.type='search'
  filter.oninput=search
  picker.append(filter,list)
  const scroll=el('div','pack-scroll')
  scroll.append(rooms,area,empty)
  add(tip('展开成员选择导出内容。收起保留勾选，取消 Bot 身份可单独导出能力。'),scroll,actions,picker)
  function update(){
   empty.hidden=panels.size>0
   const selected=[...panels.values()].filter(e=>e.enabled.checked).length
   total.textContent=selected+' 位'+(sets.size?' · '+sets.size+' 组':'')
   for(const r of sets.values()){
    const count=r.ids.filter(id=>panels.get(id)?.enabled.checked).length
    r.summary.textContent=count+'/'+r.ids.length+' 位'
   }
   if(!picker.hidden)search()
  }
  function include(x,expanded){
   if(panels.has(x.id)){panels.get(x.id).enabled.checked=true;return}
   required(panels.size<32,'单包最多 32 位成员')
   const box=el('div','pack-person'),row=el('div','pack-top'),wrap=el('div','pack-options')
   const enabled=check(row,x.name+' · '+x.id.slice(-5),true)
   const state={enabled,read:null,pending:false}
   const toggle=btn('','展开 '+x.name,()=>fold(!wrap.hidden),'pack-fold')
   const remove=btn('×','移除 '+x.name,()=>{
    panels.delete(x.id);box.remove();update()
   },'pack-remove')
   const fold=hide=>{
    wrap.hidden=hide
    toggle.textContent=hide?'展开  ▾':'收起  ▴'
    toggle.title=(hide?'展开 ':'收起 ')+x.name
    toggle.setAttribute('aria-expanded',String(!hide));toggle.setAttribute('aria-label',toggle.title)
    if(!hide&&!state.read&&!state.pending)load()
   }
   const load=async()=>{
    state.pending=true;wrap.replaceChildren(tip('正在载入…'))
    try{
     const h=await host.teamHome(x.id)
     if(!wrap.isConnected)return
     required(h.bot.name===x.name,'成员已改名，请重新添加')
     wrap.replaceChildren();state.read=sourcePanel(wrap,h,'export')
    }catch(e){wrap.replaceChildren(tip(e.message||'无法读取此成员'),btn('重试','重新载入 '+x.name,load,'opt'))}
    finally{state.pending=false}
   }
   enabled.onchange=()=>{if(!enabled.checked)fold(true);update()}
   panels.set(x.id,{box,enabled,readItem:()=>{
    if(state.read)return state.read()
    required(!state.pending&&!wrap.childElementCount,'请先确认 '+x.name+' 的载入状态')
    return {name:x.name,bot:{},memory:[],skills:[],chats:[]}
   }})
   row.append(remove,toggle);box.append(row,wrap);area.append(box);fold(!expanded)
  }
  function includeGroup(group){
   const raw=group.raw
   required(!raw.remoteMembers?.length,'此组含远程成员，请逐个添加本机 Bot，避免导出不完整的小组')
   const ids=raw.members?.map(m=>m.botId)??[],pool=new Map(local().map(x=>[x.id,x]))
   required(ids.length&&new Set(ids).size===ids.length&&ids.every(id=>pool.has(id)),'小组成员不完整，请刷新名单后再试')
   required(new Set([...panels.keys(),...ids]).size<=32&&sets.size<32,'本包最多 32 位成员、32 个小组')
   if(sets.has(group.id))return
   const line=el('div','pack-top pack-group'),summary=el('small')
   const name=el('strong','',group.name);name.title=ids.map(id=>pool.get(id).name).join('、')
   line.append(name,summary,btn('×','移除小组 '+group.name,()=>{sets.delete(group.id);line.remove();if(!sets.size)rooms.replaceChildren();update();notify('已移除小组关系，成员仍可单独导出')},'pack-remove'))
   sets.set(group.id,{id:group.id,ids,summary,name:group.name});rooms.append(line)
   for(const id of ids)include(pool.get(id),false)
   if(!rooms.querySelector('p'))info(rooms,'小组保留名称和所选本机成员关系。默认只带身份，展开成员可加选职责、经验、技能和个人聊天。群聊消息不导出。')
  }
  function search(){
   const q=filter.value.toLowerCase().trim()
   const available=(kind==='group'?groups():local()).filter(x=>!(kind==='group'?sets:panels).has(x.id)&&(x.name+' '+x.id.slice(-5)).toLowerCase().includes(q))
   list.replaceChildren()
   for(const x of available){
    const label=x.name+' · '+(kind==='group'?(x.raw.members?.length??0)+' 位 · ':'')+x.id.slice(-5)
    list.append(btn(label,'添加 '+x.name,()=>{
     if(kind==='group')includeGroup(x)
     else include(x,true)
     picker.hidden=true;msg.textContent='';update()
     const box=panels.get(x.id)?.box
     if(box)box.scrollIntoView({block:'nearest'})
    },'pack-choice'))
   }
   if(!available.length)info(list,'没有匹配的可添加项')
  }
  function choose(type){
   if(kind===type&&!picker.hidden){picker.hidden=true;return}
   kind=type;picker.hidden=false;filter.value=''
   filter.placeholder=kind==='group'?'搜索本机小组':'搜索本机 Bot'
   filter.setAttribute('aria-label',filter.placeholder)
   search();filter.focus();picker.scrollIntoView({block:'nearest'})
  }
  actions.append(btn('＋ 新增 Bot','新增 Bot',()=>choose('bot'),'opt'),btn('＋ 新增小组','新增小组',()=>choose('group'),'opt'),total)
  if(first?.kind==='group'){try{includeGroup(first)}catch(e){notify(e.message)}}
  else if(first)include(first,true)
  update()
  add(tip('包体明文保存。导出前请删去客户信息、密钥、旧路径和仅适用于原项目的规则。'))
  add(primary('生成单文件包',async()=>{
   const selected=[...panels].filter(([,v])=>v.enabled.checked)
   required(selected.length,'请至少添加并勾选一位 Bot')
   const data=selected.map(([id,v])=>{
    const item=v.readItem()
    const live=local().find(x=>x.id===id)
    required(live&&(!item.bot||item.name===live.name),'成员名单已变化，请重新添加')
    return item
   })
   let i=0
   for(const b of data)if(!b.bot)b.name='能力包 '+(++i)
   const links=[...sets.values()].map(r=>{
    const current=groups().find(g=>g.id===r.id)
    required(current?.name===r.name&&!current.raw.remoteMembers?.length&&JSON.stringify(current.raw.members?.map(m=>m.botId))===JSON.stringify(r.ids),'小组名单已变化，请重新添加小组')
    const refs=r.ids.map(id=>selected.findIndex(([k])=>k===id)).filter(i=>i>=0)
    required(refs.length>0,r.name+' 没有选中成员，请移除此小组或重新添加成员')
    required(refs.every(i=>data[i].bot),'请保留小组成员的 Bot 身份，或移除小组关系')
    return {name:r.name,members:refs}
   })
   let bytes
   await exclusive(async()=>{bytes=await teamEncode(data,links)})
   dialog('保存 Teams 包')
   if(links.length)add(el('pre','',links.map(g=>g.name+' · '+g.members.map(i=>data[i].name).join('、')).join('\n')))
   add(el('pre','',describe(data)),tip('共 '+bytes.length.toLocaleString()+' 字节 · SHA-256 完整性校验 · 未加密'))
   add(action('保存 .orcateam 文件',async()=>{
    let result
    await exclusive(async()=>{result=await saveFile(bytes)})
    if(result==='已取消保存'){notify(result);return}
    close();notify(result)
   }))
  }))
 }
 function describe(data){
  return data.map(b=>b.name+'　'+[b.bot?'Bot':'',b.role?'职责':'',b.memory.length+' 份经验',b.skills.length+' 项技能',b.chats.length+' 段聊天'].filter(Boolean).join(' · ')).join('\n')
 }
 async function install(data,p,existing,links=[]){
  teamValidate(data);teamGroups(data,links)
  const done=[]
  await exclusive(async()=>{
   if(existing){
    const x=local().find(x=>x.id===existing)
    required(data.length===1&&x&&!x.busy,'请指定一位空闲的本机成员')
    const home=await host.teamHome(x.id)
    required(home.bot.name===x.name,'成员已变更，请重新选择')
    await teamInstall(data[0],home,false)
    done.push(x.name)
    return
   }
   required(p&&projects().some(t=>t.id===p.id),'请先添加或选择已绑定的本机项目')
   const known=await host.list(),created=[]
   for(const room of links){
    required(!known.some(x=>x.name.trim().toLowerCase()===room.name.toLowerCase()),'已有同名小组或成员，请修改组名 · '+room.name)
   }
   for(const b of data){
    required(!known.some(x=>x.name.trim().toLowerCase()===b.name.toLowerCase()),'已存在同名成员 · '+b.name)
    payload(b.name,'',p)
   }
   for(const b of data){
    const args=payload(b.name,'',p)
    args.takingOver=true
    const info=b.bot||{}
    if(info.avatar)args.avatar=info.avatar
    if(info.model||info.effort)args.launch={...info.model?{model:info.model}:{},...info.effort?{options:{effort:info.effort}}:{}}
    msg.textContent='正在创建 '+b.name
    let receipt
    try{
     receipt=await host.create(args)
     required(receipt?.id&&!known.some(x=>x.id===receipt.id&&x.kind==='bot'),'未确认新 Bot 身份')
     const home=await host.teamHome(receipt.id,p.id)
     required(home.bot.name===b.name,'新成员名称不匹配')
     place(receipt.id,p)
     await teamInstall(b,home,true)
     created.push(receipt.id);done.push(b.name);known.push({id:receipt.id,name:b.name,kind:'bot'})
    }catch(e){throw Error('已完成 '+done.length+' 位。'+b.name+(receipt?.id?' 已创建，请检查下列未完成项。':' 创建未确认，请先核对名单。')+e.message)}
   }
   for(const room of links){
    const botIds=room.members.map(i=>created[i])
    msg.textContent='正在重建小组 '+room.name
    try{
     const receipt=await host.group({name:room.name,botIds})
     required(receipt?.id&&receipt.name===room.name&&!known.some(x=>x.id===receipt.id),'未能核对新组身份')
     const actual=receipt.members?.map(m=>m.botId)
     required(actual?.length===botIds.length&&botIds.every(id=>actual.includes(id)),'小组成员回执不完整')
     place(receipt.id,p,'group')
     done.push('小组 · '+room.name+' · '+botIds.length+' 位')
     known.push({kind:'group',name:room.name,id:receipt.id})
    }catch(e){throw Error('已完成 '+created.length+' 位成员，'+room.name+' 未核实。请先检查群聊名单，避免重复创建。'+e.message)}
   }
  })
  dialog('已完成')
  add(tip(existing?'已写入成员独立目录。':'已绑定到 '+p.name+'，未发起会话。'),el('pre','',done.join('\n')),tip('在成员菜单查看聊天存档。技能由 Orca 在后续会话中发现，外部依赖需另行核对。'),action('完成',close))
 }
 function create(p,x){
  if(!dialog(x?'复制 Bot':'新建 Bot'))return
  const project=target(p),name=field('新成员名称',x?x.name+' 副本':'')
  const source=select('继承自',[['','无'],...choices()],x?.id||'')
  const area=el('div');add(area)
  const own=field('岗位职责（可选）','','textarea')
  own.placeholder='描述新成员要负责的工作，留空使用 Orca 默认设置'
  let read,seq=0
  source.onchange=call(async()=>{
   const v=++seq;area.replaceChildren();read=null;own.parentElement.hidden=!!source.value
   if(!source.value)return
   info(area,'正在获取可选项…')
   const h=await host.teamHome(source.value)
   if(seq!==v||!area.isConnected)return
   area.replaceChildren()
   info(area,'可编辑职责和经验。请先删去原项目路径、身份限制与业务资料。')
   read=sourcePanel(area,h,x?'copy':'create')
  })
  if(x)source.onchange()
  const confirm=el('div');add(confirm)
  const consent=trust(confirm)
  area.addEventListener('input',()=>{consent.checked=false})
  source.addEventListener('change',()=>{confirm.hidden=!source.value;consent.checked=false})
  confirm.hidden=!source.value
  add(primary('创建 Bot',async()=>{
   const b={...(source.value?read?.():{bot:{},memory:[],skills:[],chats:[]}),name:name.value.trim()}
   if(!source.value&&own.value.trim())b.role=own.value.trim()
   const origin=local().find(x=>x.id===source.value)
   const dest=projects().find(x=>x.id===project.value)
   const prev=projects().find(x=>x.id===origin?.raw.projectId)
   if(origin&&dest&&b.role){
    // Adapt only known template forms. Free-form business rules are for manual review.
    b.role=b.role.replaceAll('You are '+origin.name+', a bot','You are '+b.name+', a bot')
      .replaceAll('# '+origin.name+'\n','# '+b.name+'\n')
    if(prev)b.role=b.role.replaceAll('仅服务于项目「'+prev.name+'」','仅服务于项目「'+dest.name+'」')
   }
   required(!source.value||read&&consent.checked,'请核对来源和所选内容后确认')
   await install([b],dest)
  }))
 }

 function preview(data,p,links=[]){
  if(!dialog('安装 Teams 包'))return
  add(tip('完整性校验通过，来源未经认证。默认仅建立独立成员。选中内容直接写入成员 Home，不生成解压目录。'))
  const mode=select('安装方式',[['new','在项目中新建 Bot'],...data.length===1?choices().map(([id,n])=>[id,'补充给 · '+n]):[]])
  const project=target(p)
  const rooms=links.map(g=>{
   const box=el('div','pack-card import-room')
   const enabled=check(box,'重建小组 · '+g.name,true)
   const name=el('input');name.value=g.name;name.placeholder='新小组名称';name.maxLength=64;name.setAttribute('aria-label','新小组名称')
   const summary=tip('')
   box.append(name,summary);add(box)
   enabled.onchange=()=>{name.disabled=!enabled.checked}
   return {box,enabled,name,summary,ids:g.members}
  })
  if(rooms.length)add(tip('只用本次选中的新成员重建群聊。可改组名或取消建组，不恢复群消息。'))
  const cards=[]
  for(const b of data){
   const box=el('div','pack-card');add(box)
   const enable=check(box,b.name,true)
   const name=el('input');name.value=b.bot?b.name:'';name.placeholder='新成员名称';name.setAttribute('aria-label','新成员名称');box.append(name)
   const flags=[],record=[]
   const mark=(label,kind,value,identity=false)=>{
    const ck=check(box,label)
    if(identity)flags.push(ck)
    record.push([ck,kind,value])
    return ck
   }
   if(b.bot?.avatar)mark('头像 · '+b.bot.avatar,'avatar',()=>b.bot.avatar,true)
   if(b.bot?.model)mark('模型 · '+b.bot.model,'model',()=>b.bot.model,true)
   if(b.bot?.effort)mark('推理档位 · '+b.bot.effort,'effort',()=>b.bot.effort,true)
   if(b.role){
    const ck=mark('职责与工作规则','role',()=>val.value,true)
    const val=textInput(group(box,'查看并编辑职责'),b.role)
    ck.onchange=()=>{if(ck.checked)val.parentElement.open=true}
   }
   for(const f of b.memory){
    mark('经验 · '+f.path,'memory',()=>({...f,text:v.value}))
    const v=textInput(group(box,'查看并编辑经验'),f.text)
   }
   for(const s of b.skills){mark('Skill · '+s.name,'skills',()=>s);inspect(box,s)}
   for(const log of b.chats){
    mark('存档 · '+log.title,'chats',()=>log)
    group(box,'预览 · '+log.messages.length+' 条文字').append(el('pre','',readable(log)))
   }
   if(!b.bot)info(box,'能力包可安装到已有 Bot，也可填写新名称后创建。')
   cards.push({enable,name,
    toggle(newBot){
     name.hidden=!newBot
     for(const ck of flags){ck.disabled=!newBot;if(!newBot)ck.checked=false}
    },
    item(newBot,index){
     if(!enable.checked)return []
     const item={name:newBot?name.value.trim():'补充包 '+index,skills:[],memory:[],chats:[],...newBot?{bot:{}}:{}}
     let count=0
     for(const [ck,k,v] of record)if(ck.checked&&!ck.disabled){
      if(k==='role')item.role=v()
      else if(Array.isArray(item[k]))item[k].push(v())
      else item.bot[k]=v()
      count++
     }
     required(count||(newBot&&b.bot),'请勾选 '+b.name+' 要安装的能力或记录')
     return [item]
    }
   })
  }
  const confirm=el('div');add(confirm)
  const consent=trust(confirm)
  function refreshGroups(){
   for(const r of rooms){
    r.box.hidden=mode.value!=='new'
    const names=r.ids.filter(i=>cards[i].enable.checked).map(i=>cards[i].name.value.trim()||'未命名')
    r.summary.textContent='已选 '+names.length+' 位 · '+names.join('、')
   }
  }
  for(const card of modal.querySelectorAll('.pack-card'))card.addEventListener('input',()=>{consent.checked=false;refreshGroups()})
  mode.onchange=()=>{
   const fresh=mode.value==='new'
   project.parentElement.hidden=!fresh;consent.checked=false
   for(const c of cards)c.toggle(fresh)
   refreshGroups()
  }
  mode.onchange()
  add(tip('补充给已有成员时，仅可加入经验、技能或聊天存档，不会替换其职责、身份或模型。'),primary('确认安装',async()=>{
   required(consent.checked,'请先审阅所选内容并确认来源')
   const fresh=mode.value==='new'
   const picked=cards.map((c,i)=>c.item(fresh,i)[0])
   const index=new Map()
   picked.forEach((b,i)=>{if(b)index.set(i,index.size)})
   const groups=fresh?rooms.filter(r=>r.enabled.checked).map(r=>({
    name:r.name.value.trim(),members:r.ids.filter(i=>index.has(i)).map(i=>index.get(i))
   })):[]
   await install(picked.filter(Boolean),projects().find(x=>x.id===project.value),fresh?null:mode.value,groups)
  }))
 }
 async function open(files,p){
  required(files?.length===1,'一次请选择一个 .orcateam 包')
  let data
  await exclusive(async()=>{data=await teamRead(files[0])})
  if(data)preview(data.bots,p,data.groups)
 }
 const targets=new WeakMap()
 function drag(node,p){
  targets.set(node,p)
  const isFile=e=>e.dataTransfer?.types.includes('Files')
  node.addEventListener('dragover',e=>{
   if(!isFile(e))return
   e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='copy';node.classList.add('incoming')
  })
  node.addEventListener('dragleave',()=>node.classList.remove('incoming'))
  node.addEventListener('drop',call(async e=>{
   if(!isFile(e)||![...e.dataTransfer.files].some(f=>/\.orcateam$/i.test(f.name)))return
   e.preventDefault();e.stopPropagation();node.classList.remove('incoming')
   await open(e.dataTransfer.files,p)
  }))
 }
 function packages(p){
  if(!dialog('Teams 包'))return
  const choose=el('input');choose.type='file';choose.accept='.orcateam';choose.hidden=true
  choose.onchange=call(async()=>{try{await open(choose.files,p)}finally{choose.value=''}})
  const zone=btn('选择或拖入 .orcateam 文件','选择本地包',()=>choose.click(),'dropzone')
  drag(zone,p)
  add(choose,zone,tip('可拖到 Teams 主窗口的聊天区、空白处或项目标题。先预览并确认，再安装。'),action('导出 Bot、小组与能力包',()=>exportBots()),btn('新建 Bot','新建 Bot',()=>create(p),'opt'))
 }
 async function archives(x){
  if(!dialog('聊天存档 · '+x.name))return
  const area=el('div');add(tip('只读文字，不进入当前会话上下文。'),area)
  const home=await host.teamHome(x.id),ids=await home.archives()
  if(!ids.length)info(area,'尚未导入聊天记录')
  for(const key of ids){
   const chat=await home.archive(key)
   const box=group(area,chat.title+' · '+chat.messages.length+' 条')
   box.append(el('pre','',readable(chat)))
  }
 }
 async function receive(files,path=[]){
  const zone=path.find(n=>targets.has(n))
  for(const node of path)if(targets.has(node))node.classList.remove('incoming')
  if(modal.open&&!modal.querySelector('.dropzone')){
   notify('请先完成或关闭当前操作，再拖入包文件。')
   return
  }
  try{await open(files,targets.get(zone))}
  catch(e){
   if(!zone&&!modal.open)packages()
   notify(e.message||'无法打开 Teams 包')
  }
 }
 return {create,exportBots,packages,drag,archives,receive}
}
