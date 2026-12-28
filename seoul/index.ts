import postgres from 'npm:postgres@3.4.7'
import {serveGame} from './game.js'

const region=Deno.env.get('SB_REGION')||'local'
const database=new URL(Deno.env.get('SUPABASE_DB_URL')!)
const local=['localhost','127.0.0.1'].includes(database.hostname)
if(database.hostname.endsWith('.pooler.supabase.com'))database.port='6543'
const sql=postgres(database.href,{prepare:false,fetch_types:false,max:local?12:1,
  idle_timeout:10,connect_timeout:4,ssl:local?false:'require'})
const origins=['https://dltkdwhdhkd-design.github.io','https://woodwatch-coop-6k7p.kittien.chatgpt.site']
async function play(raw:string){
 if(raw.length>4096)return {error:'요청 크기 오류'}
 let data
 try{data=JSON.parse(raw)}catch{return {error:'잘못된 요청'}}
 try{return await serveGame(sql,data)}
 catch(e){
   // Do not log names, room IDs, payloads or credentials.
   const error=e as {code?:string,name?:string}
   console.warn('woodwatch',error.code||error.name)
   return {busy:true}
 }
}
// Supabase retires isolates at a CPU or wall-clock limit. Let the next
// worker accept new connections while this one drains pending responses.
declare const EdgeRuntime:{waitUntil:(task:Promise<void>)=>void}
const peers=new Set<WebSocket>()
let draining=false
function renew(){
 draining=true
 for(const peer of peers)if(peer.readyState===1)peer.send('0|renew')
}
globalThis.addEventListener('beforeunload',renew)
if(!local)setTimeout(renew,126000)
Deno.serve(local?{hostname:'127.0.0.1',port:18817}:{},async req=>{
 const origin=req.headers.get('origin')
 if(origin&&!origins.includes(origin)&&!local)return new Response(null,{status:403})
 const headers={'cache-control':'no-store','vary':'Origin','access-control-allow-origin':origin||origins[0],
   'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'content-type'}
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers})
 if(req.headers.get('upgrade')?.toLowerCase()==='websocket'){
   const {socket,response}=Deno.upgradeWebSocket(req)
   const closed=new Promise<void>(resolve=>{
     socket.onclose=()=>{peers.delete(socket);resolve()}
   })
   if(typeof EdgeRuntime!=='undefined')EdgeRuntime.waitUntil(closed)
   socket.onopen=()=>{
     peers.add(socket)
     if(draining)socket.send('0|renew')
   }
   let pending=0,start=Date.now(),requests=0
   socket.onmessage=async e=>{
     if(Date.now()-start>=1000){requests=0;start=Date.now()}
     if(typeof e.data!=='string'||e.data.length>4096||++requests>30){socket.close(1008);return}
     const split=e.data.indexOf('|'),id=e.data.slice(0,split)
     if(split<1||!/^\d{1,10}$/.test(id)){socket.close(1008);return}
     if(pending>=3||socket.bufferedAmount>65536){socket.send(id+'|{"busy":true}');return}
     pending++
     const result=await play(e.data.slice(split+1))
     pending--
     if(socket.readyState===1)socket.send(id+'|'+JSON.stringify(result))
   }
   return response
 }
 if(req.method==='GET')return Response.json({region,version:16},{headers})
 if(req.method!=='POST'||Number(req.headers.get('content-length'))>4096)return new Response(null,{status:400,headers})
 return Response.json(await play(await req.text()),{headers})
})
