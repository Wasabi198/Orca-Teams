import test from 'node:test'
import assert from 'node:assert/strict'
import {teamUpdater} from '../src/update.mjs'
import path from 'node:path'
function setup(result,action=0,fail=false){
  const calls=[],dialogs=[]
  const u=teamUpdater({path,core:'1.4.310',version:'0.2.2',
    env:{ORCA_TEAMS_ROOT:'E:/Teams',ORCA_TEAMS_PYTHON:'python',ORCA_TEAMS_STOCK:'stock'},
    child:{execFile(exe,args,options,done){
      assert.equal(options.windowsHide,true)
      assert.equal(options.env.LOCALAPPDATA,'stock')
      calls.push(args.slice(3))
      done(fail?Error('ENOENT app-update.yml'):null,JSON.stringify(result))
    }},
    electron:{BrowserWindow:{getFocusedWindow:()=>null},app:{isPackaged:true,once(){}},dialog:{
      async showMessageBox(o){dialogs.push(o);return {response:action}}
    }}})
  return {u,calls,dialogs}
}
test('only approved compatible upgrades can stage a signed tag',async()=>{
  for(const response of [0,1]){
    const {u,calls,dialogs}=setup({mode:'available',latest:'0.2.3',core:'1.4.310',oid:'tag'},response)
    await u.check()
    assert.equal(dialogs[0].buttons.length,2)
    if(response===0)assert.deepEqual(calls[1],['install','0.2.2','0.2.3','tag'])
    else assert.equal(calls.length,1)
  }
})
test('offline, incompatible or unsigned builds never install',async()=>{
  for(const mode of ['offline','unverified','incompatible','current']){
    const {u,calls,dialogs}=setup({mode,latest:'0.2.3',official:'1.4.318',core:'1.4.311'})
    await u.check()
    assert.deepEqual(dialogs[0].buttons,['关闭'])
    assert.equal(calls.length,1)
  }
})
test('no raw updater error and fallback from queued release',async()=>{
  const failed=setup({},0,true)
  await failed.u.check()
  assert.doesNotMatch(JSON.stringify(failed.dialogs),/ENOENT|app-update/)
  const {u,calls}=setup({mode:'restart',previous:'0.2.2',active:'0.2.3'})
  await u.check()
  assert.deepEqual(calls[1],['restore','0.2.2'])
})
test('silent background checks honor the opt-out and never install',async()=>{
  for(const enabled of [true,false]){
    const {u,calls,dialogs}=setup({mode:'available',latest:'0.2.3'})
    u.start({getEffectiveAutomaticUpdateMode:()=>enabled?'notify':'off'})
    assert.equal(u.status(),undefined)
    await u.check(true)
    assert.equal(calls.length,Number(enabled))
    assert.equal(u.status(),enabled?'available':undefined)
    assert.equal(dialogs.length,0)
  }
})
