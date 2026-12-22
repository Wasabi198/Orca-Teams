export function teamUpdater({electron, child, path, env, core, version}) {
  const {dialog, BrowserWindow, app}=electron
  const root=env.ORCA_TEAMS_ROOT
  let busy, last, started=false, timer, policy
  function invoke(...args) {
    return new Promise((resolve,reject)=>{
      if(!root||!env.ORCA_TEAMS_PYTHON||!env.ORCA_TEAMS_STOCK) return reject(Error('launcher'))
      const local=path.join(root,'.local')
      child.execFile(env.ORCA_TEAMS_PYTHON,['-I','-B',path.join(root,'scripts','teams_update.py'),args[0],version,...args.slice(1)],{
        cwd:root,windowsHide:true,timeout:args[0]==='install'?290000:100000,
        env:{...env,LOCALAPPDATA:env.ORCA_TEAMS_STOCK,TEMP:local,TMP:local}
      },(err,out)=>{
        if(err)return reject(err)
        try{resolve(JSON.parse(out))}catch(e){reject(e)}
      })
    })
  }
  function message(title,detail,buttons=['知道了']) {
    const options={type:'info',title:'Orca Teams · 更新管理',message:title,detail,buttons,
      defaultId:buttons.length-1,cancelId:buttons.length-1,noLink:true}
    const win=BrowserWindow.getFocusedWindow()
    return win?dialog.showMessageBox(win,options):dialog.showMessageBox(options)
  }
  function describe(r) {
    const lines=[
      'Teams   '+version+'  ·  GitHub '+(r.latest||'未查到版本'),
      '当前内核   '+core+'  ·  本机官方版 '+(r.installed||'未找到')+'  ·  官方最新 '+(r.official||'暂时无法查询')
    ]
    if(r.phase==='reverted')lines.push('当前已恢复到保留版本。')
    if(r.mode==='offline')lines.push('无法读取 Teams 标签，请检查网络和 GitHub 仓库访问权限。')
    if(r.mode==='unverified')lines.push('未取得签名有效的版本，已停止升级。请稍后重试。')
    if(r.mode==='incompatible')lines.push('此版本需要本机安装 Orca '+r.core+'，当前无法组装，继续使用原版 Teams。')
    if(r.mode==='restart')lines.push('已选择 Teams '+r.active+'，从托盘退出后重新打开 Start-Teams.exe 生效。')
    if(r.mode==='available')lines.push('将用本机 Orca '+r.core+' 组装独立副本，保留当前程序以便回退。不会替换官方安装或复制聊天资料。')
    if(r.official&&r.official!==core&&r.core!==r.official)lines.push('官方 '+r.official+' 尚未在此版本中适配，暂不切换内核。')
    return lines.join('\n\n')
  }
  async function run(auto) {
    if(policy?.isTeamUpdatesDisabled?.()) {
      if(!auto)await message('组织策略已禁用更新','当前版本保持不变。')
      return
    }
    if(auto&&(!started||policy?.getEffectiveAutomaticUpdateMode?.()==='off'))return
    const r=await invoke('check')
    last=r
    if(auto)return
    const buttons=[]
    if(r.mode==='available')buttons.push('升级至 '+r.latest)
    if(r.previous&&r.phase!=='trying')buttons.push('恢复到 '+r.previous)
    buttons.push('关闭')
    const label={available:'有可用的 Teams 更新',current:'Teams 已是当前可用版本',restart:'等待重新启动',
      incompatible:'等待兼容的内核',offline:'版本检查未完成',unverified:'更新验证未通过'}
    const action=buttons[(await message(label[r.mode]||'版本检查',describe(r),buttons)).response]
    if(!action||action==='关闭'||policy?.isTeamUpdatesDisabled?.())return
    const restore=action.startsWith('恢复')
    if(restore)await invoke('restore')
    else await invoke('install',r.latest,r.oid)
    last={mode:'restart'}
    await message(restore?'已选择保留版本':'新版已验证，等待重启','请先保存工作，从托盘退出后重新打开 Start-Teams.exe。当前窗口可以继续使用。')
  }
  function check(auto=false) {
    if(busy)return auto?busy:busy.then(()=>check(false))
    busy=run(auto).catch(async()=>{
      if(!auto)await message('更新未完成','当前客户端仍可用。请使用 Start-Teams.exe 启动，检查 Git、Python、Node.js、网络及磁盘空间，再重新尝试。')
    }).finally(()=>{busy=null})
    return busy
  }
  function start(manager) {
    if(started||!root||!app.isPackaged)return
    started=true
    policy=manager
    if(env.ORCA_TEAMS_TRIAL==='1'){
      let elapsed=0
      const health=setInterval(()=>{
        const win=manager.getMainWindow?.()
        if(win&&!win.isDestroyed()&&!win.webContents.isCrashed()&&!win.webContents.isLoadingMainFrame()&&win.webContents.getURL()){
          clearInterval(health)
          invoke('ready').catch(()=>{})
        }else if(++elapsed>=12)clearInterval(health)
      },10000)
      health.unref()
    }
    const poll=()=>{check(true);timer=setTimeout(poll,43200000);timer.unref()}
    timer=setTimeout(poll,45000)
    timer.unref()
    app.once('before-quit',()=>clearTimeout(timer))
  }
  return {start,check,status:()=>busy?'busy':last?.mode,mainWindow:()=>policy?.getMainWindow?.()}
}
