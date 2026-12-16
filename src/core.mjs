// IDs carry the kind and host. A display name never grants membership.
export const TEAM_KEY = 'orca-teams.ui.1'
export const COMMON = '@shared', LOOSE = '@loose'
export const sid = (kind, host, id) => JSON.stringify([kind, host || 'local', id])
export const game = [
  ['秘书','拆单、核对依赖和进度，集中交接证据。没有出品人决定不归档。'],
  ['策划','设计探索路线、环境叙事和风险收益，记录可玩验证。'],
  ['数值','设计资源预算和遭遇节奏，保留输入与复算方法。'],
  ['场景','搭建可探索空间，核对真实比例、支撑、风化和生活痕迹。'],
  ['灯光','打磨室内外光影层次，逐机位检查反射和移动稳定性。'],
  ['动画','核对骨骼、动作衔接和脚部接触，实机检查滑步。'],
  ['特效','制作环境动态和交互反馈，检查照明与渲染成本。'],
  ['摄影','记录同位对照和连续移动镜头，标注自动输入与采样条件。'],
  ['声音','处理空间声场、拟音和遮挡，区分测量与听感。'],
  ['工程','负责集成、构建、回归和回退。每个文件指定一位写入人。'],
  ['验收','按版本独立复现，列出证据和未测范围，不代替用户作决定。']
]
export const director = ['总秘书','按用户指定项目分派需求，汇总状态和待决项。项目分开记录。禁止跨项目转述私密内容。没有明确授权仅生成交接草稿，不发送或归档。']
export function initial(){
  return {v:1, membership:{}, order:[], collapsed:{}, aliases:{}, secretaries:{},
    chief:null, templates:[{name:'游戏开发组',roles:game}], journal:{}, pins:[]}
}
export function loadState(raw){
  if (!raw) return initial()
  const v=JSON.parse(raw)
  if(v.v!==1 || !Array.isArray(v.templates) || !Array.isArray(v.order) ||
     !['membership','collapsed','aliases','secretaries','journal'].every(k=>v[k] && typeof v[k]==='object')) throw Error('本地分类数据无法读取，已保留原数据')
  return {...initial(),...v}
}
export function catalog(s,entries,facts){
  const map=new Map(), native=new Map(), work=new Set(), byId=new Map()
  for(const f of facts) byId.set(sid('bot', f.bot.hostId,f.bot.id),f)
  const members=entries.map(e=>{
    const o=e.kind==='bot'?e.bot:e.group, host=o.hostId||'local'
    const key=sid(e.kind,host,o.id)
    const f=byId.get(key)
    if(o.folderWorkspaceId)work.add(o.folderWorkspaceId)
    return {key,kind:e.kind,host,id:o.id,name:o.name,raw:o,workspace:e.home,
      busy:['working','monitoring'].includes(f?.status), alert:!!f?.attention,
      unread:!!(f?.unread || e.home?.isUnread || o.isUnread),paused:!!o.paused}
  })
  const add=(id,name,host='local')=>{
    const key=sid('project',host,id)
    if(!map.has(key)) map.set(key,{key,id,name:name||id,host,work:[],sources:[]})
    return map.get(key)
  }
  for(const proj of s.projects||[]){
    if(!proj.id||!proj.displayName)continue
    const p=add(proj.id,proj.displayName)
    native.set(proj.id,p)
    for(const id of proj.sourceRepoIds||[])native.set(id,p)
  }
  for(const repo of s.repos||[]){
    const setup=(s.projectHostSetups||[]).find(x=>x.repoId===repo.id && (!repo.hostId||x.hostId===repo.hostId))
    const host=setup?.hostId||repo.hostId||repo.executionHostId||'local'
    const p=native.get(setup?.projectId)||native.get(repo.id)||add(setup?.projectId||repo.id,repo.displayName||repo.name,host)
    native.set(repo.id,p)
    p.sources.push({...repo,host})
    for(const w of s.worktreesByRepo?.[repo.id]||[]){
      if(w.archived || w.hostId && w.hostId!==host) continue
      p.work.push({id:w.id,name:w.displayName||w.name||w.branch||repo.displayName,host,type:'tree'})
    }
  }
  for(const w of s.folderWorkspaces||[]){
    if(work.has(w.id)||w.botId||w.archived)continue
    const p=native.get(w.projectId)||native.get(w.repoId)||native.get(w.sourceRepoId)
    if(p)p.work.push({id:w.id,host:w.hostId||p.host,type:'folder',name:w.displayName||w.name||p.name})
  }
  for(const x of members){
    const p=native.get(x.raw.projectId)
    x.defaultFolder=p?.key
  }
  return {projects:[...map.values()],members}
}
export function locate(x,state){
  return state.membership[x.key]??(x.defaultFolder?[x.defaultFolder]:[])
}
export function assign(state,x,to,mode='move'){
  let a=locate(x,state)
  const key=x.key
  if(mode==='remove')a=a.filter(v=>v!==to)
  else if(to===LOOSE)a=[]
  else if(mode==='share')a=[...new Set([...a,to])]
  else a=[to]
  const secretaries={...state.secretaries}
  for(const [id,who] of Object.entries(secretaries))if(who===key&&!a.includes(id))delete secretaries[id]
  return {...state,secretaries,membership:{...state.membership,[key]:a}}
}
export function orderBefore(order,id,before){
  const result=order.filter(x=>x!==id)
  const pos=result.indexOf(before)
  result.splice(pos<0?result.length:pos,0,id)
  return result
}
export function groups(data,state,term=''){
  const q=term.trim().toLowerCase(), match=x=>x.toLowerCase().includes(q)
  const order=k=>state.order.includes(k)?state.order.indexOf(k):Infinity
  const sort=(a,b)=>order(a.key)-order(b.key)
  const rows=[...data.projects].sort(sort).concat([{key:COMMON,name:'公共助手'},{key:LOOSE,name:'未分类'}])
  const visible=new Set(rows.map(p=>p.key))
  return rows.map(p=>{
    const name=state.aliases[p.key]||p.name
    const all=data.members.filter(x=>{
      const a=locate(x,state).filter(k=>visible.has(k))
      if(p.key===COMMON)return a.includes(COMMON)||a.length>1||x.key===state.chief
      if(p.key===LOOSE)return a.length===0 && x.key!==state.chief
      return a.includes(p.key)
    }).sort(sort)
    const keys=all.filter(x=>match(name)||match(x.name))
    const work=(p.work||[]).filter(x=>match(name)||match(x.name))
    return {...p,name,work,all,items:keys,folded:!q&&!!state.collapsed[p.key],
      busy:all.filter(x=>x.busy).length,unread:all.filter(x=>x.unread).length,
      attention:all.filter(x=>x.alert).length}
  }).filter(p=>match(p.name)||p.items.length||p.work.length)
}
export function rolesFromText(text){
  const roles=text.trim().split(/\r?\n/).filter(x=>x.trim()).map(line=>{
    let i=line.indexOf('|')
    if(i<1)throw Error('每行填写 岗位 | 任务说明')
    return [line.slice(0,i).trim(),line.slice(i+1).trim()]
  })
  if(!roles.length||roles.length>24||roles.some(([n,d])=>!n||n.length>20||!d||d.length>560))throw Error('请填写 1 至 24 个岗位，每项职责不超过 560 字')
  if(new Set(roles.map(([n])=>n.toLowerCase())).size!==roles.length) throw Error('岗位重名')
  return roles
}
export function payload(name,purpose,p){
  if(!name.trim() || name.length>48)throw Error('名称长度需为 1 至 48 个字符')
  if(p && (!p.sources?.some(x=>x.host==='local') || p.host!=='local'))throw Error('只向已确认的本机项目创建团队')
  const context=p?'仅服务于项目「'+p.name+'」。先查该项目 AGENTS.md 与知识库索引，复用已有经验。保留独立证据，按项目规则汇报，勿访问其他项目。':''
  return {name:name.trim(),agent:'codex',...(p?{projectId:p.id}:{}),seed:{purpose:(purpose+' '+context).trim()}}
}
export function digest(rows){
  return rows.filter(p=>p.id).map(p=>p.name+' · '+p.all.length+' 个成员和群聊，'+p.busy+' 忙，'+p.unread+' 未读，'+p.attention+' 待处理').join('\n')
}
// Persist a receipt after every successful operation. Unknown names never get adopted.
export async function provision(plan,ctx){
  const {project,prefix,roles,room,skills}=plan
  const names=roles.map(([n])=>prefix+n)
  const gid=prefix+'制作组'
  if(room && roles.length<2)throw Error('群聊需要至少两名成员')
  if(room && names.includes(gid))throw Error('群名与岗位冲突')
  const pool=await ctx.list()
  const tasks=roles.map(([role,desc],i)=>({role,kind:'bot',name:names[i],input:payload(names[i],desc+(skills?" 先阅读 skills/orca-team-role/SKILL.md。":""),project),purpose:desc}))
  if(room)tasks.push({role:'群聊',kind:'group',name:gid})
  for(const t of tasks){
    t.key=sid('receipt',project.key,t.name.toLowerCase())
    const id=ctx.receipt(t.key)
    const found=pool.filter(x=>x.name.toLowerCase()===t.name.toLowerCase())
    if(id && (found.length!==1||found[0].id!==id||found[0].kind!==t.kind)) throw Error(t.name+' 的记录与当前成员不符，请核对')
    if(!id&&found.length)throw Error(t.name+' 已存在，请换前缀或手动归类')
    t.id=id
  }
  const ids=[]
  for(const t of tasks){
    ctx.stage(t.name)
    if(!t.id){
      const result=t.kind==='bot'?await ctx.create(t.input):await ctx.group({name:t.name,botIds:ids.slice()})
      if(!result?.id)throw Error('未收到创建回执，请进入原版视图核对')
      t.id=result.id
      ctx.save(t.key,t.id,t.kind,t.role)
    }
    if(t.kind==='bot'){
      if(skills) await ctx.install({...t,project})
      ids.push(t.id)
    }
  }
  return ids
}
