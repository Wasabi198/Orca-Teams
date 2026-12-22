import test from 'node:test'
import assert from 'node:assert/strict'
import {bubbleSamples,createChime} from '../src/chime.mjs'
import {completionCue} from '../src/chime-main.mjs'

test('bubble is bounded, smooth at both ends and audibly distinct',()=>{
 const kinds=['bubble','soft','pair','glass','pop','round'].map(k=>bubbleSamples(48000,k))
 for(const wave of kinds){
   assert.ok(wave.length<=48000*.6)
   assert.equal(wave[0],0)
   assert.ok(Math.abs(wave.at(-1))<1e-6)
   assert.ok(wave.every(v=>Math.abs(v)<.7))
 }
 assert.notDeepEqual(kinds[0],kinds[1])
 assert.ok(kinds[2].some((v,i)=>i>8500&&Math.abs(v)>.1))
})
test('new presets reach the peak sooner with a brighter onset than the original',()=>{
 const profile=kind=>{
   const x=bubbleSamples(48000,kind)
   let peak=0,energy=0,delta=0
   for(let i=1;i<x.length;i++){
     if(Math.abs(x[i])>Math.abs(x[peak]))peak=i
     energy+=x[i]**2
     delta+=(x[i]-x[i-1])**2
   }
   return {peak,brightness:delta/energy}
 }
 const old=profile('round')
 for(const name of ['bubble','glass','pop']){
   const tone=profile(name)
   assert.ok(tone.peak<old.peak/2)
   assert.ok(tone.brightness>old.brightness*1.7)
 }
})
test('only successful, unique completions send scope ids',()=>{
 const cue=completionCue(),received=[]
 const win={webContents:{isDestroyed:()=>false,isCrashed:()=>false,send:(...args)=>received.push(args)}}
 const event={notificationId:'a',worktreeId:'folder:1',agentState:'done',source:'agent-task-complete',agentLastAssistantMessage:'not forwarded'}
 for(const patch of [{agentState:'blocked'},{source:'terminal-bell'},{agentTurnOutcome:'failed'}])cue({...event,...patch},win,9)
 cue(event,win,20);cue(event,win,30)
 assert.deepEqual(received,[['orca-teams:complete',['folder:1']]])
})
test('mute, replay prevention, persisted volume and preview',async()=>{
 let persisted,receive,plays=0,volume
 const settings={getItem:()=>persisted,setItem:(k,v)=>persisted=v}
 const ctx={createBuffer:()=>({getChannelData:()=>new Float32Array(48000)}),
   createBufferSource:()=>({start:()=>plays++,stop(){},connect(){}}),
   createGain:()=>({gain:{set value(v){volume=v}},connect(){}})}
 const chime=createChime({onComplete(fn){receive=fn}},settings,()=>ctx)
 assert.equal(chime.prefs().volume,40)
 chime.save({enabled:false});receive(['folder:b'])
 chime.save({enabled:true,volume:0});receive([])
 chime.save({volume:35,muted:['folder:a']});receive(['folder:a'])
 assert.equal(plays,0)
 receive(['folder:b']);receive(['folder:c'])
 assert.equal(plays,1)
 assert.equal(volume,.35)
 await chime.play(chime.prefs())
 assert.equal(plays,2)
 assert.equal(createChime(null,settings).prefs().volume,35)
})
