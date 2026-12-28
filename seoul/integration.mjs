// Run against the local Deno function and a disposable PostgreSQL database.
import assert from 'node:assert/strict'
import test from 'node:test'
import {randomBytes} from 'node:crypto'
import {unpackReply} from '../public/wire.js'

const url='http://127.0.0.1:18817'
const uid=()=>randomBytes(16).toString('hex')
const ids=Array.from({length:49},uid)
test('Seoul service supports a complete class and isolates instructor operations',async()=>{
 let code
 const call=async(i,op,team=0,params={})=>{
   const res=await fetch(url,{method:'POST',body:JSON.stringify({op,code,team,token:ids[i],...params})})
   assert.equal(res.status,200)
   const data=await res.json()
   assert(!ids.some(t=>JSON.stringify(data).includes(t)))
   assert(!data.busy)
   return unpackReply(data)
 }
 code=(await call(0,'teach',0,{count:12})).code
 assert.match(code,/^S[A-Z2-9]{5}$/)
 try{
   const students=ids.slice(1).map((_,i)=>i+1)
   await Promise.all(students.map(i=>call(i,'join',Math.ceil(i/4),{name:String(i)})))
   assert((await call(1,'manage',0,{cmd:'start'})).error)
   assert((await call(1,'watch',2)).error)
   const mixed=await call(0,'manage',0,{cmd:'shuffle'})
   assert(mixed.classroom.every(g=>g.count===4))
   const [a,b]=mixed.classroom.map(g=>g.members[0])
   const swapped=await call(0,'manage',1,{cmd:'move',student:a.id,swap:b.id,to:2})
   assert(swapped.classroom[1].members.some(p=>p.id===a.id))
   const moved=await call(+a.name,'sync',1,{packet:1})
   assert.equal(moved.state.team,2)
   const start=await call(0,'manage',0,{cmd:'start'})
   assert(start.classroom.every(g=>g.phase==='day'))
   const jobs=start.classroom.flatMap(g=>g.members.map(({name,seat})=>
     call(+name,'sync',g.id,{packet:2,actions:[
       {cmd:'train',seq:1,skills:[seat,0,0,0,0,3-seat]},
       {cmd:'forge',seq:2,weapon:1,level:1},
       {cmd:'place',seq:3,kind:'wall',variant:seat%3,side:0,x:seat*70-105,y:81}]})))
   assert((await Promise.all(jobs)).every(r=>r.state.players.length===4))
   const games=await Promise.all(start.classroom.map(g=>call(0,'watch',g.id)))
   assert(games.every(r=>r.state.pieces.length===4&&r.state.players.every(p=>!p.bag)))
   for(const r of games){
     assert.deepEqual(r.state.gear,[1,2,1])
     assert.deepEqual(r.state.stock,[17,7,2])
     for(const p of r.state.players)assert.deepEqual(p.skills,[p.id,0,0,0,0,3-p.id])
   }
   const trade=(i,t,order)=>call(i,'arena',t,{order})
   const offer=uid(),student=+b.name,buyer=+a.name
   await trade(student,1,{kind:'list',item:0,n:3,unit:2,id:offer})
   const bought=await trade(buyer,2,{kind:'buy',to:1,offer,id:uid()})
   assert.equal(bought.gold,24)
   const id=uid(),order={kind:'raid',to:2,type:1,n:2,id}
   const sent=await Promise.all([trade(student,1,order),trade(student,1,order)])
   assert.equal(sent.filter(r=>r.error).length,1)
   assert.equal((await call(0,'watch',2)).state.extra,2)
   assert.equal((await call(student,'arena',1)).gold,16)
 }finally{
   assert((await call(0,'manage',0,{cmd:'close'})).closed)
 }
 assert((await call(0,'board')).gone)
})
