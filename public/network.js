import {unpackReply} from './wire.js'

const pages=location.origin==='https://dltkdwhdhkd-design.github.io'
const site='https://woodwatch-coop-6k7p.kittien.chatgpt.site'
const production=pages||location.origin===site
const endpoint=pages?site+'/api':'/api'
const seoul='https://shhmyedidbcjhbacghqw.supabase.co/functions/v1/woodwatch-v1?forceFunctionRegion=ap-northeast-2'
const legacy=new Set()
export const inSeoul=code=>production&&code?.startsWith('S')&&!legacy.has(code)
export function gameURL(room='',teacher=false){
 const url=new URL('./',location.href)
 if(room)url.searchParams.set(teacher?'teacher':'room',room)
 return url.href
}
async function http(url,raw){
 const r=await fetch(url,{method:'POST',headers:{'content-type':pages||url===seoul?'text/plain;charset=UTF-8':'application/json'},
   credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',body:raw,signal:AbortSignal.timeout(6000)})
 if(!r.ok)throw Error(String(r.status))
 return r.json()
}

// One channel per tab. Replace an aging worker before its time limit while
// allowing the old socket to deliver its outstanding replies.
let live,opening,retryAt=0,serial=0
function connect(){
 if(opening||Date.now()<retryAt)return opening
 opening=new Promise(resolve=>{
   const ws=new WebSocket(seoul.replace('https:','wss:'))
   const channel={ws,waiting:new Map(),born:0,renew:105000+Math.random()*21000}
   const timeout=setTimeout(()=>ws.close(),3300)
   ws.onopen=()=>{
     clearTimeout(timeout)
     channel.born=Date.now()
     const old=live
     live=channel;resolve(channel)
     if(old)setTimeout(()=>old.ws.close(),old.waiting.size?1300:30)
   }
   ws.onmessage=event=>{
     if(event.data==='0|renew'){
       setTimeout(()=>{if(live===channel)connect()},100+Math.random()*550)
       return
     }
     const cut=event.data.indexOf('|'),id=Number(event.data.slice(0,cut))
     const done=channel.waiting.get(id)
     if(!done)return
     try{done(JSON.parse(event.data.slice(cut+1)))}catch{done(null)}
   }
   ws.onclose=()=>{
     clearTimeout(timeout)
     if(live===channel){
       live=null
       if(channel.born&&Date.now()-channel.born<2500)retryAt=Date.now()+3000+Math.random()*2000
     }
     if(!channel.born)retryAt=Date.now()+20000+Math.random()*6000
     for(const done of channel.waiting.values())done(null)
     resolve(null)
   }
 }).catch(()=>{retryAt=Date.now()+20000;return null}).finally(()=>{opening=null})
 return opening
}
function send(channel,raw){
 if(!channel||channel.ws.readyState!==1)return http(seoul,raw)
 if(channel.waiting.size>=3||channel.ws.bufferedAmount>65536)return {busy:true}
 const id=++serial
 return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{channel.ws.close();finish(null)},2800)
   function finish(reply){
     clearTimeout(timer);channel.waiting.delete(id)
     if(reply)resolve(reply)
     else reject(Error('연결 갱신 중'))
   }
   channel.waiting.set(id,finish)
   try{channel.ws.send(id+'|'+raw)}catch{finish(null)}
 })
}
async function exchange(body,raw){
 // Never replay a purchase, classroom command or join after an uncertain send.
 if(!['sync','watch','board','groups'].includes(body.op))return http(seoul,raw)
 if(live&&Date.now()-live.born>live.renew)connect()
 if(!live&&!opening&&Date.now()>=retryAt)connect()
 if(!live&&opening)await Promise.race([opening,new Promise(r=>setTimeout(r,180))])
 if(!live)return http(seoul,raw)
 try{return await send(live,raw)}
 catch{
   // Input packets carry monotonic IDs. A replay can only confirm the same
   // input or return newer state. Classroom edits and trades never enter here.
   if(!live)connect()
   return http(seoul,raw)
 }
}
export async function post(body){
 const raw=JSON.stringify({...body,wire:2})
 const openingRoom=body.op==='create'||body.op==='teach'
 if(production&&(openingRoom||inSeoul(body.code))){
   let result
   try{result=await exchange(body,raw)}
   catch(e){if(!openingRoom)throw e}
   if(result&&!result.busy){
     // S was also a possible first letter on the original service.
     if(result.gone&&!result.kicked&&!result.expired&&['join','board'].includes(body.op)){
       const older=await http(endpoint,raw)
       if(older.classroom||older.state){legacy.add(body.code);return unpackReply(older)}
     }
     return unpackReply(result)
   }
   if(!openingRoom)return {busy:true,error:'서버가 바빠요. 잠시 후 상태를 확인해 주세요.'}
 }
 return unpackReply(await http(endpoint,raw))
}
