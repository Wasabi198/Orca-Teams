import test from 'node:test'
import assert from 'node:assert/strict'
import {kitInstaller} from '../src/skills.mjs'
import {provision} from '../src/core.mjs'
function fixture(){
 const folders=new Set(['/home']),disk=new Map(),writes=[]
 const get=()=>({fetchFolderWorkspaces:async()=>{},folderWorkspaces:[{id:'local-test',folderPath:'/home'}]})
 const tools={
   join:(a,b)=>a+'/'+b,
   dir:async(_,p)=>[...folders].filter(d=>d.startsWith(p+'/')&&!d.slice(p.length+1).includes('/')).map(d=>({name:d.split('/').at(-1),isDirectory:true})),
   mkdir:async(_,p)=>folders.add(p),
   read:async({filePath:p})=>{if(!disk.has(p))throw Error('missing');return {content:disk.get(p)}},
   missing:e=>e.message==='missing',hash:()=>0,
   write:async(c,path,data,_,guard)=>{
     assert.ok(guard.allowMissing)
     assert.equal(c.worktreeId,'folder:local-test')
     if(disk.has(path))throw Error('exists')
     writes.push(path);disk.set(path,data);return {ok:true}
   }
 }
 const bot={id:'b',name:'镇秘书',projectId:'a',folderWorkspaceId:'local-test'}
 const install=kitInstaller(get,tools,async()=>({bots:[bot]}))
 const params={...bot,project:{id:'a',name:'镇'},role:'秘书',purpose:'核实证据'}
 return {install,params,disk,writes,bot}
}
test('岗位技能只安装到已核实成员的 Home，复跑保留笔记',async()=>{
 const {install,params,disk,writes}=fixture()
 await install(params)
 assert.equal(writes.length,2)
 assert.ok(disk.get(writes[0]).includes('核实证据'))
 disk.set(writes[1],'已写入一条经验')
 await install(params)
 assert.equal(writes.length,2);assert.equal(disk.get(writes[1]),'已写入一条经验')
 disk.set(writes[0],'手工改动')
 await assert.rejects(install(params),/保留/);assert.equal(disk.get(writes[0]),'手工改动')
})
test('禁止跨项目写入和重名成员接管',async()=>{
 const {install,params,writes}=fixture()
 await assert.rejects(install({...params,id:'other'}),/绑定/)
 await assert.rejects(install({...params,project:{id:'b'}}),/绑定/)
 assert.equal(writes.length,0)
})
test('安装失败后只补技能，不会再次创建 Bot',async()=>{
 const data=[],ids=new Map()
 const plan={project:{id:'a',key:'a',name:'镇',sources:[{host:'local'}],host:'local'},prefix:'镇',roles:[['秘书','核实证据']],skills:true}
 const ctx={list:async()=>data,create:async p=>{data.push({...p,id:'b',kind:'bot'});return data[0]},save:(k,v)=>ids.set(k,v),receipt:k=>ids.get(k),stage(){},install:async()=>{throw Error('中断')}}
 await assert.rejects(provision(plan,ctx),/中断/)
 ctx.install=fixture().install
 assert.deepEqual(await provision(plan,ctx),['b'])
 assert.equal(data.length,1)
})
