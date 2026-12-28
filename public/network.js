import {unpackReply} from './wire.js'

const pages=location.origin==='https://dltkdwhdhkd-design.github.io'
const endpoint=pages?'https://woodwatch-coop-6k7p.kittien.chatgpt.site/api':'/api'
export function gameURL(room='',teacher=false){
 const url=new URL('./',location.href)
 if(room)url.searchParams.set(teacher?'teacher':'room',room)
 return url.href
}
export async function post(body){
 // The GitHub Pages client uses a simple CORS POST. No cookies or redirects.
 const r=await fetch(endpoint,{method:'POST',headers:{'content-type':pages?'text/plain;charset=UTF-8':'application/json'},
   credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',body:JSON.stringify({...body,wire:2}),
   signal:AbortSignal.timeout(6000)})
 if(!r.ok)throw Error(String(r.status))
 return unpackReply(await r.json())
}
