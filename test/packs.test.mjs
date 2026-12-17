import test from 'node:test'
import assert from 'node:assert/strict'
import {teamEncode,teamDecode,teamRead,teamGroups,teamHomePort,teamInstall,teamTranscript,teamValidate,teamPath,teamIdentity} from '../src/packs.mjs'
const sample=()=>({name:'示例成员',bot:{model:'sample-model',effort:'high',avatar:'mascot:A1'},role:'审校',
 memory:[{path:'MEMORY.md',text:'领域结论'},{path:'memory/a.md',text:'结构经验'}],
 skills:[{name:'sample',files:[{path:'SKILL.md',text:'# sample'},{path:'data/tool.py',text:'print("example")'},{path:'data/icon.png',base64:'AQID'}]}],
 chats:[{title:'档案',messages:[{role:'user',text:'开始'},{role:'assistant',text:'收到'}]}]})
const blob=bytes=>new File([bytes],'bundle.orcateam')
test('single file, multi bot, unicode and binary round trip',async()=>{
 const bundle=[sample(),{...sample(),name:'示例二'}]
 const bytes=await teamEncode(bundle)
 assert.deepEqual(await teamDecode(blob(bytes)),bundle)
 const broken=JSON.parse(new TextDecoder().decode(bytes));broken.bots[0].name='改名'
 await assert.rejects(teamDecode(blob(JSON.stringify(broken))),/完整性/)
 await assert.rejects(teamDecode(new File([bytes],'archive.zip')))
 await assert.rejects(teamDecode(blob('not a package')))
})
test('reject unsafe paths, unsupported versions, conflicting names and secret fields',async()=>{
 for(const p of ['../a','a/../b','a\\b','con.txt','aux','D:/x','hello.','/data','x:stream','.git/foo','COM1/x','A//B','a/.env','b/node_modules/x','x/secret'])assert.throws(()=>teamPath(p),p)
 for(const mutate of [b=>b.bot.launch={},b=>b.role='password = example12345',b=>b.skills[0].files[0].path='foo.md',b=>b.skills[0].files[1].path='x.exe',b=>b.memory[0].path='AGENTS.md',b=>b.chats[0].messages[0].role='system',b=>b.skills[0].files[1].path='skill.MD',b=>b.skills[0].files[1].path='skill.md/tool.py',b=>b.bot.command='noop',b=>b.skills[0].name='../../oops',b=>b.memory[0].text='字'.repeat(370000)]){
  const b=sample();mutate(b);assert.throws(()=>teamValidate([b]))
 }
 assert.throws(()=>teamValidate([sample(),sample()]))
 const pack=JSON.parse(new TextDecoder().decode(await teamEncode([sample()])))
 await assert.rejects(teamDecode(blob(JSON.stringify({...pack,version:88}))))
 assert.deepEqual(teamIdentity({agent:'codex',launch:{model:'demo',options:{effort:'high',unsafe:'example'}},permissionMode:'x',members:['x']}),{model:'demo',effort:'high'})
})
test('history pages oldest first, no tool calls, reasoning, attachments or duplicate items',async()=>{
 const line=(n,role)=>({sequence:n,body:{kind:'message',role,blocks:[{type:'text',text:String(n)},{type:'image-ref',text:'hidden'}]}})
 const log=await teamTranscript(async(method,r)=>{
  assert.equal(method,'agentSession.history');assert.equal(r.sessionId,'current')
  const past=r.direction==='before'
  if(past)assert.deepEqual(r.cursor,{epoch:'a',sequence:5})
  return {ok:true,page:{epoch:'a',hasOlder:!past,hasNewer:past,items:past?[line(1,'user'),line(2,'reasoning'),line(3,'system'),{sequence:4,body:{kind:'tool-call'}},line(5,'assistant')]:[line(5,'assistant')]}}
 },{title:'两页',chatId:'old',liveSessionId:'current'})
 assert.deepEqual(log.messages,[{role:'user',text:'1'},{role:'assistant',text:'5'}])
 await assert.rejects(teamTranscript(async()=>({ok:true,page:{hasOlder:true,items:[]}}),{chatId:'one'}))
})
function fixture(){
 const store=new Map([['SOUL.md','默认'],['MEMORY.md','早期'],['memory',null]])
 const links=new Set()
 const writes=[]
 const bot={id:'b',name:'demo',projectId:'p',folderWorkspaceId:'w'}
 const rpc=async(method,args)=>{
  if(method==='bots.list')return {bots:[bot]}
  if(method==='bots.chatTree')return {chats:[{origin:'home',chatId:'home'},{origin:'automation',chatId:'job'}]}
  assert.equal(args.worktree,'id:folder:w')
  const p=args.relativePath
  if(method==='files.readDir'){
   assert.equal(args.followSymlinks,false)
   const start=p?p+'/':''
   return [...store].filter(([path])=>path.startsWith(start)&&!path.slice(start.length).includes('/')).map(([path,val])=>({name:path.slice(start.length),isDirectory:val===null,isSymlink:links.has(path)}))
  }
  if(method==='files.readChunk'){
   const v=Buffer.from(store.get(p)),part=v.subarray(args.offset,args.offset+args.length)
   return {contentBase64:part.toString('base64'),bytesRead:part.length,eof:args.offset+part.length===v.length}
  }
  writes.push(p)
  if(method==='files.createDirNoClobber'){assert(!store.has(p));store.set(p,null)}
  else if(method==='files.writeIfUnchanged'){
   assert.equal(args.diskPrecondition.expectedSignature,store.get(p)??'')
   store.set(p,args.content)
  }else if(method==='files.writeBase64'){assert(!store.has(p));store.set(p,Buffer.from(args.contentBase64,'base64'))}
  else throw Error(method)
  return {ok:true}
 }
 return {store,writes,links,open:teamHomePort(rpc,s=>s)}
}
test('local project binding, direct install, no cache, role last in skill, readable archives',async()=>{
 const f=fixture(),b=sample()
 await assert.rejects(f.open('b','wrong'));await assert.rejects(f.open('missing'))
 const home=await f.open('b','p')
 assert.equal((await home.chats()).length,1)
 b.skills[0].files[1].text='abcd'.repeat(80000)
 await teamInstall(b,home,true)
 assert.equal(f.store.get('SOUL.md'),b.role)
 assert.match(f.store.get('MEMORY.md'),/领域结论/)
 assert.deepEqual(await home.memory(),['MEMORY.md','memory/a.md'])
 assert(f.writes.indexOf('skills/sample/SKILL.md')>f.writes.indexOf('skills/sample/data/tool.py'))
 assert.deepEqual((await home.skill('sample')).files.sort((a,b)=>a.path.localeCompare(b.path)),b.skills[0].files.sort((a,b)=>a.path.localeCompare(b.path)))
 const logs=await home.archives()
 assert.equal(logs.length,1);assert.deepEqual(await home.archive(logs[0]),b.chats[0])
 assert(![...f.store.keys()].some(p=>/tmp|cache|\.orcateam/.test(p)))
 await assert.rejects(teamInstall(b,home,true),/同名技能/)
})
test('existing target: never replace identity, roles, edited notes or linked destinations',async()=>{
 const f=fixture(),home=await f.open('b'),b=sample()
 await assert.rejects(teamInstall(b,home,false))
 delete b.bot;delete b.role;b.skills=[]
 f.store.set('memory/a.md','别的经验')
 await assert.rejects(teamInstall(b,home,false),/冲突/)
 assert.equal(f.writes.length,0)
 f.links.add('memory')
 await assert.rejects(teamInstall(b,home,false),/链接/)
 f.links.clear();f.store.delete('memory/a.md')
 await teamInstall(b,home,false)
 const prev=f.writes.length
 await teamInstall(b,home,false)
 assert.equal(f.writes.length,prev)
 assert.match(f.store.get('MEMORY.md'),/^早期/);assert.equal(f.store.get('SOUL.md'),'默认')
})
test('v1 remains compatible, v2 group references are hashed, ordered and scoped to the package',async()=>{
 const users=[sample(),{...sample(),name:'第二位'},{...sample(),name:'第三位'}]
 const legacy=await teamEncode(users)
 assert.equal(JSON.parse(new TextDecoder().decode(legacy)).version,1)
 assert.deepEqual(await teamRead(blob(legacy)),{bots:users,groups:[]})
 const groups=[{name:'A',members:[0,2]},{name:'B',members:[1,2]}]
 const raw=await teamEncode(users,groups)
 assert.deepEqual(await teamRead(blob(raw)),{bots:users,groups})
 const changed=JSON.parse(new TextDecoder().decode(raw))
 changed.groups[0].members.reverse()
 await assert.rejects(teamRead(blob(JSON.stringify(changed))),/完整性/)
})
test('block dangling references, local identifiers and group collisions',()=>{
 const bots=[sample(),{name:'能力包',memory:sample().memory,skills:[],chats:[]}]
 for(const members of [[],[0,0],[0,2],[-1],[1],['0'],[0.5]])assert.throws(()=>teamGroups(bots,[{name:'test',members}]))
 const g={name:'group',members:[0]}
 for(const changed of [{...g,botIds:['a']},{...g,name:bots[0].name},{...g,sessionId:'old'}])assert.throws(()=>teamGroups(bots,[changed]))
 assert.throws(()=>teamGroups(bots,[g,g]))
})
