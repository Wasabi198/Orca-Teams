// Browsers hide drag filenames until drop. Do not intercept other file drops,
// project reordering, or paste. Capture .orcateam before the chat attachment handler.
export function teamWindowDrops(win,standalone){
 const panels=new Set()
 let working=false
 const over=e=>{
  if(e.dataTransfer?.types.includes('Files')&&!e.defaultPrevented)e.preventDefault()
 }
 const receive=async e=>{
  const files=Array.from(e.dataTransfer?.files??[])
  if(!files.some(file=>/\.orcateam$/i.test(file.name)))return
  e.preventDefault();e.stopImmediatePropagation()
  if(working)return
  working=true
  try{
   const path=e.composedPath()
   const live=[...panels].filter(p=>p.root.isConnected)
   const match=live.find(p=>path.includes(p.root))||live.find(p=>p.modal.open)||live.find(p=>p.root.getClientRects().length)
   if(match)await match.open(files,path)
   else await standalone(files)
  }catch(err){
   const notice=win.document.createElement('dialog')
   const close=win.document.createElement('button')
   close.textContent='关闭';close.onclick=()=>notice.close()
   notice.append('Teams 包未打开。'+(err?.message||'请启用项目侧栏后重试。'),close)
   notice.onclose=()=>notice.remove();win.document.body.append(notice);notice.showModal()
  }finally{working=false}
 }
 win.addEventListener('dragover',over,true)
 win.addEventListener('drop',receive,true)
 return {
  register(entry){panels.add(entry);return ()=>panels.delete(entry)},
  dispose(){panels.clear();win.removeEventListener('dragover',over,true);win.removeEventListener('drop',receive,true)}
 }
}
