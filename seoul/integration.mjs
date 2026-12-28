// Run against the local Deno function and a disposable PostgreSQL database.
import assert from 'node:assert/strict'
import test from 'node:test'
import {randomBytes} from 'node:crypto'
import {unpackReply} from '../public/wire.js'

const url='http://127.0.0.1:18817'
const uid=()=>randomBytes(16).toString('hex')
const ids=Array.from({length:33},uid)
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
 assert((await call(0,'teach',0,{count:9})).error)
 code=(await call(0,'teach',0,{count:8})).code
 assert.match(code,/^S[A-Z2-9]{5}$/)
 try{
   const students=ids.slice(1).map((_,i)=>i+1)
   await Promise.all(students.map(i=>call(i,'join',Math.ceil(i/4),{name:String(i),look:3*i})))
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
     assert.deepEqual(r.state.essence,[0,0,0,0])
     assert(r.state.players.every(p=>p.look===3*Number(p.name)))
     assert.deepEqual(r.state.stock,[17,19,2])
     for(const p of r.state.players)assert.deepEqual(p.skills,[p.id,0,0,0,0,3-p.id])
   }
   const trade=(i,t,order)=>call(i,'arena',t,{order})
   const offer=uid(),student=+b.name,buyer=+a.name
   await trade(student,1,{kind:'list',item:0,n:3,unit:2,id:offer})
   const bought=await trade(buyer,2,{kind:'buy',to:1,offer,id:uid()})
   assert.equal(bought.gold,4)
   const id=uid(),order={kind:'raid',to:2,type:0,n:2,id}
   const sent=await Promise.all([trade(student,1,order),trade(student,1,order)])
   assert(sent.every(r=>r.error?.includes('첫날')))
   assert.equal((await call(0,'watch',2)).state.extra,0)
   assert.equal((await call(student,'arena',1)).gold,16)
 }finally{
   assert((await call(0,'manage',0,{cmd:'close'})).closed)
 }
 assert((await call(0,'board')).gone)
})

test('moving a student clears their ping and a concurrent exit frees the destination seat',async()=>{
 const token=uid(),player=uid()
 let code
 const call=async(op,team,params={})=>unpackReply(await (await fetch(url,{method:'POST',
   body:JSON.stringify({code,op,token,team,...params})})).json())
 code=(await call('teach',0,{count:2})).code
 try{
   await call('join',1,{token:player})
   await call('join',2,{token:uid()})
   const {classroom}=await call('manage',0,{cmd:'start'})
   const student=classroom[0].members[0].id
   const p=await call('sync',1,{token:player,packet:3,actions:[{cmd:'ping',x:51,y:71,seq:1}]})
   assert.equal(p.state.pings.length,1)
   assert.equal((await call('manage',1,{cmd:'move',student,to:2})).classroom[1].count,2)
   assert.equal((await call('leave',1,{token:player})).left,true)
   assert.equal((await call('board',0)).classroom[1].count,1)
   assert.deepEqual((await call('watch',1)).state.pings,[])
 }finally{await call('manage',0,{cmd:'close'})}
})

test('protected-day raid attempts and competing buyers commit only once and preserve team inventories',async()=>{
 const keys=Array.from({length:4},uid)
 let code
 const ask=async(i,op,body={})=>{
   const params={code,team:i,token:keys[i],op,...body}
   const r=await (await fetch(url,{method:'POST',body:JSON.stringify(params)})).json()
   assert(!r.busy)
   return r
 }
 const trade=(i,kind,to,extra={})=>ask(i,'arena',{order:{kind,to,id:uid(),...extra}})
 code=(await ask(0,'teach',{count:3})).code
 try{
   for(const i of [1,2,3])await ask(i,'join')
   await ask(0,'manage',{cmd:'start'})
   const sale=await trade(1,'list',null,{item:1,n:4,unit:2})
   const offer=sale.teams[0].offer.id
   const purchases=await Promise.all([2,3].map(i=>trade(i,'buy',1,{offer})))
   assert.equal(purchases.filter(r=>!!r.message).length,1)
   const raids=await Promise.all([1,2].map(i=>trade(i,'raid',3-i,{type:0,n:2})))
   assert(raids.every(r=>r.error?.includes('첫날')))
   const states=await Promise.all([1,2,3].map(i=>ask(i,'arena')))
   assert.equal(states.reduce((n,r)=>n+r.gold,0),30)
   assert.equal(states.reduce((n,r)=>n+r.stock[1],0),96)
   assert.deepEqual(states[0].teams.map(t=>t.received),[0,0,0])
 }finally{await ask(0,'manage',{cmd:'close'})}
})

test('instructor removal, readmission, victory and new round work in a live classroom',async()=>{
 const keys=Array.from({length:4},uid)
 let code
 const ask=async(i,op,team,body={})=>{
   const params={code,team,token:keys[i],op,...body}
   const r=await (await fetch(url,{method:'POST',body:JSON.stringify(params)})).json()
   assert(!keys.some(t=>JSON.stringify(r).includes(t)))
   assert(!r.busy)
   return unpackReply(r)
 }
 code=(await ask(0,'teach',0,{count:3})).code
 try{
   for(const i of [1,2])await ask(i,'join',i)
   const board=await ask(0,'manage',0,{cmd:'start'})
   const student=board.classroom[0].members[0].id
   assert((await ask(2,'manage',1,{cmd:'kick',student})).error)
   const result=await ask(0,'manage',1,{cmd:'kick',student})
   assert.deepEqual(result.classroom.map(g=>g.phase),['lost','won','lobby'])
   assert((await ask(1,'sync',1,{packet:1})).kicked)
   assert((await ask(1,'join',3)).kicked)
   assert.equal((await ask(0,'watch',2)).state.champion,2)
   assert.equal((await ask(2,'sync',2,{packet:1})).state.phase,'won')
   assert.equal((await ask(0,'board',0)).removed.length,1)
   await ask(0,'manage',0,{cmd:'next'})
   assert((await ask(1,'join',1)).kicked)
   await ask(0,'manage',0,{cmd:'allow',student:result.removed[0].id})
   assert.equal((await ask(1,'join',1)).state.phase,'lobby')
   assert.equal((await ask(0,'manage',0,{cmd:'start'})).classroom[1].phase,'day')
 }finally{await ask(0,'manage',0,{cmd:'close'})}
})

test('direct deal from team 1 to 3 settles once under concurrent acceptance',async()=>{
 const keys=Array.from({length:4},uid)
 let code
 const ask=async(i,op,body={})=>{
   const r=await (await fetch(url,{method:'POST',body:JSON.stringify({code,team:i,token:keys[i],op,...body})})).json()
   assert(!r.busy);return r
 }
 const deal=(i,kind,to,extra={})=>ask(i,'arena',{order:{kind,to,id:uid(),...extra}})
 code=(await ask(0,'teach',{count:3})).code
 try{
   for(const i of [1,2,3])await ask(i,'join')
   await ask(0,'manage',{cmd:'start'})
   const req=await deal(1,'propose',3,{side:'sell',item:1,n:3,unit:2})
   const offer=req.requests[0].id
   assert.equal((await ask(2,'arena')).requests.length,0)
   assert.equal((await ask(3,'arena')).requests[0].id,offer)
   const responses=await Promise.all([1,2].map(()=>deal(3,'accept',1,{offer})))
   assert.equal(responses.filter(r=>r.message).length,1)
   const result=await Promise.all([1,2,3].map(i=>ask(i,'arena')))
   assert.deepEqual(result.map(r=>[r.stock[1],r.gold,r.requests.length]),[[29,16,0],[32,10,0],[35,4,0]])
 }finally{await ask(0,'manage',{cmd:'close'})}
})

test('student recovery rejoins a full team, follows teacher transfers and respects removal',async()=>{
 const keys=Array.from({length:7},uid)
 let code
 const call=async(i,op,team,body={})=>{
   const r=await (await fetch(url,{method:'POST',body:JSON.stringify({code,team,token:keys[i],op,...body})})).json()
   assert(!r.busy);return unpackReply(r)
 }
 code=(await call(0,'teach',0,{count:2})).code
 try{
   for(const i of [1,2,3,4,5])await call(i,'join',i===5?2:1,{name:'P'+i})
   const b=await call(0,'manage',0,{cmd:'start'})
   await call(1,'sync',1,{packet:1,actions:[{seq:1,cmd:'weapon',weapon:2}]})
   assert((await call(6,'join',1,{name:'P1',resume:true})).expired)
   const student=b.classroom[0].members[0].id
   const r=await call(1,'join',1,{resume:true})
   assert.equal(r.state.players.length,4);assert.equal(r.state.players.find(p=>p.id===r.you).weapon,2)
   await call(0,'manage',1,{cmd:'move',student,to:2})
   assert.equal((await call(1,'join',1,{resume:true})).state.team,2)
   await call(0,'manage',2,{cmd:'kick',student})
   assert((await call(1,'join',1,{resume:true})).kicked)
 }finally{if(code)await call(0,'manage',0,{cmd:'close'})}
})
