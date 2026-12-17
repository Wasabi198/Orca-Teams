// Portable, data-only container. Never evaluate content or deserialize local workspace IDs.
const teamLimit=32*1024*1024, teamText=new TextEncoder()
const teamCheck=(ok,msg='文件结构不符合 Teams 包规范')=>{if(!ok)throw Error(msg)}
const teamDigest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',teamText.encode(text))),b=>b.toString(16).padStart(2,'0')).join('')
const teamSafeText=(v,n=1024*1024)=>typeof v==='string'&&v.length<=n&&!/[\0\u202a-\u202e\u2066-\u2069]/u.test(v)
const teamToken=v=>typeof v==='string'&&/^[\w.:/-]{1,120}$/.test(v)
const teamBinary=/\.(?:png|webp|gif|jpg|jpeg|woff2?)$/i
const teamPrivate=/(?:-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|(?:sk-|ghp_|github_pat_|xox[baprs]-)[a-z0-9_-]{16,}|(?:^|\n)\s*(?:Authorization|Set-Cookie|Cookie|api[_-]?key|access[_-]?token|password|secret)\s*[:=]\s*["']?[^\s]{6,})/i
export function teamPath(path){
 teamCheck(typeof path==='string'&&path.length<=200&&path.normalize('NFC')===path&&path.split('/').length<=10,'路径无效或过长')
 for(const part of path.split('/')){
  teamCheck(part.length<=100&&!/^(?:\.| |(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$))|[. ]$|[\\:*?"<>|\x00-\x1f~\u202a-\u202e\u2066-\u2069]/iu.test(part)&&part.length>0,'不接受该路径或隐藏文件')
  teamCheck(!/^(?:node_modules|__pycache__|credentials?|secrets?|cookies?|tokens?|id_rsa)(?:\.|$)/i.test(part),'包内含依赖缓存或敏感文件')
 }
 return path
}
function teamShape(obj,keys){
 teamCheck(obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>keys.includes(k)))
}
function teamContent(text,max){
 teamCheck(teamSafeText(text,max)&&teamText.encode(text).length<=(max??1048576),'内容过长或含非法字符')
 teamCheck(!teamPrivate.test(text),'检测到疑似凭据，请删去敏感内容后再试')
}
function teamUnique(arr,key,max){
 teamCheck(Array.isArray(arr)&&arr.length<=max,'项目数量超过限制')
 const seen=new Set()
 for(const o of arr){
  const name=o?.[key]
  teamCheck(teamSafeText(name,200)&&name.trim()&&!seen.has(name.toLowerCase()),'存在空名称或重名项')
  seen.add(name.toLowerCase())
 }
}
export function teamValidate(bots){
 teamUnique(bots,'name',32);teamCheck(bots.length,'请选择至少一项')
 let count=0
 for(const b of bots){
  teamShape(b,['name','bot','role','memory','skills','chats'])
  teamCheck(b.name.trim()===b.name&&b.name.length<=48&&!/[\r\n]/.test(b.name),'Bot 名称须为 1–48 个字符')
  teamContent(b.name,48)
  if(b.bot!==undefined){
   teamShape(b.bot,['avatar','model','effort'])
   if('avatar'in b.bot)teamCheck(/^mascot:[\w-]{1,48}$/.test(b.bot.avatar))
   if('model'in b.bot)teamCheck(teamToken(b.bot.model))
   if('effort'in b.bot)teamCheck(/^(minimal|low|medium|high|xhigh|max|ultra)$/.test(b.bot.effort))
  }
  if(b.role!==undefined){teamCheck(typeof b.role==='string'&&b.role.trim(),'岗位内容为空');teamContent(b.role,64000)}
  teamUnique(b.memory,'path',256);teamUnique(b.skills,'name',64)
  for(const f of b.memory){
   teamShape(f,['path','text']);teamPath(f.path)
   teamCheck(f.path==='MEMORY.md'||/^memory\/.+\.md$/i.test(f.path),'只接受 Markdown 经验')
   teamContent(f.text);count++
  }
  for(const s of b.skills){
   teamShape(s,['name','files']);teamPath(s.name)
   teamCheck(!s.name.includes('/'));teamUnique(s.files,'path',512)
   teamCheck(s.files.some(f=>f.path==='SKILL.md'&&f.text?.trim()),'技能缺少 SKILL.md')
   const paths=new Set(s.files.map(f=>f.path.toLowerCase()))
   for(const f of s.files){
    teamShape(f,['path',teamBinary.test(f.path)?'base64':'text']);teamPath(s.name+'/'+f.path)
    const parts=f.path.toLowerCase().split('/');parts.pop()
    while(parts.length){teamCheck(!paths.has(parts.join('/')),'技能文件与目录冲突');parts.pop()}
    if(teamBinary.test(f.path)){
     teamCheck(typeof f.base64==='string'&&f.base64.length<=6*1024*1024&&btoa(atob(f.base64))===f.base64,'无效的二进制资源')
    }else{
     teamCheck(/(?:^|\/)(?:LICENSE|NOTICE)$|\.(?:md|txt|json|ya?ml|toml|csv|html?|css|xml|js|mjs|cjs|ts|py|ps1|sh)$/i.test(f.path),'技能含不支持的文件类型，请先核对依赖')
     teamContent(f.text)
    }
    count++
   }
  }
  teamCheck(Array.isArray(b.chats)&&b.chats.length<=128)
  const logs=new Set()
  for(const log of b.chats){
   teamShape(log,['title','messages']);teamContent(log.title,240)
   teamCheck(Array.isArray(log.messages)&&log.messages.length&&log.messages.length<=20000,'会话为空或过长')
   teamCheck(teamText.encode(JSON.stringify(log)).length<8*1024*1024,'单段聊天超出 8 MiB，请精简后再导出')
   for(const m of log.messages){
    teamShape(m,['role','text']);teamCheck(['user','assistant'].includes(m.role));teamContent(m.text)
   }
   const sig=JSON.stringify(log);teamCheck(!logs.has(sig),'重复的聊天记录');logs.add(sig)
  }
  teamCheck(b.bot||b.role||b.skills.length||b.memory.length||b.chats.length,'没有选中可传输内容')
 }
 teamCheck(count<=1024&&teamText.encode(JSON.stringify(bots)).length<=teamLimit,'包体超过 32 MiB 或 1024 个文件')
 return bots
}
export function teamGroups(bots,groups){
 teamUnique(groups,'name',32)
 const labels=new Set(bots.map(b=>b.name.toLowerCase()))
 for(const row of groups){
  teamShape(row,['name','members'])
  teamContent(row.name,256)
  teamCheck(row.name.trim()===row.name&&row.name.length<=64&&!/\p{Cc}/u.test(row.name)&&!labels.has(row.name.toLowerCase()),'小组名称无效或与成员重名')
  const refs=row.members
  teamCheck(Array.isArray(refs)&&refs.length>=1&&refs.length<=32&&new Set(refs).size===refs.length,'小组没有成员或引用重复')
  teamCheck(refs.every(i=>Number.isInteger(i)&&i>=0&&i<bots.length&&bots[i].bot),'小组引用了不存在的成员或匿名能力')
 }
 return groups
}
export async function teamEncode(bots,groups=[]){
 teamValidate(bots);teamGroups(bots,groups)
 // Retain byte-compatible v1 output when there is no group metadata.
 const v=groups.length?2:1,body=v===2?{bots,groups}:{bots}
 const sha256=await teamDigest(JSON.stringify(v===2?body:bots))
 const bytes=teamText.encode(JSON.stringify({format:'orca-teams',version:v,sha256,...body}))
 teamCheck(bytes.length<=teamLimit,'包体超出 32 MiB')
 return bytes
}
export async function teamRead(file){
 teamCheck(file&&/\.orcateam$/i.test(file.name)&&file.size>0&&file.size<=teamLimit,'请选择单个不超过 32 MiB 的 .orcateam 文件')
 let pack
 try{pack=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()))}
 catch{throw Error('文件损坏或格式不正确')}
 const v=pack?.version
 teamShape(pack,['format','version','sha256','bots',...v===2?['groups']:[]])
 teamCheck(pack.format==='orca-teams'&&(v===1||v===2),'无法识别此包的版本')
 const bots=teamValidate(pack.bots)
 const groups=teamGroups(bots,v===2?pack.groups:[])
 teamCheck(await teamDigest(JSON.stringify(v===2?{bots,groups}:bots))===pack.sha256,'完整性校验失败，文件可能被改动')
 return {bots,groups}
}
export async function teamDecode(file){return (await teamRead(file)).bots}
export async function teamTranscript(rpc,chat){
 const sessionId=chat.liveSessionId||chat.chatId
 teamCheck(sessionId,'缺少会话标识')
 let cursor,epoch,size=0
 const blocks=[],seen=new Set()
 for(let i=0;i<150;i++){
  const res=await rpc('agentSession.history',{sessionId,limit:200,...cursor?{direction:'before',cursor}:{direction:'tail'}})
  const page=res?.page
  teamCheck(res?.ok&&Array.isArray(page?.items)&&(cursor||!page.hasNewer),'会话暂时不能完整读取')
  const next=page.epoch??page.window?.nextCursor?.epoch??page.liveCursor?.epoch
  if(epoch===undefined)epoch=next
  teamCheck(epoch===next,'会话已切换，请重试')
  const lines=[]
  for(const it of page.items){
   const body=it.body
   teamCheck(!it.shortened&&body?.presentation!=='history-item-too-large','会话含截断项目，已停止导出')
   if(body?.kind!=='message'||!['assistant','user'].includes(body.role)||!Array.isArray(body.blocks))continue
   const key=it.itemId??it.sequence
   if(key!==undefined&&seen.has(key))continue
   if(key!==undefined)seen.add(key)
   const text=body.blocks.filter(b=>b.type==='text'&&typeof b.text==='string').map(b=>b.text).join('\n')
   size+=text.length;teamCheck(size<=teamLimit,'会话过长')
   if(text.trim())lines.push({role:body.role,text})
  }
  blocks.unshift(lines)
  if(!page.hasOlder){
   const messages=blocks.flat()
   teamCheck(messages.length,'没有可导出的用户与助手文字')
   return {title:String(chat.title||'对话').slice(0,240),messages}
  }
  const sequence=page.items[0]?.sequence
  teamCheck(epoch!=null&&Number.isSafeInteger(sequence)&&(!cursor||sequence<cursor.sequence),'无法继续读取历史，请稍后重试')
  cursor={epoch,sequence}
 }
 throw Error('会话超过导出上限，请选择更短的会话')
}

export function teamHomePort(rpc,hash){
 async function home(id,projectId){
  const bots=(await rpc('bots.list')).bots.filter(x=>x.id===id&&(!x.hostId||x.hostId==='local'))
  const bot=bots[0]
  teamCheck(bots.length===1&&bot.folderWorkspaceId&&(!projectId||bot.projectId===projectId),'无法核对 Bot 与目标项目的本机关联')
  const worktree='id:folder:'+bot.folderWorkspaceId
  const file=(method,relativePath,opts={})=>rpc('files.'+method,{worktree,relativePath,...opts})
  const ls=async path=>{
   const list=await file('readDir',path,{followSymlinks:false})
   teamCheck(Array.isArray(list)&&list.length<6000,'目录过大或不可用')
   return list
  }
  function safe(entry,dir){
   teamCheck(!entry.isSymlink&&!entry.isSymbolicLink&&entry.isDirectory===dir,'路径中含链接或遇到同名文件')
  }
  async function lookup(path,create=false,exclusive=false){
   let dir=''
   for(const part of path?teamPath(path).split('/'):[]){
    const entry=(await ls(dir)).find(t=>t.name.toLowerCase()===part.toLowerCase())
    dir=dir?dir+'/'+part:part
    if(entry){
     safe(entry,true)
     teamCheck(!exclusive||dir!==path,'已存在同名技能，未覆盖')
    }else if(create){
     teamCheck((await file('createDirNoClobber',dir))?.ok,'无法创建 '+dir)
    }else return null
   }
   return ls(dir)
  }
  async function exists(path){
   const parts=teamPath(path).split('/'),name=parts.pop()
   const entry=(await lookup(parts.join('/')))?.find(e=>e.name.toLowerCase()===name.toLowerCase())
   if(entry)safe(entry,false)
   return !!entry
  }
  async function read(path,binary=false,limit=1024*1024){
   teamCheck(await exists(path),'文件不存在或已变更 · '+path)
   let offset=0,raw=''
   while(true){
    const chunk=await file('readChunk',path,{offset,length:196608})
    const bytes=atob(chunk.contentBase64)
    teamCheck(bytes.length===chunk.bytesRead&&(bytes.length||chunk.eof),'文件分块异常')
    offset+=bytes.length;teamCheck(offset<=limit,'文件超出上限 · '+path)
    raw+=bytes
    if(chunk.eof)break
   }
   if(binary)return btoa(raw)
   return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(raw,x=>x.charCodeAt(0)))
  }
  async function write(path,content,prior,binary=false){
   const dir=teamPath(path).split('/').slice(0,-1).join('/')
   if(dir)await lookup(dir,true)
   const current=await exists(path)
   teamCheck(prior===undefined?!current:current,'文件已变化或重名 · '+path)
   let result
   if(binary){
    teamCheck(prior===undefined&&path.startsWith('skills/'),'二进制文件只允许写入新技能')
    result=await file('writeBase64',path,{contentBase64:content})
   }else result=await file('writeIfUnchanged',path,{content,diskPrecondition:{expectedSignature:hash(prior??''),allowMissing:prior===undefined,requireLosslessUtf8:true}})
   teamCheck(result?.ok&&await read(path,binary,teamLimit)===content,'写入未确认 · '+path)
  }
  async function walk(root,filter,cap){
   const files=[]
   let visited=0
   async function visit(dir){
    for(const e of await lookup(dir)??[]){
     teamCheck(++visited<=cap,'文件过多，请精简后重试')
     if(['__pycache__','node_modules','.git','.cache','.DS_Store'].includes(e.name))continue
     const path=teamPath(dir+'/'+e.name)
     safe(e,!!e.isDirectory)
     if(e.isDirectory)await visit(path)
     else if(filter(path))files.push(path)
    }
   }
   await visit(root)
   return files
  }
  async function chats(){
   const result=await rpc('bots.chatTree',{botId:id})
   teamCheck(Array.isArray(result?.chats),'无法加载本机聊天列表')
   return result.chats.filter(c=>['home','side'].includes(c.origin)&&c.chatId&&!c.empty)
  }
  return {
   bot,lookup,exists,read,write,chats,
   memory:async()=>[...await exists('MEMORY.md')?['MEMORY.md']:[],...await walk('memory',p=>/\.md$/i.test(p),320)],
   skills:async()=> (await lookup('skills')??[]).filter(e=>e.isDirectory&&!e.isSymlink&&!e.isSymbolicLink&&!e.name.startsWith('.')).map(e=>e.name),
   async skill(name){
    teamCheck(!teamPath(name).includes('/'))
    const root='skills/'+name,files=[]
    let total=0
    for(const p of await walk(root,()=>true,600)){
     const path=p.slice(root.length+1),binary=teamBinary.test(path)
     const v=await read(p,binary,binary?4*1024*1024:1024*1024)
     total+=v.length;teamCheck(total<=teamLimit,'单个技能过大')
     files.push({path,...binary?{base64:v}:{text:v}})
    }
    return {name,files}
   },
   async chat(key){
    const current=(await chats()).find(c=>c.chatId===key)
    teamCheck(current,'会话归属已变化')
    return teamTranscript(rpc,current)
   },
   archives:async()=> (await lookup('team-archives')??[]).filter(e=>!e.isDirectory&&!e.isSymlink&&/^[0-9a-f]{64}\.json$/.test(e.name)).map(e=>e.name),
   async archive(name){
    teamCheck(/^[0-9a-f]{64}\.json$/.test(name))
    const text=await read('team-archives/'+name,false,teamLimit)
    teamCheck(await teamDigest(text)===name.slice(0,-5),'存档校验失败')
    return teamValidate([{name:'archive',skills:[],memory:[],chats:[JSON.parse(text)]}])[0].chats[0]
   }
  }
 }
 return home
}
export function teamIdentity(bot){
 const result={}
 if(/^mascot:[\w-]{1,48}$/.test(bot.avatar))result.avatar=bot.avatar
 if(bot.agent==='codex'){
  if(teamToken(bot.launch?.model))result.model=bot.launch.model
  const effort=bot.launch?.options?.reasoningEffort??bot.launch?.options?.effort
  if(/^(minimal|low|medium|high|xhigh|max|ultra)$/.test(effort))result.effort=effort
 }
 return result
}
export async function teamInstall(b,home,fresh){
 teamValidate([b])
 teamCheck(fresh||(!b.role&&!b.bot),'已有成员只能补充经验、技能和聊天存档')
 const tasks=[],dirs=[]
 const addText=async(path,text)=>{
  const old=await home.read(path)
  if(old!==text)tasks.push([path,text,old])
 }
 if(b.role)await addText('SOUL.md',b.role)
 if(b.skills.length){
  const existing=(await home.lookup('skills')??[]).map(e=>e.name.toLowerCase())
  for(const skill of b.skills){
   teamCheck(!existing.includes(skill.name.toLowerCase()),'已有同名技能 '+skill.name+'，请取消勾选或换目标')
   const dir='skills/'+skill.name
   dirs.push(dir)
   for(const f of [...skill.files].sort((a,b)=>Number(a.path==='SKILL.md')-Number(b.path==='SKILL.md'))){
    tasks.push([dir+'/'+f.path,f.text??f.base64,undefined,f.base64!==undefined])
   }
  }
 }
 for(const log of b.chats){
  const body=JSON.stringify(log),path='team-archives/'+await teamDigest(body)+'.json'
  if(await home.exists(path))teamCheck(await home.read(path,false,teamLimit)===body,'存档内容冲突')
  else tasks.push([path,body])
 }
 if(b.memory.length){
  const before=await home.read('MEMORY.md')
  let after=before
  for(const f of [...b.memory].sort((a,b)=>Number(b.path==='MEMORY.md')-Number(a.path==='MEMORY.md'))){
   if(f.path==='MEMORY.md'){
    if(fresh)after=f.text
    else if(!after.includes(f.text.trim()))after+='\n\n'+f.text.trim()+'\n'
   }else{
    const path=f.path
    if(await home.exists(path))teamCheck(await home.read(path)===f.text,'同名经验冲突 · '+path)
    else tasks.push([path,f.text])
    if(!after.includes(path))after+='\n- '+path+'\n'
   }
  }
  teamCheck(teamText.encode(after).length<=1048576,'长期经验合并后过大')
  if(after!==before)tasks.push(['MEMORY.md',after,before])
 }
 let written=0
 try{
  for(const dir of dirs)await home.lookup(dir,true,true)
  for(const task of tasks){await home.write(...task);written++}
 }catch(e){throw Error('已写入 '+written+' 个文件。请核对目标后再继续。'+e.message)}
 return written
}
