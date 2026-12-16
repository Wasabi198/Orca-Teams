import test from 'node:test'
import assert from 'node:assert/strict'
import {sid,catalog,initial,assign,groups,LOOSE,COMMON,provision,rolesFromText,payload,loadState,orderBefore} from '../src/core.mjs'
const s={projects:[{id:'a',displayName:'项目1',sourceRepoIds:['src-1']},{id:'b',displayName:'项目2',sourceRepoIds:['src-2']}],repos:[{id:'src-1'},{id:'src-2'}],worktreesByRepo:{'src-1':[{id:'work',name:'测试'}]},folderWorkspaces:[]}
const bot={id:'b1',name:'工程',hostId:'local',projectId:'a'}
const d=catalog(s,[{kind:'bot',bot},{kind:'bot',bot:{...bot,id:'b2',projectId:null}},{kind:'group',group:{id:'g1',name:'群聊'}}],[{bot,status:'working',unread:true}])
const [A,B]=d.projects,[X,Y,G]=d.members
test('合并项目和工作区，同时保留重名身份',()=>{
 assert.equal(groups(d,initial()).length,4)
 assert.deepEqual(groups(d,initial())[0].work.map(x=>x.id),['work'])
 assert.deepEqual(groups(d,initial()).at(-1).items,[Y,G])
 assert.notEqual(sid('bot','local','a'),sid('bot','remote','a'))
})
test('共享、专属、移出和状态汇总',()=>{
 let t=assign(initial(),X,B.key,'share')
 t=assign(t,G,A.key)
 t.secretaries[A.key]=X.key
 assert.deepEqual(groups(d,t).map(p=>p.busy),[1,1,1,0])
 t=assign(t,X,B.key)
 assert.equal(t.secretaries[A.key],undefined)
 assert.equal(groups(d,t)[0].items[0].kind,'group')
 assert.equal(groups(d,assign(t,X,LOOSE)).at(-1).items.length,2)
 assert.equal(groups(d,assign(t,X,COMMON))[2].items.length,1)
})
test('折叠持久化，搜索临时展开，移除项目后显示未分类',()=>{
 const t=initial();t.collapsed[A.key]=true
 assert.ok(groups(d,loadState(JSON.stringify(t)))[0].folded)
 assert.equal(groups(d,t,'工程')[0].folded,false)
 assert.equal(groups({...d,projects:[]},t).at(-1).items.length,3)
 assert.deepEqual(orderBefore(['1','2'],'2','1'),['2','1'])
 assert.throws(()=>loadState('{"v":22}'))
})
test('模板校验，禁止无本机来源的绑定',()=>{
 assert.throws(()=>rolesFromText('美术|画图\n美术|上色'))
 assert.throws(()=>payload('甲','乙',{...A,sources:[]}))
 const input=payload('甲','工作',A)
 assert.equal(input.projectId,'a')
 assert.ok(!input.permissionMode && !input.launch)
})
test('中断续建不会重复创建、不会接管重名成员',async()=>{
 const plan={project:A,prefix:'海岸',roles:rolesFromText('秘书 | 调度\n策划 | 编排'),room:true}
 const pool=[],ledger=new Map()
 let interrupted=true
 const create=async(input,kind='bot')=>{
   if(input.name==='海岸策划'&&interrupted){interrupted=false;throw Error('网络中断')}
   const item={...input,id:String(pool.length),kind};pool.push(item);return item
 }
 const ctx={list:async()=>pool,receipt:k=>ledger.get(k),create,group:o=>create(o,'group'),save:(k,id)=>ledger.set(k,id),stage:()=>{}}
 await assert.rejects(provision(plan,ctx),/中断/)
 await provision(plan,ctx);await provision(plan,ctx)
 assert.equal(pool.length,3);assert.deepEqual(pool[2].botIds,['0','1'])
 ledger.clear()
 await assert.rejects(provision(plan,ctx),/已存在/)
})
