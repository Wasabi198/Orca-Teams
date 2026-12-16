// Only provision homes with matching creation receipts. Existing content wins.
export function roleFiles(role,purpose,project){
 const display=(role+' / '+project.name).replace(/[\r\n]/g,' ').slice(0,100)
 return {
  'SKILL.md':[
   '---','name: orca-team-role','description: '+JSON.stringify('执行 '+display+' 的岗位任务、核对依据并交接成果。'),'---',
   '# '+display,'',purpose.trim(),'',
   '## 开始前','读取所属项目的 AGENTS.md 和已有知识库索引。先确认任务范围、单一文件负责人和待验证事项。优先复用经过确认的经验。',
   '本岗用 [经验索引](notes.md) 指向项目证据。项目与本地岗位资料分开存放。不要复制口令、账号资料或完整对话。',
   '## 实施与交接','只修改获分工的目标。优先保留可复现输入和实际输出，分清自动检查、实机检查和人工验收。',
   '交回版本、变更位置、证据、未测范围、阻塞与下一位负责人。仅在新证据改变后续决策时合并经验，避免逐次重复。'
  ].join('\n')+'\n',
  'notes.md':'# '+display+' · 经验索引\n\n只保存适用条件、结论和证据路径。新证据优先更新相同问题的记录。\n'
 }
}
export function kitInstaller(get,tools,list){
 return async ({id,name,role,purpose,project})=>{
  const bot=(await list()).bots.filter(b=>b.id===id&&b.name===name)
  if(bot.length!==1||!bot[0].folderWorkspaceId||bot[0].projectId!==project.id)throw Error('未核实新成员的项目绑定，已暂停安装技能')
  await get().fetchFolderWorkspaces({})
  const homes=get().folderWorkspaces.filter(w=>w.id===bot[0].folderWorkspaceId&&(!w.hostId||w.hostId==='local'))
  if(homes.length!==1||!homes[0].folderPath)throw Error('未核实新成员的本机 Home')
  const home=homes[0].folderPath
  const path=(...parts)=>parts.reduce((a,b)=>tools.join(a,b),home)
  const context={worktreeId:'folder:'+homes[0].id,target:{kind:'local'},worktreePath:home}
  const ensure=async (dir,name)=>{
   const children=await tools.dir(context,dir)
   const f=children.find(x=>x.name.toLowerCase()===name)
   if(f && (f.isSymlink||f.isSymbolicLink||f.isDirectory===false||f.type==='file'))throw Error('检测到同名文件或链接，未继续')
   if(!f)await tools.mkdir(context,tools.join(dir,name),'directory')
  }
  await ensure(home,'skills')
  await ensure(path('skills'),'orca-team-role')
  for(const [file,content] of Object.entries(roleFiles(role,purpose,project))){
   const relativePath='skills/orca-team-role/'+file
   const filePath=path(relativePath)
   const read=async()=>(await tools.read({target:context.target,worktreeId:context.worktreeId,filePath,relativePath})).content
   let prior
   try{prior=await read()}catch(err){if(!tools.missing(err))throw err}
   if(prior!==undefined){
    if(prior!==content && file==='SKILL.md')throw Error('已保留自定义岗位技能，请核实版本')
    continue
   }
   const result=await tools.write(context,filePath,content,undefined,{expectedSignature:tools.hash(''),allowMissing:true})
   if(!result.ok||await read()!==content)throw Error('岗位技能写入未确认，稍后可续建')
  }
 }
}
