// Short pitch lift, a rim transient and a separately decaying glass resonance.
function brightDrop(rate,kind){
 const glass=kind==='glass',pop=kind==='pop'
 const seconds=glass?.285:pop?.145:.205
 const out=new Float32Array(Math.round(seconds*rate))
 const hz=glass?1568:pop?1900:1661
 const rise=glass?.003:pop?.006:.008
 const depth=glass?.20:pop?.62:.46
 const decay=glass?.050:pop?.024:.036
 const rim=glass?3951:pop?3040:3520
 const strength=glass?.535:pop?.895:.738
 const tau=2*Math.PI
 for(let i=0;i<out.length;i++){
   const t=i/rate
   const phase=tau*hz*(t-depth*rise*(1-Math.exp(-t/rise)))
   const body=Math.sin(phase)*Math.exp(-t/decay)
   const edge=(.36*Math.sin(phase*2.02)+.14*Math.sin(phase*3.09))*Math.exp(-t/.008)
   const ring=(glass?.46:pop?.17:.33)*Math.sin(tau*rim*t)*Math.exp(-t/(glass?.032:.014))
   const tick=.19*Math.sin(tau*5070*t)*Math.exp(-t/.0024)
   const attack=1-Math.exp(-t/.00052)
   const transient=strength*(body+edge+ring+tick)*attack*attack
   out[i]=.74*Math.tanh(transient/.74)*Math.min(1,(out.length-1-i)/(.012*rate))
 }
 return out
}

export function bubbleSamples(rate=48000,kind='bubble'){
 if(['bubble','glass','pop'].includes(kind))return brightDrop(rate,kind)
 const twice=kind==='pair', low=kind==='soft'
 const pcm=new Float32Array(Math.round(rate*(twice?.56:.36)))
 function drop(at,base,level){
   let phase=0
   for(let i=0;i<Math.round(rate*.32);i++){
     const t=i/rate
     phase+=2*Math.PI*base*(1-.42*Math.exp(-t/.019)+.025*(1-Math.exp(-t/.1)))/rate
     const attack=1-Math.exp(-t/.003)
     const env=attack*attack*Math.exp(-t/.054)*Math.min(1,(.32-t)/.04)
     const tone=Math.sin(phase)+.14*Math.exp(-t/.032)*Math.sin(phase*2.01)+.045*Math.exp(-t/.018)*Math.sin(phase*3.08)
     pcm[Math.round(rate*at)+i]+=level*env*tone
   }
 }
 drop(0,low?780:twice?925:1175,twice?.53:.67)
 if(twice)drop(.145,1235,.59)
 return pcm
}

export function createChime(port,storage=localStorage,context=()=>new AudioContext()){
 const key='orca-teams.chime.1'
 let ctx,source,last=-Infinity
 const prefs=()=>{
   let s={}
   try{s=JSON.parse(storage.getItem(key))||{}}catch{}
   return {enabled:s.enabled!==false,volume:Number.isFinite(s.volume)?Math.min(100,Math.max(0,s.volume)):40,
    kind:['bubble','glass','pop','round','soft','pair','custom'].includes(s.kind)?s.kind:'bubble',
    muted:Array.isArray(s.muted)?s.muted.filter(x=>typeof x==='string'):[],
    clip:typeof s.clip==='string'?s.clip:'',label:typeof s.label==='string'?s.label:''}
 }
 const save=changes=>{
   try{storage.setItem(key,JSON.stringify({...prefs(),...changes}))}
   catch{throw Error('本机空间不足，设置未保存。请选择更短的声音。')}
 }
 function getContext(){
   if(!ctx||ctx.state==='closed')ctx=context()
   return ctx
 }
 async function importClip(file){
   if(!file?.size||file.size>1024*1024)throw Error('请选择 1 MB 以内的短音频。')
   const audio=await getContext().decodeAudioData(await file.arrayBuffer()).catch(()=>null)
   if(!audio||audio.duration>4||audio.duration<.02)throw Error('请选择 0.02 到 4 秒的有效音频。')
   // Persist normalized 24 kHz mono PCM only, without file metadata or paths.
   const offline=new OfflineAudioContext(1,Math.ceil(audio.duration*24000),24000)
   const input=offline.createBufferSource()
   input.buffer=audio;input.connect(offline.destination);input.start()
   const samples=(await offline.startRendering()).getChannelData(0)
   let peak=0
   for(const x of samples)peak=Math.max(peak,Math.abs(x))
   if(!Number.isFinite(peak)||peak<.0001)throw Error('音频没有可用声音。')
   const pcm=new Int16Array(samples.length)
   for(let i=0;i<pcm.length;i++)pcm[i]=Math.round(18350*samples[i]/peak*Math.min(1,i/96,(pcm.length-1-i)/240))
   let data=''
   for(const byte of new Uint8Array(pcm.buffer))data+=String.fromCharCode(byte)
   return {clip:btoa(data),label:file.name.slice(0,80),kind:'custom'}
 }
 async function play(settings){
   if(settings.volume<=0)return
   const ac=getContext()
   if(ac.state==='suspended')await ac.resume()
   const custom=settings.kind==='custom'&&settings.clip
   const samples=custom?Float32Array.from(new Int16Array(Uint8Array.from(atob(settings.clip),x=>x.charCodeAt(0)).buffer),x=>x/32768):bubbleSamples(48000,settings.kind)
   const buf=ac.createBuffer(1,samples.length,custom?24000:48000)
   buf.getChannelData(0).set(samples)
   if(source)source.stop()
   const node=ac.createBufferSource(),gain=ac.createGain()
   gain.gain.value=settings.volume/100
   node.buffer=buf;node.connect(gain);gain.connect(ac.destination)
   node.onended=()=>{node.disconnect();gain.disconnect();if(source===node)source=null}
   source=node
   node.start()
 }
 function received(ids){
   const s=prefs(),now=Date.now()
   if(!s.enabled||!s.volume||ids.some(id=>s.muted.includes(id))||now-last<900)return
   last=now
   play(s).catch(()=>{})
 }
 port?.onComplete(received)
 return {prefs,save,play,importClip,stop:()=>source?.stop()}
}
