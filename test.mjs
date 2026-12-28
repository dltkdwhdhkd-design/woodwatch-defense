import test from 'node:test'
import assert from 'node:assert/strict'
import {database} from './local-db.js'
import {request} from './api.js'
import {command,advance,empty,hero} from './public/sim.js'
import {sites,placement,buildError,SPEED,walk} from './public/world.js'
const token=i=>String(i).repeat(32)
test('four sessions, distinct motion, isolation, roles, reconnect and host transfer',async()=>{
 let db=database(),now=20000
 let {code}=await request(db,{op:'create',name:'여우',token:token(1)},now)
 let doReq=(i,op,more={})=>request(db,{code,op,token:token(i),...more},now)
 const party=await Promise.all([2,3,4].map(i=>doReq(i,'join')))
 assert.equal(new Set(party.map(x=>x.you)).size,3)
 assert.ok((await doReq(5,'join')).error)
 assert.ok((await doReq(5,'sync')).gone)
 let b=await doReq(2,'sync',{actions:[{cmd:'start',seq:1}],input:{x:1}})
 assert.equal(b.state.phase,'lobby')
 assert(!JSON.stringify(b).includes(token(1)))
 now+=300
 let a=await doReq(1,'sync',{actions:[{cmd:'start',seq:1}]})
 assert.equal(a.state.players.length,4)
 assert.equal(a.state.phase,'day')
 assert(a.state.players[1].x>50)
 assert.equal((await doReq(2,'join')).you,1)
 await doReq(1,'leave')
 assert.equal((await doReq(2,'sync')).state.host,1)
})
test('simultaneous collection of one pile and simultaneous spending cannot duplicate resources',async()=>{
 let db=database(),now=2000
 const a=await request(db,{op:'create',name:'A',token:token(1)},now)
 const play=(i,op,actions=[],input={})=>request(db,{code:a.code,token:token(i),op,input,actions},now)
 await play(2,'join')
 await play(1,'sync',[{cmd:'start',seq:1}])
 const moveTo=async (pt)=>{
  for(let i=0;i<60;i++){
    const s=(await play(1,'sync')).state
    let arrived=true
    for(let j=0;j<2;j++){
      const p=s.players[j],d=Math.hypot(p.x-pt.x,p.y-pt.y)
      if(d>4)arrived=false
      await play(j+1,'sync',[],{x:(pt.x-p.x)/Math.max(SPEED*.1,d),y:(pt.y-p.y)/Math.max(SPEED*.1,d)})
    }
    if(arrived)return
    now+=100
  }
  assert.fail('failed to reach target')
 }
 const both=(a)=>Promise.all([1,2].map(i=>play(i,'sync',[a])))
 await moveTo(sites[1]);await both({seq:2,cmd:'take',site:1})
 let state=(await play(2,'sync')).state
 assert.equal(state.players.reduce((s,p)=>s+p.bag[0],0),7)
 await moveTo(sites[0]);await both({seq:3,cmd:'store',site:0})
 assert.deepEqual((await play(2,'sync')).state.stock,[47,32,3])
 await both({seq:4,cmd:'place',kind:'tower',side:0,x:81,y:62})
 state=(await play(2,'sync')).state
 assert.deepEqual(state.stock,[39,28,2])
 assert.equal(state.pieces.length,1)
 await both({seq:5,cmd:'place',kind:'wall',side:1,x:-77,y:-83})
 state=(await play(2,'sync')).state
 assert.deepEqual(state.stock,[36,27,2])
 assert.equal(state.pieces.length,2)
 await moveTo(state.pieces[1]);await both({seq:6,cmd:'improve',site:1001})
 state=(await play(2,'sync')).state
 assert.equal(state.pieces[1].lv,3)
 assert.deepEqual(state.stock,[27,15,1])
 await both({seq:7,cmd:'remove',site:1001})
 state=(await play(2,'sync')).state
 assert.equal(state.pieces.length,1)
 assert.deepEqual(state.stock,[39,28,2])
})
test('a prepared team continues past night five and can restart after defeat',()=>{
 let m=empty()
 for(let i=0;i<4;i++)m.players.push(hero(i,'A'+i,token(i),100))
 command(m,m.players[0],{cmd:'start',seq:1})
 for(let p of m.players){
   p.weapon=1
 }
 const leader=m.players[0]
 const send=(cmd,body)=>command(m,leader,{cmd,seq:leader.ack+1,...body})
 const place=(kind,variant,x,y,side=0)=>send('place',{kind,variant,x,y,side})
 place('tower',1,56,45)
 place('tower',2,0,-54)
 place('wall',2,0,-90)
 place('wall',1,92,0,1)
 assert.equal(m.pieces.length,4)
 advance(m,42.2);assert.equal(m.phase,'night')
 for(let i=1;i<=5;i++){
   if(i>1){
     // Each of the four players makes one supply trip between waves.
     for(const p of m.players){
       const site=37+p.id,{x,y}=p
       Object.assign(p,{x:sites[site].x,y:sites[site].y})
       command(m,p,{cmd:'take',site,seq:p.ack+1})
       Object.assign(p,{x,y})
       command(m,p,{cmd:'store',site:0,seq:p.ack+1})
     }
     if(m.build[0].lv<4)send('improve',{site:0})
     if(i>=3)place('tower',i===3?1:2,...[[-64,10],[32,-48],[0,68]][i-3])
     if(i===4)place('wall',2,0,90)
     if(i===5)place('wall',1,-90,0,1)
     send('dusk',{})
   }
   assert.equal(m.phase,'night')
   for(let j=0;j<900&&m.phase==='night';j++){
     for(const p of m.players){
       // Drive the four players through the same discrete commands as real clients.
       const enemy=m.enemies[p.id%m.enemies.length]
       if(!enemy||p.cool>1e-6||p.revive)continue
       const aimX=enemy.x-p.x,aimY=enemy.y-p.y
       if(Math.hypot(aimX,aimY)<205)command(m,p,{cmd:'attack',seq:p.ack+1,aimX,aimY})
     }
     advance(m,.1)
   }
 }
 assert.equal(m.day,6);assert.equal(m.phase,'day')
 m.pieces=[];advance(m,220);assert.equal(m.phase,'lost')
 command(m,m.players[0],{cmd:'again',seq:m.players[0].ack+1})
 assert.equal(m.phase,'lobby')
 assert.equal(m.players.length,4)
})
test('undefended walls break and the base can fall',()=>{
 let m=empty(),p=hero(0,'A',token(0),100);m.players.push(p)
 command(m,p,{cmd:'start',seq:1});advance(m,160)
 assert.equal(m.phase,'lost');assert.equal(m.build[0].hp,0)
})
test('long round trips stop at a clicked resource and preserve automatic pickup range',async()=>{
 const db=database(),start=10000
 const key=token(1)
 let {code}=await request(db,{op:'create',token:key},start)
 const sync=(input,actions,delay)=>request(db,{op:'sync',token:key,code,input,actions},start+delay)
 let input={goal:{...sites[1],site:1}}
 await sync(input,[{cmd:'start',seq:1}],0)
 await sync(input,[],850)
 let state=(await sync(input,[],1900)).state
 let p=state.players[0]
 assert.ok(Math.hypot(p.x-sites[1].x,p.y-sites[1].y)<15)
 state=(await sync({},[{cmd:'take',seq:2,site:1}],3000)).state
 assert.equal(state.players[0].bag[0],7)
})
test('free placement, rotation, collision, validation and replay resistance',()=>{
 const m=empty(),p=hero(0,'A',token(1),1000)
 m.players.push(p)
 const place={seq:2,cmd:'place',kind:'wall',side:0,x:19,y:-83}
 command(m,p,place)
 assert.equal(m.pieces.length,0)
 m.phase='day';place.seq++
 command(m,p,place);command(m,p,place)
 assert.equal(m.pieces.length,1)
 const next=placement(m,'wall',0,81,-80)
 assert.deepEqual([next.x,next.y],[79,-83])
 assert.equal(buildError(m,next),'')
 const corner=placement(m,'wall',1,44,-49)
 assert.equal(buildError(m,corner),'')
 for(const [x,y,side] of [[19,-82,0],[35,-75,1],[0,0,0],[755,33,0],[38,10.5,0],[-147,-10,0],[null,10,0],[190,53,4]]){
   command(m,p,{...place,seq:p.ack+1,x,y,side})
 }
 assert.equal(m.pieces.length,1)
 assert.deepEqual(m.stock,[37,31,3])
 command(m,p,{...place,...corner,seq:++place.seq+100})
 assert.equal(m.pieces.length,2)
 assert.equal(m.pieces[1].side,1)
 m.phase='night'
 Object.assign(p,{x:19,y:-83})
 command(m,p,{seq:200,cmd:'remove',site:1000})
 assert.equal(m.pieces.length,2)
})
test('walls intercept on the actual path and towers fire within range',()=>{
 for(const side of [0,1]){
   let m=empty(),p=hero(0,'A',token(1),100)
   m.players.push(p);p.x=-280;p.y=50;m.phase='day'
   command(m,p,{seq:1,cmd:'place',kind:'wall',side,x:side?100:0,y:side?15:-82})
   m.phase='night';m.total=m.count=1
   const e={x:side?160:0,y:side?15:-142,type:1,hp:50,cd:0}
   m.enemies.push(e)
   advance(m,2)
   assert(m.pieces[0].hp<150)
   assert.equal(m.build[0].hp,600)
   assert.ok(side?e.x>100:e.y< -82)
   advance(m,19)
   assert.equal(m.pieces.length,0)
   assert.ok(m.build[0].hp<600)
 }
 let m=empty(),p=hero(0,'A',token(1),100);m.players.push(p)
 m.phase='day'
 command(m,p,{seq:1,cmd:'place',kind:'tower',x:47,y:-62})
 m.phase='night';m.total=m.count=1
 m.enemies.push({x:62,y:-130,type:0,hp:28,cd:0})
 advance(m,1)
 assert.equal(m.kills,1);assert.equal(m.phase,'day');assert.equal(m.day,2)
})
test('classroom roles, capacity under contention, shared start, independent bases and shutdown',async()=>{
 const db=database()
 let now=120000
 const teacher=token(9)
 const setup=count=>request(db,{op:'teach',count,token:teacher},now)
 assert((await setup(13)).error)
 const {code,classroom}=await setup(3)
 const req=(i,op,team=0,extra={})=>request(db,{code,team,op,token:token(i),name:'학생'+i,...extra},now)
 const manage=(cmd,team=0)=>req(9,'manage',team,{cmd})
 assert.equal(classroom.length,3)
 assert.ok((await manage('start')).error)
 for(let op of ['manage','board'])assert((await req(1,op,0,{cmd:'close'})).error)
 const joins=await Promise.all([1,2,3,4,5].map(i=>req(i,'join',1)))
 assert.equal(joins.filter(x=>x.state).length,4)
 assert.equal(joins.filter(x=>x.error).length,1)
 assert.equal((await req(6,'join',2)).state.host,null)
 const a=joins.findIndex(x=>x.state)+1
 const list=await req(7,'join')
 assert.deepEqual(list.classroom.map(t=>t.count),[4,1,0])
 assert(!JSON.stringify(list).includes('학생'))
 const board=await req(9,'board')
 assert.equal(board.classroom[0].names.length,4)
 assert(!JSON.stringify(board).includes(teacher))
 const act=(i,cmd,seq,extra={})=>req(i,'sync',1,{actions:[{cmd,seq,...extra}]})
 assert.equal((await act(a,'start',1)).state.phase,'lobby')
 assert.deepEqual((await manage('start')).classroom.map(g=>g.phase),['day','day','lobby'])
 now+=200
 assert.equal((await act(a,'dusk',2)).state.phase,'day')
 assert.equal((await act(a,'place',3,{kind:'wall',side:0,x:87,y:92})).state.pieces.length,1)
 assert.equal((await req(6,'sync',2)).state.pieces.length,0)
 assert.equal((await req(a,'join',1)).state.players.length,4)
 assert((await manage('reset',1)).error)
 await req(7,'join',3)
 assert.equal((await manage('start',3)).classroom[2].phase,'day')
 assert.ok((await manage('close')).closed)
 assert.ok((await req(6,'sync',2)).gone)
 assert.ok((await req(7,'groups')).gone)
})
test('8 teams of four can fill and launch independently',async()=>{
 const db=database(),now=90000
 const teacher=token(9)
 const {code}=await request(db,{op:'teach',count:8,token:teacher},now)
 let joins=await Promise.all(Array.from({length:32},(_,i)=>request(db,{op:'join',code,token:i.toString(16).padStart(32,'0'),team:1+Math.floor(i/4)},now)))
 assert(joins.every(r=>r.state))
 const res=await request(db,{op:'manage',team:0,cmd:'start',token:teacher,code},now+500)
 assert.equal(res.classroom.length,8)
 assert(res.classroom.every(t=>t.count===4&&t.phase==='day'))
})
test('predicted motion agrees with server, old packets cannot roll back or teleport',async()=>{
 const db=database(),token='a'.repeat(32),now=10000
 const {code,state}=await request(db,{op:'create',token},now)
 const sync=(packet,track,dt)=>request(db,{op:'sync',token,code,packet,input:{track:{x:track.x,y:track.y,life:0}}},now+dt)
 let p=state.players[0],start=p.x
 for(let i=0;i<15;i++)walk(p,1,0,1/60)
 assert.equal(p.x-start,37.5)
 const one=await sync(2,p,250)
 assert.equal(one.state.players[0].x,p.x)
 assert.equal((await sync(1,{x:0,y:0},260)).state.players[0].x,p.x)
 assert((await sync(3,{x:350,y:125},280)).state.players[0].x<p.x+20)
})
test('concurrent active input is retained per seat, processed once, and never leaked',async()=>{
 const db=database()
 let now=10000
 const {code}=await request(db,{op:'create',token:token(1)},now)
 const play=(i,op,extra={})=>request(db,{op,code,token:token(i),...extra},now)
 for(const i of [2,3,4])await play(i,'join')
 await play(1,'sync',{actions:[{cmd:'start',seq:1}]})
 now+=300
 const send=(i,packet,x,actions=[])=>play(i,'sync',{packet,input:{x,attack:true},actions})
 const snapshots=await Promise.all([1,2,3,4].map(i=>send(i,1,1,[{cmd:'place',kind:'wall',side:0,seq:2,x:-70+70*(i-1),y:81}])))
 for(const s of snapshots){
   assert(s.state&&!s.busy)
   assert(!s.state.inbox)
   for(let i=1;i<=4;i++)assert(!JSON.stringify(s).includes(token(i)))
 }
 now+=250
 let s=await send(1,2,1)
 assert.equal(s.state.pieces.length,4)
 assert.deepEqual(s.state.stock,[28,28,3])
 assert(s.state.players.every(p=>p.ack===2))
 now+=300
 let another=await send(2,3,0)
 assert.equal(another.state.pieces.length,4)
 assert.equal(another.received,3)
 assert(!another.state.inbox)
})

import {newPractice} from './public/sim.js'
import {deal,standings,duration} from './public/economy.js'
async function setupClass(students){
 const db=database(),now=90000,auth=i=>(i+50).toString(16).padStart(32,'a')
 const {code}=await request(db,{op:'teach',token:auth(0),count:students.length},now)
 const call=(i,op,team=0,body={},dt=0)=>request(db,{op,code,token:auth(i),team,name:'대원'+i,...body},now+dt)
 const admin=(cmd,team=0,body={})=>call(0,'manage',team,{cmd,...body})
 let j=0
 for(const [team,n] of students.entries())for(let k=0;k<n;k++)assert((await call(++j,'join',team+1)).state)
 const trade=(i,team,kind,opts={})=>call(i,'arena',team,{order:{kind,id:crypto.randomUUID().replaceAll('-',''),...opts}})
 // Seed only the isolated in-memory test, without any gameplay shortcuts.
 const day=(n,gold=30)=>db.prepare("UPDATE rooms SET data=json_set(data,'$.day',cast(? as integer),'$.bank.gold',cast(? as integer)) WHERE code LIKE ?").bind(n,gold,code+':%').run()
 return {call,admin,trade,auth,day,db,code}
}
test('teacher shuffles evenly without losing students, old sessions follow including reload',async()=>{
 const {call,admin,auth}=await setupClass([4,4,0])
 assert((await call(1,'manage',0,{cmd:'shuffle'})).error)
 const mixed=(await admin('shuffle')).classroom
 assert.deepEqual(mixed.map(g=>g.count),[3,3,2])
 assert.equal(new Set(mixed.flatMap(g=>g.names)).size,8)
 assert(!JSON.stringify(mixed).includes(auth(1)))
 for(let i=1;i<=8;i++){
   const old=i<5?1:2,g=mixed.find(g=>g.names.includes('대원'+i))
   const fresh=await call(i,'sync',old)
   assert.equal(fresh.state.team,g.id)
   assert.equal(fresh.state.players.find(p=>p.id===fresh.you).name,'대원'+i)
   assert(!JSON.stringify(fresh).includes(auth(i)))
   assert.equal((await call(i,'join',old)).state.team,g.id)
 }
 assert.equal((await call(0,'board')).classroom.reduce((s,g)=>s+g.count,0),8)
})
test('manual moves, swaps at capacity and live transfers keep the base fixed',async()=>{
 const {call,admin}=await setupClass([2,4,0])
 const before=(await call(0,'board')).classroom
 const student=before[0].members[0].id,swap=before[1].members[0].id
 assert((await admin('move',1,{student,to:2})).error)
 let next=await admin('move',1,{student,to:2,swap})
 assert(next.classroom[1].names.includes('대원1'))
 assert.equal((await call(3,'sync',2)).state.team,1)
 assert((await admin('move',1,{student,to:3})).error)
 assert.equal((await admin('move',2,{student,to:3})).classroom[2].count,1)
 await admin('start')
 let p=await call(1,'sync',3,{actions:[{cmd:'place',kind:'wall',side:1,x:90,y:22,seq:1}]})
 assert.equal(p.state.pieces.length,1)
 assert(!(await admin('move',3,{student,to:1})).error)
 const moved=await call(1,'sync',3)
 assert.equal(moved.state.team,1)
 assert.equal(moved.state.pieces.length,0)
 assert.equal(moved.state.players.find(q=>q.id===moved.you).builds,1)
 assert((await call(1,'leave',3)).left)
})
test('up to 32 participants can be redistributed during an ongoing game',async()=>{
 const {admin}=await setupClass(Array(8).fill(4))
 await admin('start')
 const r=await admin('shuffle',0,{scope:'active'})
 assert.equal(r.classroom.length,8)
 assert(r.classroom.every(g=>g.count===4&&g.phase==='day'))
 assert.equal(new Set(r.classroom.flatMap(g=>g.names)).size,32)
})
test('two bidders cannot buy the same bundle, cancel returns reserved goods',async()=>{
 const {trade,admin,call}=await setupClass([1,1,1])
 assert((await trade(1,1,'list',{item:0,n:3,unit:4})).error)
 await admin('start')
 assert((await trade(2,1,'raid',{to:2,n:1,type:0})).error)
 const sale=await trade(1,1,'list',{item:0,n:3,unit:3})
 assert.equal(sale.stock[0],37)
 const offer=sale.teams[0].offer.id
 const results=await Promise.all([2,3].map(i=>trade(i,i,'buy',{to:1,offer})))
 assert.equal(results.filter(r=>r.message).length,1)
 const current=await Promise.all([1,2,3].map(i=>call(i,'arena',i)))
 assert.equal(current[0].gold,19)
 assert.equal(current.reduce((s,a)=>s+a.gold,0),30)
 assert.equal(current.reduce((s,a)=>s+a.stock[0],0),120)
 const s=await trade(1,1,'list',{item:2,n:2,unit:19})
 assert((await trade(2,2,'buy',{to:1,offer:s.teams[0].offer.id})).error)
 assert.equal((await trade(1,1,'cancel',{offer:s.teams[0].offer.id})).stock[2],3)
})
test('raids spend exactly once, reject invalid orders and spawn only against the target',async()=>{
 const {call,admin,trade,day}=await setupClass([1,1])
 await admin('start')
 assert.equal((await call(1,'arena',1)).gold,10)
 assert.match((await trade(1,1,'raid',{to:2,type:0,n:1})).error,/첫날/)
 day(3)
 for(const input of [{type:0,n:-1},{type:2,n:3},{type:0,n:6},{type:0,n:2.5},{type:8,n:1},{type:0,n:2,to:1}]){
   assert((await trade(1,1,'raid',{to:2,...input})).error)
 }
 const send={id:'a'.repeat(32),type:1,n:3,to:2}
 const r=await trade(1,1,'raid',send)
 assert.equal(r.gold,0)
 assert((await trade(1,1,'raid',send)).error)
 let m=(await call(2,'sync',2)).state
 assert.equal(m.bank.queue.length,3)
 assert.equal(m.bank.gold,30)
 assert.equal((await call(1,'sync',1)).state.bank.queue.length,0)
 m.players[0].input={};m.left=.05;advance(m,5)
 assert.equal(m.enemies.filter(e=>e.raid===1&&e.type===1).length,3)
})
test('solo day automatically ends, merchant and summons work, and survival continues after wave five',()=>{
 const m=newPractice('연습'),p=m.players[0]
 advance(m,41)
 assert.equal(m.phase,'day')
 assert.equal(deal(m,null,{kind:'sell',item:0,n:5,id:token(1)}),'')
 assert.equal(m.bank.gold,40)
 assert.equal(deal(m,null,{kind:'buy',item:2,n:1,id:token(2)}),'')
 assert.equal(m.stock[2],4)
 assert.equal(deal(m,null,{kind:'raid',type:2,n:1,id:token(3)}),'')
 advance(m,1);assert.equal(m.phase,'night');advance(m,.2)
 assert.equal(m.enemies[0].type,2)
 m.day=5;m.count=m.total;m.enemies=[]
 advance(m,.1)
 assert.equal(m.day,6);assert.equal(m.phase,'day')
 assert(m.left<=36&&m.left>35.9)
 advance(m,35);assert.equal(m.phase,'day')
 advance(m,2)
 assert.equal(m.phase,'night');assert(m.enemies.length)
 assert.equal(duration(72.99),'1:12')
 assert.deepEqual(standings([{time:19},{time:55},{time:55.2},{phase:'lobby',time:0}]).map(g=>g.rank),[1,1,3])
})

test('teacher watch is read only at full capacity and never shares credentials',async()=>{
 const {call,admin,auth}=await setupClass([4,1,0])
 for(const [i,id] of [[1,1],[5,1],[5,2],[9,1],[0,0],[0,4],[0,1.5]]){
   const r=await call(i,'watch',id)
   assert(r.error);assert(!r.state)
 }
 assert.equal((await call(0,'watch',3)).state.players.length,0)
 await admin('start')
 const actions=[
   {seq:1,cmd:'place',x:61,y:55,kind:'tower'},
   {seq:2,cmd:'place',x:-61,y:55,kind:'wall',side:0},
   {seq:3,cmd:'weapon',weapon:2},
   {seq:4,cmd:'attack',aimX:-3,aimY:4}
 ]
 await call(1,'sync',1,{actions},200)
 const a=await call(0,'watch',1)
 const b=await call(0,'watch',1,{actions,input:{x:1}},3000)
 assert.deepEqual(a,b)
 assert.equal(a.state.phase,'day');assert.equal(a.state.players.length,4)
 assert.equal(a.state.players[0].strike.dx,-.6)
 assert.equal(a.state.players[0].strike.dy,.8)
 assert.equal(a.state.players[0].weapon,2)
 assert.deepEqual(a.state.stock,[29,27,2])
 assert.deepEqual(a.state.pieces.map(s=>s.kind),['tower','wall'])
 assert.equal((await call(0,'watch',2)).state.pieces.length,0)
 for(let i=0;i<=5;i++)assert(!JSON.stringify(a).includes(auth(i)))
 for(const p of a.state.players)for(const field of ['sid','token','seen','input','packet','credit','ack','bag'])assert(!(field in p))
 assert((await call(6,'join',1)).error)
 for(let i=1;i<=43;i++)for(let j=1;j<=4;j++)await call(j,'sync',1,{},i*1000)
 const night=await call(0,'watch',1,{},43100)
 assert.equal(night.state.phase,'night');assert(night.state.enemies.length)
 assert.equal(night.state.players.length,4);assert(night.version>a.version)
 await admin('close')
 assert((await call(0,'watch',1)).error)
})

function combat(weapon,points){
 const m=newPractice('전사'),p=m.players[0]
 Object.assign(p,{weapon,x:0,y:0})
 // Fixed dummies during daytime isolate damage and movement of each projectile.
 m.enemies=points.map(([x,y],id)=>({id,x,y,type:1,hp:150,max:150}))
 const fire=(x,y)=>command(m,p,{seq:p.ack+1,cmd:'attack',aimX:x,aimY:y})
 return {m,p,fire,hp:()=>m.enemies.map(e=>e.hp)}
}
test('sword swings on a press only, locks the original arc and hits multiple enemies',()=>{
 const {m,p,fire,hp}=combat(0,[[40,0],[30,32],[0,15],[-5,0],[53,0]])
 p.input={attack:true}
 advance(m,1)
 assert.deepEqual(hp(),[150,150,150,150,150])
 fire(12,0);advance(m,.04);assert.equal(hp()[0],150)
 p.aimX=-1;fire(-1,0)
 advance(m,.09);assert.deepEqual(hp(),[98,98,150,150,150])
 advance(m,2);assert.deepEqual(hp(),[98,98,150,150,150])
 fire(-1,0);advance(m,.2);assert.deepEqual(hp(),[98,98,150,98,150])
})
test('arrows fly in a straight line, can miss, and stop at the first contact',()=>{
 const {m,p,fire,hp}=combat(1,[[137,0],[110,0],[14,23],[-10,0]])
 fire(1,0);advance(m,.22)
 assert.deepEqual(hp(),[150,150,150,150])
 advance(m,.1);assert.deepEqual(hp(),[150,109,150,150])
 assert.equal(p.strike.distance,98)
 advance(m,.2);fire(0,-2);advance(m,.6)
 assert.equal(p.strike.distance,220)
 assert.deepEqual(hp(),[150,109,150,150])
 advance(m,.1);fire(1,0);m.enemies[0].y=40;m.enemies[1].y=-40;advance(m,.6)
 assert.deepEqual(hp(),[150,109,150,150])
})
test('staff charges, then explodes at impact or at the end of the aimed ray',()=>{
 const {m,fire,hp}=combat(2,[[0,98],[24,96],[35,125],[0,-18],[23,-155]])
 fire(0,1);advance(m,.35);assert.deepEqual(hp(),[150,150,150,150,150])
 advance(m,.45);assert.deepEqual(hp(),[94,94,150,150,150])
 m.enemies[3].x=20
 fire(0,-1);advance(m,.65);assert.deepEqual(hp(),[94,94,150,150,94])
})

import {handle} from './api.js'
import {packReply,unpackReply} from './public/wire.js'
test('GitHub Pages and the original address share a game. CORS is restricted and wire decoding is independent',async()=>{
 const db=database(),origin='https://dltkdwhdhkd-design.github.io'
 const send=(body,site=origin,method='POST')=>handle(new Request('https://game.example/api',{
   method,headers:{origin:site,'content-type':site?'text/plain;charset=UTF-8':'application/json'},
   body:method==='POST'?JSON.stringify(body):null}),db)
 assert.equal((await send({},'https://another.example')).status,405)
 assert.equal((await send({},origin,'OPTIONS')).status,204)
 let resp=await send({op:'create',token:token(1),wire:2})
 assert.equal(resp.headers.get('access-control-allow-origin'),origin)
 const {code,state:m}=unpackReply(await resp.json())
 assert.equal(m.players[0].hp,100)
 const join=await (await send({op:'join',code,token:token(2)},'')).json()
 assert.equal(join.state.players.length,2)
 const first=await (await send({op:'sync',code,token:token(1),wire:2,actions:[
   {seq:1,cmd:'start'},{seq:2,cmd:'place',kind:'tower',x:80,y:-50},
   {seq:3,cmd:'attack',aimX:0,aimY:-1},{seq:4,cmd:'ping',x:92,y:12}
 ]})).json()
 assert.equal(first.wire,2)
 const state=unpackReply(first).state
 assert.equal(state.players.length,2)
 assert.equal(state.players[0].strike.dy,-1)
 assert.equal(state.players[0].ack,4)
 assert(!state.players[1].bag)
 assert.equal(state.pieces[0].kind,'tower')
 assert.equal(state.pings[0].x,92)
 const room=(await (await send({op:'sync',code,token:token(2)},'')).json()).state
 assert.equal(room.pings[0].x,92);assert.equal(room.stock[0],32)
 assert(!JSON.stringify(first).includes(token(1)))
})
test('team signals use server time, expire, and stay isolated across classes and teacher views',async()=>{
 const {call,admin}=await setupClass([2,1])
 await admin('start')
 const ping=(seq,x)=>({seq,cmd:'ping',x,y:99})
 await call(1,'sync',1,{actions:[ping(1,-999),ping(2,55),ping(3,'a')]},200)
 const read=async(i,op,t,now)=>(await call(i,op,t,{},now)).state
 assert.equal((await read(0,'watch',1,300)).pings[0].x,-750)
 assert.equal((await read(2,'sync',1,300)).pings.length,1)
 assert.equal((await read(3,'sync',2,300)).pings.length,0)
 assert.equal((await read(2,'sync',1,6600)).pings.length,0)
})
test('compact night frames retain projectiles, harvest timers and raid icons with no command log',()=>{
 const m=newPractice('샘'),p=m.players[0]
 command(m,p,{seq:2,cmd:'dusk'});advance(m,7)
 m.build[7].ready=m.clock+8
 m.enemies[0].raid=3
 p.weapon=1;command(m,p,{seq:3,cmd:'attack',aimX:.8,aimY:-.6});advance(m,.16)
 m.bank.orders.push(token(3))
 const frame={you:0,version:12,state:m}
 const msg=JSON.stringify(packReply(frame))
 assert(!msg.includes(token(3)))
 assert(msg.length<JSON.stringify(frame).length*.55)
 const n=unpackReply(JSON.parse(msg)).state
 assert.equal(n.enemies.length,m.enemies.length)
 assert.equal(n.enemies[0].raid,3)
 assert.equal(n.players[0].strike.w,1)
 assert.equal(n.players[0].strike.dx,.8)
 assert.equal(n.build.length,m.build.length)
 assert(n.build[7].ready>n.clock);assert.equal(n.build[8].ready,0)
})

import {cadence,screenPoint,trackMotion} from './public/motion.js'
test('latency compensation is bounded, stops at walls and does not alter hit detection',()=>{
 const make=(t,x)=>({team:1,phase:'night',clock:t,day:1,pieces:[],
   players:[{id:0,name:'test',x,y:62,moving:true,online:true,weapon:1,hp:100}],
   enemies:[{type:0,id:120,x,y:130,cd:0}]})
 const m=make(1.5,130)
 trackMotion(m,make(1,100),.1)
 const e=m.enemies[0],p=m.players[0]
 const ahead=screenPoint(e,5)
 assert(ahead.x>e.x&&ahead.x<e.x+9)
 assert.equal(e.x,130);assert.equal(p.x,130)
 assert(screenPoint(p,.3).x<=p.x+21)
 const blocked=make(2,145)
 blocked.pieces=[{kind:'wall',x:145,y:116,side:0}]
 trackMotion(blocked,m,.6)
 assert.equal(screenPoint(blocked.enemies[0],.3).x,145)
 const changed={...make(2,170),team:2}
 trackMotion(changed,m,.7)
 assert.equal(screenPoint(changed.players[0],.22).x,170)
})
test('slow links pipeline state updates, reserve input capacity and back off while disconnected',()=>{
 const frames=(rtt,legacy)=>{
   let flights=[],sends=0
   for(let ms=0;ms<10000;ms+=10){
     flights=flights.filter(t=>t>ms)
     const [gap,limit]=legacy?[75,1]:cadence(rtt,true,'night',false,true)
     if(flights.length>=limit||ms-(flights.at(-1)??0)+rtt<gap)continue
     flights.push(ms+rtt);sends++
   }
   return sends
 }
 assert(frames(400,false)>1.8*frames(400,true))
 assert.deepEqual(cadence(400,true,'night',true,true),[30,3])
 assert.deepEqual(cadence(400,true,'night',true,false),[800,1])
})
test('32 student classroom can send simultaneous night commands and view isolated compact frames',async()=>{
 const {call,admin}=await setupClass(Array(8).fill(4))
 await admin('start')
 const inputs=Array.from({length:32},(_,i)=>({student:i+1,team:1+Math.floor(i/4),seat:i%4}))
 for(const [step,t] of [6000,12000,18000,24000,30000,36000,42000,43000,43200,43500].entries()){
   const all=await Promise.all(inputs.map(({student,team,seat})=>call(student,'sync',team,{
     packet:step+1,input:{aimX:1,aimY:0},
     actions:step===7?[{seq:1,cmd:'place',kind:'wall',side:0,x:-105+70*seat,y:81},{seq:2,cmd:'attack',aimX:1,aimY:0}]:[]
   },t)))
   for(const r of all){
     const {state}=unpackReply(JSON.parse(JSON.stringify(packReply(r))))
     assert.equal(state.players.length,4)
     assert(!('inbox' in state))
   }
 }
 for(let team=1;team<=8;team++){
   const r=await call(0,'watch',team,{},43500)
   const {state}=unpackReply(JSON.parse(JSON.stringify(packReply(r))))
   assert.equal(state.phase,'night')
   assert.equal(state.team,team)
   assert.equal(state.pieces.length,4)
   assert(state.enemies.length>0)
   assert.deepEqual(state.stock,[28,28,3])
   assert(state.players.every(p=>p.strike&&!p.bag))
 }
})

import {edgeX,edgeY,model,refund,towerRange,slowFactor} from './public/world.js'
test('expanded bounds cover four times the area, including gathering and building in distant sectors',()=>{
 const m=newPractice('정찰'),p=m.players[0]
 assert.equal(edgeX*edgeY,4*375*276)
 assert.equal(sites.filter(s=>s.outer).length,64)
 for(const x of [-1,1])for(const y of [-1,1]){
   walk(p,x,y,30)
   assert.equal(p.x,x*750);assert.equal(p.y,y*552)
   assert.equal(buildError(m,{x:x*660,y:y*336,kind:'tower',side:0,variant:2}),'')
 }
 const index=sites.findIndex(s=>s.outer&&s.item===3)
 p.x=sites[index].x;p.y=sites[index].y
 command(m,p,{cmd:'take',site:index,seq:2})
 assert.deepEqual(p.bag,[7,6,5])
 command(m,p,{cmd:'dusk',seq:3})
 advance(m,1)
 assert(m.enemies.some(e=>Math.abs(e.y)>500))
})
test('server rejects invalid blueprints and prices all variants including upgrades and removal',()=>{
 for(const kind of ['wall','tower'])for(const variant of [0,1,2]){
   const m=newPractice('건축'),p=m.players[0]
   const send=(cmd,body)=>command(m,p,{cmd,...body,seq:p.ack+1})
   const plan={kind,side:0,x:0,y:80}
   for(const bad of [-1,3,'1',null,1.2])send('place',{...plan,variant:bad})
   assert.equal(m.pieces.length,0)
   m.stock=[100,100,100]
   send('place',{...plan,variant})
   const b=m.pieces[0]
   assert.deepEqual(m.stock,model(b).cost.map(n=>100-n))
   assert.equal(b.hp,model(b).hp)
   p.x=b.x;p.y=b.y
   send('improve',{site:b.id})
   assert.equal(b.hp,model(b).hp+model(b).gain)
   if(kind==='tower')assert.equal(towerRange(b),model(b).range+12)
   assert.deepEqual(refund(b),m.stock.map(n=>100-n))
   send('remove',{site:b.id})
   assert.deepEqual(m.stock,[100,100,100])
 }
})
const dummy=(id,x,y,hp=100)=>({id,x,y,type:1,hp,max:hp,cd:0,frost:0})
test('stone absorbs each impact, thorns retaliate exactly once and award gold',()=>{
 for(let variant=0;variant<3;variant++){
   const m=newPractice('방어'),p=m.players[0]
   command(m,p,{cmd:'place',seq:2,kind:'wall',side:0,variant,x:0,y:80})
   command(m,p,{cmd:'dusk',seq:3})
   m.enemies=[dummy(30,0,94,14)]
   advance(m,.1)
   const w=m.pieces[0]
   assert.equal(w.max-w.hp,variant===1?9:14)
   assert.equal(m.kills,+(variant===2))
   assert.equal(m.bank.gold,variant===2?32:30)
 }
})
test('frost and fire share splash area, expire and serialize to players and spectators',()=>{
 const m=newPractice('궁수'),p=m.players[0]
 for(const variant of [1,2])command(m,p,{cmd:'place',seq:variant+1,kind:'tower',x:variant===1?-28:28,y:65,variant})
 command(m,p,{cmd:'dusk',seq:4})
 m.enemies=[dummy(30,0,127),dummy(31,0,147),dummy(32,0,210)]
 advance(m,.05)
 const [a,b,c]=m.enemies
 assert.equal(slowFactor(b),.55)
 assert.equal(slowFactor({...b,type:3}),.78)
 assert.equal(b.hp,100)
 assert.equal(c.burnTicks,undefined)
 assert.equal(slowFactor(c),1)
 const copy=unpackReply(JSON.parse(JSON.stringify(packReply({state:m})))).state
 assert.deepEqual(copy.pieces.map(s=>s.variant),[1,2])
 assert(copy.enemies.slice(0,2).every(e=>e.frost&&e.burnTicks))
 assert(copy.effects.some(e=>e.type==='ice')&&copy.effects.some(e=>e.type==='fire'))
 m.pieces=[]
 advance(m,2.1)
 assert.equal(slowFactor(b),1)
 assert.equal(b.burnTicks,0)
 assert.equal(b.hp,80)
 assert.equal(a.hp,56)
})

import {skillCap,gearLevel,emptySkills} from './public/world.js'
import {weaponStats} from './public/sim.js'
import {fares,waveType,forecast} from './public/economy.js'
const orderFor=(m,p)=>(cmd,fields={})=>command(m,p,{...fields,cmd,seq:p.ack+1})
function nightLab(type,x,y){
 const m=newPractice('시험'),p=m.players[0]
 p.x=-350;p.y=-250
 m.phase='night';m.total=m.count=1
 const e={...dummy(99,x,y,500),type}
 m.enemies=[e]
 return {m,e,p}
}
test('breaker diverts to nearby walls and deals triple structure damage',()=>{
 const {m,e}=nightLab(4,0,132)
 const wall={kind:'wall',variant:0,x:55,y:109,side:0,hp:150,max:150,lv:1}
 m.pieces.push(wall)
 advance(m,.15);assert(e.x>0)
 advance(m,.9);assert.equal(wall.hp,150-54)
 assert(m.effects.some(f=>f.type==='smash'))
})
test('archer telegraphs a stationary point, can be dodged and ignores distant spike retaliation',()=>{
 const {m,e,p}=nightLab(5,0,200)
 p.x=0;p.y=100
 advance(m,.1)
 assert.equal(e.y,200)
 assert.equal(e.aim.y,100)
 const snapshot=unpackReply(JSON.parse(JSON.stringify(packReply({state:m}))))
 assert.equal(snapshot.state.enemies[0].aim.y,100)
 p.x=50;advance(m,.8)
 assert.equal(p.hp,100)
 assert(m.effects.some(f=>f.type==='bolt'))
 const spike={kind:'wall',variant:2,x:0,y:133,side:0,hp:190,max:190,lv:1}
 m.pieces=[spike];p.x=-350
 advance(m,2)
 assert.equal(spike.hp,175);assert.equal(e.hp,500)
 assert.equal(m.build[0].hp,600)
})
test('bats cross walls, ignore swords and get priority from normal arrow towers',()=>{
 const {m,e}=nightLab(6,0,125)
 m.pieces.push({kind:'wall',variant:2,x:0,y:80,side:0,hp:190,lv:1})
 advance(m,1.6)
 assert(e.y<50);assert(m.build[0].hp<600);assert.equal(m.pieces[0].hp,190)
 const {m:arena,fire,hp,p}=combat(0,[[36,0]])
 arena.enemies[0].type=6
 fire(1,0);advance(arena,.5);assert.deepEqual(hp(),[150])
 p.weapon=1;fire(1,0);advance(arena,.45);assert.deepEqual(hp(),[109])
 p.weapon=2;advance(arena,.1);fire(1,0);advance(arena,.5);assert.deepEqual(hp(),[53])
 const lab=nightLab(6,0,196)
 lab.m.enemies.push(dummy(101,0,133))
 lab.m.pieces=[{kind:'tower',variant:0,lv:1,x:0,y:100,hp:170}]
 advance(lab.m,.05)
 assert.equal(lab.e.hp,483);assert.equal(lab.m.enemies[1].hp,100)
})
test('forecast matches each special wave, including the boss and the three paid raid variants',async()=>{
 for(let d=1;d<15;d++){
   const types=new Set(Array.from({length:15},(_,i)=>waveType(d,i)).filter(t=>t>=3))
   assert.deepEqual(types,new Set(forecast(d)))
 }
 for(const type of [4,5,6]){
   const {trade,admin,call,day}=await setupClass([1,1])
   await admin('start');day(5)
   assert.equal((await trade(1,1,'raid',{to:2,n:1,type})).gold,30-fares[type])
   const r=unpackReply(JSON.parse(JSON.stringify(packReply(await call(0,'watch',2)))))
   assert.equal(r.state.bank.queue[0].type,type)
   const m=newPractice('연습')
   assert.equal(deal(m,null,{kind:'raid',type,n:1,id:token(1)}),'')
   orderFor(m,m.players[0])('dusk');advance(m,.1)
   assert.equal(m.enemies[0].type,type)
 }
})
test('players freely mix talents, reassign by day and earn the same points at dawn',()=>{
 const m=newPractice('A'),p=m.players[0],q=hero(1,'B','',0)
 m.players.push(q)
 const send=orderFor(m,p)
 assert.equal(skillCap(m,p),3)
 for(const invalid of [[4,0,0,0,0,0],[3,1,0,0,0,0],[1,-1,0,0,0,0],[1],[0,1.1,0,0,0,0],null])
   send('train',{skills:invalid})
 assert.deepEqual(p.skills,emptySkills())
 send('train',{skills:[1,0,1,1,0,0]})
 assert.deepEqual(p.skills,[1,0,1,1,0,0])
 assert.deepEqual(q.skills,emptySkills())
 send('train',{skills:[0,2,0,0,0,1]})
 const pos=sites[1];p.x=pos.x;p.y=pos.y
 send('take',{site:1});assert.equal(p.bag[0],8)
 send('dusk');send('train',{skills:emptySkills()})
 assert.equal(p.skills[1],2)
 p.kills=20;m.count=m.total;advance(m,.05)
 assert.equal(skillCap(m,p),5);assert.equal(skillCap(m,q),5)
 m.day=9;assert.equal(skillCap(m,q),12)
})
test('team forge checks location, phase, cost, stale upgrades and strike stats',()=>{
 const m=newPractice('A'),p=m.players[0],q=hero(1,'B','',0),send=orderFor(m,p)
 m.players.push(q)
 const offer={weapon:1,level:1}
 p.x=100;send('forge',offer);assert.equal(gearLevel(m,1),1)
 p.x=0;send('forge',offer);send('forge',offer)
 assert.deepEqual(m.stock,[31,29,2])
 assert.equal(gearLevel(m,1),2)
 orderFor(m,q)('train',{skills:[0,3,0,0,0,0]})
 q.x=q.y=0;m.enemies=[dummy(50,250,0)]
 orderFor(m,q)('attack',{aimX:1,aimY:0})
 assert.equal(q.strike.rank,3)
 send('forge',{...offer,level:2});assert.equal(gearLevel(m,1),3)
 advance(m,.6)
 assert.equal(m.enemies[0].hp,100-weaponStats(1,2,3).damage)
 send('forge',{weapon:2,level:1});assert.equal(gearLevel(m,2),1)
 assert.equal(weaponStats(0,3,2).range,68)
 assert.equal(weaponStats(2,3,3).blast,78)
 m.stock=[99,99,99];send('dusk');send('forge',{weapon:0,level:1})
 assert.equal(gearLevel(m,0),1)
})
test('survival, field repairs and shared resources work without a class assignment',()=>{
 const {m,p}=nightLab(1,0,85)
 p.x=0;p.y=84;p.skills=[0,0,0,3,0,0]
 advance(m,.15);assert.equal(p.hp,94)
 m.phase='day';p.skills=[0,0,0,0,3,0];p.y=0
 const send=orderFor(m,p)
 m.build[0].hp=100;send('mend',{site:0});assert.equal(m.build[0].hp,395)
 m.kills=9;m.enemies=[dummy(20,35,0,10)]
 const before=[...m.stock]
 send('attack',{aimX:1,aimY:0});advance(m,.4)
 assert.deepEqual(m.stock,before.map((v,i)=>v+(i===2?1:2)))
})
test('teacher, teammates and moved players see the correct skills and team weapon levels',async()=>{
 const {call,admin}=await setupClass([2,1])
 const skills=[0,2,0,0,1,0]
 await call(1,'sync',1,{actions:[{cmd:'train',seq:1,skills}]})
 await admin('start')
 await call(1,'sync',1,{actions:[{cmd:'forge',seq:2,weapon:1,level:1}]})
 const watch=unpackReply(JSON.parse(JSON.stringify(packReply(await call(0,'watch',1)))))
 assert.deepEqual(watch.state.players[0].skills,skills)
 assert.equal(watch.state.gear[1],2)
 const before=(await call(0,'board')).classroom[0].members.find(s=>s.seat===0)
 await admin('move',1,{student:before.id,to:2})
 const moved=await call(1,'sync',1)
 assert.equal(moved.state.team,2)
 assert.deepEqual(moved.state.players.find(q=>q.id===moved.you).skills,skills)
 assert.equal(moved.state.gear[1],1)
})
test('a second shot at the first legal moment cannot erase a max range arrow',()=>{
 for(const level of [1,2,3,4,5]){
   const spec=weaponStats(1,level)
   const {m,fire,hp}=combat(1,[[spec.range,0],[-spec.range,0]])
   m.gear[1]=level
   fire(1,0);advance(m,spec.cool)
   fire(-1,0);advance(m,.6)
   assert.deepEqual(hp(),[150-spec.damage,150-spec.damage])
 }
})
test('a slightly early online attack waits for cooldown and keeps its direction without repeating',()=>{
 const {m,p,fire,hp}=combat(1,[[80,0],[-80,0]])
 delete m.practice
 fire(1,0);advance(m,.44)
 fire(-1,0);fire(1,0)
 command(m,p,{seq:p.ack+1,cmd:'weapon',weapon:0})
 advance(m,.04)
 assert.deepEqual(hp(),[109,150])
 assert.equal(p.strike.dx,1)
 advance(m,.03)
 assert.equal(p.strike.dx,-1)
 assert.equal(p.strike.w,1)
 advance(m,2)
 assert.deepEqual(hp(),[109,109])
})
test('a support signal disappears when its sender moves, even if the seat is reused',async()=>{
 const {call,admin}=await setupClass([2,1])
 const list=(await admin('start')).classroom
 const signal=(i,team)=>call(i,'sync',team,{actions:[{cmd:'ping',seq:1,x:i*20,y:100}]})
 await signal(1,1);await signal(2,1);await signal(3,2)
 const student=list[0].members[0].id,swap=list[1].members[0].id
 await admin('move',1,{student,to:2,swap})
 assert.deepEqual((await call(0,'watch',1)).state.pings.map(p=>p.x),[40])
 assert.deepEqual((await call(0,'watch',2)).state.pings,[])
 await call(2,'leave',1)
 assert.deepEqual((await call(0,'watch',1)).state.pings,[])
})
test('an idle team crossing dusk commits the new phase before a teacher reads it',async()=>{
 const {call,admin}=await setupClass([1])
 await admin('start')
 for(let n=1;n<=7;n++)await call(1,'sync',1,{packet:n},n*5990)
 const dusk=await call(1,'sync',1,{packet:8},42020)
 assert.equal(dusk.state.phase,'night')
 const view=await call(0,'watch',1,{},42021)
 assert.equal(view.state.phase,'night')
 assert.equal(view.version,dusk.version)
})

import {earnGold,raidCap,unlockDay} from './public/economy.js'
test('classroom income ramps up after protected days and practice keeps its own economy',()=>{
 const a={...empty(),team:1}
 assert.equal(a.bank.gold,10)
 for(const [d,div,reward,dawn] of [[1,3,2,4],[2,2,3,6],[3,1,5,8]]){
   a.day=d
   for(const source of ['kill','gather']){
     const before=a.bank.gold
     for(let i=1;i<div;i++)earnGold(a,source,1)
     assert.equal(a.bank.gold,before)
     earnGold(a,source,1);assert.equal(a.bank.gold,before+1)
   }
   const before=a.bank.gold
   earnGold(a,'chest',5);earnGold(a,'dawn',8)
   assert.equal(a.bank.gold,before+reward+dawn)
 }
 assert.equal(newPractice('A').bank.gold,30)
})
test('both teams must unlock a unit and all senders share the recipient limit',async()=>{
 const make=(day,team)=>{const m={...empty(),phase:'day',team,day};m.bank.gold=1000;return m}
 const send=(a,b,type,n=1)=>deal(a,b,{kind:'raid',type,n,id:crypto.randomUUID().replaceAll('-','')})
 for(const [type,day] of unlockDay.entries()){
   const a=make(day,1),b=make(day-1,2)
   assert(send(a,b,type));assert(send(b,a,type));assert.equal(a.bank.gold,1000)
   b.day=day;assert.equal(send(a,b,type),'')
 }
 const dst=make(2,8)
 assert.equal(send(make(5,1),dst,0,2),'')
 assert(send(make(4,2),dst,0))
 assert.equal(dst.bank.received,raidCap(2))
 const boss=make(6,1)
 assert.equal(send(make(6,2),boss,3),'')
 assert(send(make(6,3),boss,3))
 assert.equal(send(make(10,4),make(10,5),3),'')
 const {admin,trade,call,day}=await setupClass([1,1,1,1])
 await admin('start');day(2,10)
 const result=await Promise.all([1,2,3].map(i=>trade(i,i,'raid',{to:4,type:0,n:1})))
 assert.equal(result.filter(r=>r.message).length,2)
 assert.equal((await call(4,'sync',4)).state.bank.queue.length,2)
})
test('teacher kick blocks only the removed participant across teams and allows readmission',async()=>{
 const {call,admin,auth}=await setupClass([2,1])
 const teacher=await call(0,'board'),student=teacher.classroom[0].members[0].id
 assert((await call(2,'manage',1,{cmd:'kick',student})).error)
 const result=await admin('kick',1,{student})
 assert.equal(result.classroom[0].count,1)
 assert.equal(result.removed.length,1)
 assert(!JSON.stringify(result).includes(auth(1)))
 assert(!(await call(2,'groups')).removed)
 for(const [op,team] of [['join',0],['join',2],['sync',1]])assert((await call(1,op,team)).kicked)
 assert((await call(1,'arena',1)).error)
 assert((await admin('kick',1,{student})).error)
 await admin('allow',0,{student:result.removed[0].id})
 assert.equal((await call(1,'join',2)).state.team,2)
})
test('only participating teams count, the survivor wins once and the same classroom can play again',async()=>{
 const {call,admin}=await setupClass([1,1,0])
 const first=await admin('start',1)
 assert.equal(first.classroom[0].phase,'day')
 assert.equal((await call(0,'board')).classroom[0].phase,'day')
 await admin('start',2)
 assert((await admin('next')).error)
 await call(1,'leave',1)
 const results=(await call(0,'board')).classroom
 assert.deepEqual(results.map(r=>r.phase),['lost','won','lobby'])
 const winner=(await call(2,'sync',2,{},5000)).state
 assert.equal(winner.champion,2);assert.equal(winner.phase,'won')
 const view=unpackReply(JSON.parse(JSON.stringify(packReply(await call(0,'watch',1)))))
 assert.equal(view.state.champion,2)
 assert.equal(standings(results)[0].id,2)
 assert.equal(standings(results)[1].rank,2)
 const next=await admin('next')
 assert(next.classroom.every(r=>r.phase==='lobby'))
 assert.equal((await call(2,'sync',2)).state.champion,undefined)
 assert.equal((await admin('start')).classroom[1].phase,'day')
})
test('a fallen base ends the contest immediately even without instructor polling',async()=>{
 const {call,admin,db,code}=await setupClass([1,1])
 await admin('start')
 const old=db.prepare('SELECT data FROM rooms WHERE code=?').bind(code+':01').first()
 const m=JSON.parse(old.data)
 Object.assign(m,{phase:'night',count:1,total:1,enemies:[dummy(88,0,15)]})
 m.build[0].hp=1
 db.prepare('UPDATE rooms SET data=? WHERE code=?').bind(JSON.stringify(m),code+':01').run()
 const end=await call(1,'sync',1,{packet:1},100)
 assert.equal(end.state.phase,'lost')
 assert.equal(end.state.champion,2)
 assert.equal((await call(2,'sync',2,{packet:1},200)).state.phase,'won')
 assert.equal((await call(0,'watch',2)).state.champion,2)
})
test('temporary disconnection has a grace period and an abandoned class has no winner',async()=>{
 const {call,admin}=await setupClass([1,1])
 await admin('start')
 assert((await call(0,'board',0,{},119900)).classroom.every(g=>g.phase==='day'))
 assert((await call(0,'board',0,{},120100)).classroom.every(g=>g.phase==='lost'))
})
test('wyverns fly over walls to strike a nearby tower and dragons warn before area damage',()=>{
 const {m,e}=nightLab(7,0,160)
 const tower={kind:'tower',x:46,y:96,lv:1,variant:0,cd:9,hp:150,max:150}
 const wall={kind:'wall',side:0,x:0,y:136,lv:1,variant:0,hp:150,max:150}
 m.pieces.push(wall,tower);advance(m,1.55)
 assert.equal(wall.hp,150);assert(tower.hp<150);assert(e.x>0)
 const lab=nightLab(8,0,110),d=lab.m
 lab.p.x=5;lab.p.y=10
 d.pieces.push({...wall,y:39},{...wall,y:96})
 advance(d,.2)
 assert(lab.e.aim);assert.equal(d.build[0].hp,600)
 lab.p.x=115;advance(d,1.5)
 assert.equal(lab.p.hp,100);assert(d.build[0].hp<600)
 assert(d.pieces[0].hp<150);assert.equal(d.pieces[1].hp,150)
 assert(d.effects.some(f=>f.type==='breath'))
})
test('all modes scale beyond the tenth night and the dragon ends each tenth wave',()=>{
 for(const mode of ['casual','class','practice']){
   const m=newPractice('A')
   if(mode!=='practice')delete m.practice
   if(mode==='class')m.team=1
   let total=0,hp=0
   for(let day=1;day<=21;day++){
     m.left=.01;advance(m,.05)
     assert.equal(m.phase,'night');assert(m.total>total);total=m.total
     advance(m,1)
     assert(m.enemies[0].hp>hp);hp=m.enemies[0].hp
     m.count=m.total-1;m.delay=0
     if(day%10===0){
       advance(m,.1);assert.equal(m.count,m.total-1)
       m.enemies=[];advance(m,.05)
       assert.equal(m.enemies[0].type,8)
     }
     m.count=m.total;m.enemies=[];advance(m,.05)
     assert.equal(m.phase,'day');assert.equal(m.day,day+1)
   }
 }
})
test('a raid from team 1 to team 3 leaves team 2 untouched',async()=>{
 const {admin,call,trade,day}=await setupClass([1,1,1])
 await admin('start');await day(2,10)
 const r=await trade(1,1,'raid',{to:3,type:0,n:1})
 assert.equal(r.gold,5)
 assert.deepEqual(r.teams.map(g=>g.received),[0,0,1])
 assert.equal((await call(2,'sync',2)).state.bank.queue.length,0)
 const m=(await call(3,'sync',3)).state
 assert.deepEqual(m.bank.queue,[{type:0,from:1}])
 m.players[0].input={};m.left=.05;advance(m,2)
 assert.equal(m.enemies.filter(e=>e.raid===1&&e.type===0).length,1)
})
test('stone supplies: new stock, nearby and outlying quarries, regeneration',()=>{
 for(const outer of [false,true]){
   const m=newPractice('채석'),p=m.players[0],site=sites.findIndex(s=>s.item===1&&!!s.outer===outer)
   assert.equal(m.stock[1],32)
   p.x=sites[site].x;p.y=sites[site].y
   orderFor(m,p)('take',{site})
   assert.equal(p.bag[1],outer?15:10);assert.equal(m.build[site].ready-m.clock,14)
   p.bag=[0,0,0];advance(m,13);orderFor(m,p)('take',{site});assert.equal(p.bag[1],0)
   advance(m,1.1);orderFor(m,p)('take',{site});assert.equal(p.bag[1],outer?15:10)
 }
})
test('private offers are visible to the intended pair only, fulfill once and use the original terms',async()=>{
 const {admin,call,trade}=await setupClass([1,1,1]);await admin('start')
 const r=await trade(1,1,'propose',{side:'buy',to:3,item:1,n:4,unit:2})
 assert.equal(r.gold,10);assert.equal(r.stock[1],32)
 const offer=r.requests[0].id
 assert.deepEqual((await call(2,'arena',2)).requests,[])
 assert((await trade(2,2,'accept',{to:1,offer})).error)
 assert((await trade(1,1,'accept',{to:3,offer})).error)
 assert.equal((await call(3,'arena',3)).requests[0].id,offer)
 const decide=()=>trade(3,3,'accept',{to:1,offer,unit:99,n:20,item:2})
 const pair=await Promise.all([decide(),decide()])
 assert.equal(pair.filter(x=>x.message).length,1)
 for(const [id,stone,gold] of [[1,36,2],[2,32,10],[3,28,18]]){
   const x=await call(id,'arena',id)
   assert.deepEqual([x.stock[1],x.gold,x.requests.length],[stone,gold,0])
 }
})
test('private sale can be declined, withdrawn or expire and cannot overspend',async()=>{
 const {admin,call,trade}=await setupClass([1,1]);await admin('start')
 const sell=()=>trade(1,1,'propose',{side:'sell',to:2,item:2,n:2,unit:6})
 const ref=async()=>(await sell()).requests[0].id
 let offer=await ref()
 assert((await sell()).error)
 assert((await trade(2,2,'accept',{to:1,offer})).error)
 assert.equal((await trade(2,2,'decline',{to:1,offer})).requests.length,0)
 assert.equal((await trade(1,1,'withdraw',{to:2,offer:await ref()})).requests.length,0)
 offer=await ref()
 assert.deepEqual((await call(1,'arena',1)).stock,[40,32,3])
 assert.equal((await call(2,'arena',2)).gold,10)
 const h=newPractice('판매');h.team=1;h.practice=false
 const g=newPractice('구매');g.team=2;g.practice=false
 assert.equal(deal(h,g,{id:token(1),kind:'propose',item:0,side:'sell',n:1,unit:1},100),'')
 assert.match(deal(g,h,{id:token(2),kind:'accept',offer:token(1)},90101),/만료/)
})
import {roundReport,record} from './public/economy.js'
import {reportView} from './public/reports.js'
test('reports count completed actions, actual recovery, damage without overkill and separate defensive kills',()=>{
 const m=newPractice('<기지>'),p=m.players[0],doIt=orderFor(m,p)
 doIt('place',{kind:'wall',x:0,y:80,side:0});doIt('place',{kind:'wall',x:0,y:80,side:0})
 p.x=p.y=0;m.build[0].hp=540;doIt('mend',{site:0});doIt('mend',{site:0})
 doIt('forge',{weapon:0,level:1})
 const site=sites.findIndex(s=>s.item===1)
 p.x=sites[site].x;p.y=sites[site].y;doIt('take',{site})
 p.x=p.y=0;m.enemies=[dummy(1,28,0,21)]
 doIt('attack',{aimX:1,aimY:0});advance(m,.45)
 doIt('attack',{aimX:1,aimY:0});advance(m,.45)
 assert.equal(roundReport(m),undefined)
 m.kills+=2;m.phase='lost'
 const report=roundReport(m),t=report.totals
 assert.deepEqual([t.builds,t.repairs,t.healed,t.upgrades,t.gathered,t.stone,t.attacks,t.damage,t.kills,report.defenses],[1,1,60,1,10,10,2,21,1,2])
 assert.deepEqual(report.mvps,['<기지>'])
 assert(!reportView(report).includes('<기지>'))
})
test('support activities can earn MVP, misses cannot and equal contributions share the award',()=>{
 const m=empty(),a=hero(0,'A','',0),b=hero(1,'B','',0)
 m.players=[a,b];m.phase='won'
 record(m,a,'attacks',700)
 assert.deepEqual(roundReport(m).mvps,[])
 record(m,b,'gathered',16);record(m,b,'builds');record(m,b,'healed',19)
 record(m,a,'damage',100);record(m,a,'kills')
 assert.deepEqual(roundReport(m).mvps,['B'])
 record(m,a,'gathered',16)
 assert.deepEqual(roundReport(m).mvps,['A','B'])
})
test('team results survive transfers, exits and wire transport, then clear on next game',async()=>{
 const {admin,call}=await setupClass([2,1]);const b=await admin('start')
 const student=b.classroom[0].members[0].id
 await call(1,'sync',1,{actions:[{seq:1,cmd:'place',kind:'wall',side:0,x:0,y:80}]})
 await admin('move',1,{student,to:2})
 await call(2,'leave',1)
 const board=(await call(0,'board')).classroom
 assert.equal(board[0].report.totals.builds,1)
 assert.equal(board[1].report.totals.builds,0)
 assert.equal(board[0].report.mvps[0],'대원1')
 const r=packReply(await call(1,'sync',2,{packet:2}))
 assert(!JSON.stringify(r).includes(student))
 assert.deepEqual(unpackReply(r).state.report,board[1].report)
 assert.deepEqual((await call(3,'arena',2)).teams[0].report,board[0].report)
 assert.equal((await admin('next')).classroom[0].report,undefined)
})
test('raid budget allows twenty goblins, two dragons or a mixed force and refreshes at dawn',async()=>{
 for(const wave of [[[1,20]],[[8,2]],[[8,1],[1,10]]]){
   const {admin,call,trade,day}=await setupClass([1,1,1])
   await admin('start');await day(11,500)
   for(const [type,n] of wave)assert((await trade(1,1,'raid',{to:3,type,n})).message)
   const r=await call(1,'arena',1)
   assert.equal(r.teams[0].sentCost,20);assert.equal(r.teams[2].receivedCost,20)
   assert.equal(r.teams[1].receivedCost,0)
   assert((await trade(1,1,'raid',{to:2,type:0,n:1})).error)
   assert((await trade(2,2,'raid',{to:3,type:0,n:1})).error)
   const m=(await call(3,'sync',3)).state
   assert.deepEqual(m.bank.queue.map(q=>q.type),wave.flatMap(([t,n])=>Array(n).fill(t)))
   m.players[0].input={};m.bank.queue=[];m.phase='night';m.total=m.count=1
   advance(m,.1);assert.equal(m.day,12);assert.equal(m.bank.receivedCost,0)
 }
})
import {near,nightShop,shopId,options} from './public/world.js'
test('night merchant can open from night five, respects range, inventory, wallet and command replay',()=>{
 for(const day of [4,5,6,11,20]){
   const m=newPractice('상인'),p=m.players[0],send=orderFor(m,p)
   m.day=day
   m.shopSeed=0
   while(day>=5&&!rollShop(m))m.shopSeed++
   assert(!nightShop(m));send('dusk')
   if(day<5){assert(!nightShop(m));continue}
   const s=nightShop(m)
   assert(s);assert.equal(near(m,p,s),shopId)
   assert.equal(options(m,p,shopId)[0].cmd,'visit')
   assert.equal(buildError(m,{kind:'tower',side:0,x:s.x,y:s.y}),'야간 상점과 겹쳐요')
   const order={day,n:5,item:1}
   send('purchase',order);assert.equal(m.bank.gold,30)
   p.x=s.x;p.y=s.y
   for(const bad of [{item:-1},{item:3},{item:'1'},{n:-1},{n:25},{n:1.5},{day:day-1}])send('purchase',{...order,...bad})
   assert.deepEqual(m.stock,[40,32,3]);assert.equal(m.bank.gold,30)
   send('purchase',order)
   command(m,p,{...order,cmd:'purchase',seq:p.ack})
   assert.equal(m.bank.gold,15);assert.equal(m.stock[1],37)
   send('purchase',{...order,item:2});assert.equal(m.bank.gold,15)
   m.total=m.count=1;advance(m,.1)
   assert(!m.shop);assert(!nightShop(m))
   send('purchase',order);assert.equal(m.stock[1],39)
 }
})
test('night merchant moves clear of construction and survives the network snapshot',()=>{
 const m=newPractice('상인')
 m.day=5
 m.shopSeed=0
 const original=rollShop(m)
 m.pieces=[{...original,kind:'tower',side:0,id:1001,lv:1,hp:80,max:80}]
 orderFor(m,m.players[0])('dusk')
 assert.notDeepEqual(m.shop,original)
 const r=unpackReply(JSON.parse(JSON.stringify(packReply({state:m,you:0}))))
 assert.deepEqual(nightShop(r.state),m.shop)
})
test('class creation caps new rooms at eight teams with a maximum of four seats each',async()=>{
 const db=database()
 for(const count of [0,9,12,8.5])assert((await request(db,{op:'teach',token:token(1),count})).error)
 const r=await request(db,{op:'teach',token:token(1),count:8})
 assert.equal(r.classroom.length,8)
 assert((await request(db,{op:'join',code:r.code,team:9,token:token(2)})).error)
})
test('after the first dragon health and damage ramp up, with extra wyverns from day 13',()=>{
 for(const day of [1,10,11,13,15,18]){
   const m=newPractice('A')
   m.day=day;m.left=.01;advance(m,.85)
   const extra=Math.max(0,day-10)
   assert.equal(m.enemies[0].hp,Math.round((28+13*(day-1))*(1+.16*extra)))
   const lab=nightLab(0,0,15)
   lab.m.day=day;advance(lab.m,.05)
   assert.equal(600-lab.m.build[0].hp,Math.round((8+2*day)*(1+.095*extra)))
   const types=Array.from({length:24},(_,i)=>waveType(day,i,80))
   assert.equal(types.filter(k=>k===7).length,day>=13?2:day>=4?1:0)
 }
})
test('a full team holds a dropped seat for two minutes, including after teacher reassignment',async()=>{
 const {admin,call,auth}=await setupClass([4,4])
 const start=await admin('start')
 const student=start.classroom[0].members[0].id,swap=start.classroom[1].members[0].id
 await call(1,'sync',1,{actions:[{cmd:'train',seq:1,skills:[0,3,0,0,0,0]},{cmd:'weapon',seq:2,weapon:2}]})
 await call(2,'sync',1,{packet:2},61000)
 assert((await call(9,'join',1,{name:'대원1'},61500)).error)
 const b=await call(0,'board',0,{},62000)
 assert.equal(b.classroom[0].count,4)
 assert(b.classroom[0].members.find(p=>p.id===student).reconnecting)
 await call(0,'manage',1,{cmd:'move',student,to:2,swap},65000)
 const r=await call(1,'join',1,{resume:true},90000)
 assert.equal(r.state.team,2);assert.equal(r.state.players.length,4)
 const me=r.state.players.find(p=>p.id===r.you)
 assert.equal(me.name,'대원1');assert.equal(me.weapon,2);assert.equal(me.skills[1],3)
 assert(!JSON.stringify(r).includes(auth(1)))
 assert((await call(9,'join',2,{name:me.name,resume:true},91000)).expired)
 await call(1,'leave',2,{},92000)
 assert((await call(1,'join',2,{resume:true},93000)).expired)
})
test('resume cannot replace an expired or expelled student',async()=>{
 const {admin,call}=await setupClass([2,1])
 const row=(await admin('start')).classroom[0]
 await admin('kick',1,{student:row.members[0].id})
 assert((await call(1,'join',1,{resume:true})).kicked)
 assert((await call(2,'join',1,{resume:true},120001)).expired)
})
test('manual rescue requires a living nearby teammate, is immediate, and cannot be repeated',()=>{
 const {m,p}=nightLab(1,0,15)
 p.x=0;p.y=13;p.hp=1;advance(m,.05)
 assert.equal(p.hp,0);assert.equal(p.revive,12)
 const q=hero(1,'조원','',0);q.x=55;q.y=13;m.players.push(q)
 const rescue=()=>orderFor(m,q)('rescue',{player:p.id})
 rescue();assert.equal(p.hp,0)
 q.x=10;q.hp=0;q.revive=8;rescue();assert.equal(p.hp,0)
 q.hp=100;q.revive=0;rescue()
 assert.deepEqual([p.hp,p.revive,p.x,p.y,p.life],[100,0,0,13,1])
 p.hp=30;rescue();assert.equal(p.hp,30)
 assert.equal(m.records.find(r=>r.name==='조원').rescues,1)
 m.enemies[0].cd=0;advance(m,.05);assert.equal(p.hp,30)
})
test('automatic respawn takes 12 seconds even across dawn',()=>{
 const {m,p}=nightLab(1,0,15)
 p.x=0;p.y=13;p.hp=1;advance(m,.05)
 m.enemies=[];advance(m,11.9)
 assert.equal(m.phase,'day');assert.equal(p.hp,0);assert(p.revive>0)
 advance(m,.1)
 assert.deepEqual([p.hp,p.revive,p.x,p.y,p.life],[100,0,-27,34,1])
})

import {rollShop,forgeCost,validLook,lookCount} from './public/world.js'
import {rollDrops} from './public/sim.js'
test('shop lottery is shared per classroom night, closed nights stay closed, locations vary',async()=>{
 const {db,code,admin,call}=await setupClass([1,1])
 await admin('start',2);await admin('start',1)
 const {results}=await db.prepare('select data from rooms where code like ?').bind(code+':%').all()
 const [a,b]=results.map(r=>JSON.parse(r.data))
 assert(Number.isInteger(a.shopSeed));assert.equal(a.shopSeed,b.shopSeed)
 assert(!('shopSeed' in (await call(1,'sync',1)).state))
 const spots=new Set()
 for(let day=1;day<=500;day++){
   a.day=b.day=day
   const s=rollShop(a)
   assert.deepEqual(rollShop(b),s)
   if(day<5)assert(!s)
   if(!s)continue
   assert(Math.abs(s.x)<edgeX&&Math.abs(s.y)<edgeY)
   assert(sites.every(p=>Math.hypot(s.x-p.x,s.y-p.y)>48))
   spots.add(s.x+','+s.y)
 }
 assert(spots.size>90&&spots.size<320)
 const m=newPractice('A')
 m.shopSeed=1;m.day=5
 orderFor(m,m.players[0])('dusk')
 assert.equal(m.shop,null)
 advance(m,3);assert.equal(m.shop,null)
})
test('server owns rare drops including final blows by towers, only elite enemies qualify',()=>{
 for(let n=0;n<=8;n++){
   if([3,7,8].includes(n))continue
   assert.deepEqual(rollDrops(n,()=>0),[])
 }
 assert.deepEqual(rollDrops(7,()=>.18),[])
 assert.deepEqual(rollDrops(7,()=>.1),[1])
 assert.deepEqual(rollDrops(8,()=>.999),[4,4])
 for(let i=0;i<4;i++)assert.deepEqual(rollDrops(3,()=>i/4),[i+1])
 for(const type of [1,3,8]){
   const {m,e}=nightLab(type,0,120)
   delete m.essence
   e.hp=1
   m.pieces=[{kind:'tower',id:1001,lv:1,x:0,y:80,hp:100,max:100}]
   advance(m,.1)
   const n=type===8?2:type===3?1:0
   assert.equal(m.kills,1)
   assert.equal(m.essence?.reduce((a,b)=>a+b,0)||0,n)
   assert.equal(m.effects.filter(f=>f.type.startsWith('drop')).length,n)
 }
})
test('weapons and all seven facilities require one real material and normal price exactly once at Lv.5',()=>{
 for(const kind of ['weapon','core','tower','wall'])for(let variant=0;variant<(kind==='core'?1:3);variant++){
   const m=newPractice('A'),p=m.players[0],send=orderFor(m,p)
   m.stock=[900,900,900];m.essence=[1,0,0,1]
   const piece=['wall','tower'].includes(kind)
   if(piece){send('place',{kind,variant,side:0,x:0,y:80});Object.assign(p,{x:0,y:80})}
   const b=piece?m.pieces[0]:m.build[0],site=piece?b.id:0,gear=kind==='weapon'
   const apply=(level,mod)=>gear?send('forge',{level,weapon:variant,mod}):send('improve',{site,level,mod})
   const level=()=>gear?m.gear[variant]:b.lv
   for(let j=1;j<4;j++){apply(j,4);assert.equal(level(),j+1)}
   const saved=[...m.stock]
   const cost=gear?forgeCost(variant,4):options(m,p,site).find(o=>o.cmd==='improve').cost
   for(const bad of [undefined,0,2,'1',1.2,{},-1,5])apply(4,bad)
   apply(3,1);apply(undefined,1)
   assert.deepEqual(m.stock,saved)
   m.stock=[0,0,0];apply(4,1)
   assert.equal(level(),4);assert.deepEqual(m.essence,[1,0,0,1])
   m.stock=[...saved];apply(4,1);apply(4,4);apply(5,4)
   assert.equal(level(),5)
   assert.deepEqual(m.stock,saved.map((n,i)=>n-cost[i]))
   assert.deepEqual(m.essence,[0,0,0,1])
   const copy=unpackReply(JSON.parse(JSON.stringify(packReply({you:0,state:m})))).state
   assert.equal(gear?copy.gearMods[variant]:piece?copy.pieces[0].mod:copy.build[0].mod,1)
   assert.deepEqual(copy.essence,m.essence)
   if(piece){send('remove',{site});assert.deepEqual(m.essence,[0,0,0,1]);assert.deepEqual(m.stock,[900,900,900])}
 }
})
test('last essence is single spend across students and teacher sees the result',async()=>{
 const {db,code,admin,call}=await setupClass([2,1]);await admin('start')
 await db.prepare("UPDATE rooms SET data=json_set(data,'$.gear',json('[4,4,4]'),'$.stock',json('[90,90,90]'),'$.essence',json('[0,0,1,0]')) WHERE code=?").bind(code+':01').run()
 await Promise.all([1,2].map(i=>call(i,'sync',1,{actions:[{cmd:'forge',seq:1,level:4,mod:3,weapon:i}]})))
 const view=unpackReply(packReply(await call(0,'watch',1))).state
 assert.equal(view.gear.filter(n=>n===5).length,1)
 assert.equal(view.gearMods.filter(n=>n===3).length,1)
 assert.deepEqual(view.essence,[0,0,0,0])
 assert.deepEqual((await call(2,'join',1,{resume:true})).state.gearMods,view.gearMods)
 assert.deepEqual((await call(0,'watch',2)).state.gear,[1,1,1])
})
test('enchanted strikes require contact, credit one chain, respect elite resistance and restore once',()=>{
 for(const mod of [1,2,3,4]){
   const {m,p,fire}=combat(1,[[55,0],[55,35],[65,45]])
   m.gear[1]=5;m.gearMods[1]=mod
   m.enemies[0].type=3
   m.enemies[1].hp=10
   const [main,side,last]=m.enemies
   fire(-1,0);advance(m,.5)
   assert.equal(main.hp,150)
   fire(1,0);advance(m,.35)
   const dmg=weaponStats(1,5).damage
   assert.equal(main.hp,150-Math.round(dmg*(mod===1?1.3:1)))
   assert.equal(slowFactor(main),mod===2?.7:1)
   assert.equal(last.hp,150);assert.equal(side.hp,mod===3?0:10)
   assert.equal(p.kills,mod===3?1:0)
   assert.equal(m.records[0].damage,150-main.hp+(mod===3?10:0))
 }
 const {m,p,fire}=combat(0,[[20,0],[24,4],[26,9]])
 m.gear[0]=5;m.gearMods[0]=4;p.hp=30
 fire(1,0);advance(m,.1)
 assert(Math.abs(p.hp-36.4)<1e-6)
})
test('all four tower, wall and keep effects change combat, without infinite retaliation',()=>{
 for(let mod=1;mod<=4;mod++){
   const {m,e}=nightLab(7,0,140)
   const t={kind:'tower',id:1000,x:0,y:70,hp:90,max:200,lv:5,mod}
   m.pieces=[t];m.enemies.push(dummy(2,20,155,100))
   advance(m,.05)
   assert.equal(e.hp,500-Math.round(36.6*(mod===1?1.3:1)))
   assert.equal(slowFactor(e),mod===2?.4:1)
   assert.equal(t.hp,mod===4?104:90)
   assert.equal(m.enemies[1].hp,mod===3?84:100)
   for(const wall of [true,false]){
     const lab=nightLab(1,0,wall?94:16),g=lab.m
     if(wall)g.pieces=[{kind:'wall',id:1000,x:0,y:80,lv:5,hp:600}]
     const target=wall?g.pieces[0]:g.build[0]
     target.mod=mod
     g.enemies.push(dummy(2,30,wall?134:66,100))
     advance(g,.05)
     assert.equal(lab.e.hp,500-(mod===1?32:mod===3?20:0))
     assert.equal(g.enemies[1].hp,mod===3?80:100)
     assert.equal(target.hp,mod===4?598:586)
     assert.equal(slowFactor(lab.e),mod===2?.4:1)
   }
 }
})
test('custom avatar survives compact watch, move, disconnect and next match, locked during combat',async()=>{
 assert.equal(lookCount,120)
 for(const bad of [-1,120,2.1,null,'5'])assert(!validLook(bad))
 const {admin,call}=await setupClass([2,1])
 const style=seq=>({cmd:'dress',seq,look:seq===1?119:17})
 await call(1,'sync',1,{actions:[style(1)]})
 const watch=async team=>unpackReply(packReply(await call(0,'watch',team))).state
 assert.equal((await watch(1)).players[0].look,119)
 const id=(await call(0,'board')).classroom[0].members[0].id
 await admin('move',1,{student:id,to:2})
 await admin('start')
 await call(1,'sync',2,{actions:[style(2)]})
 const resumed=await call(1,'join',2,{resume:true})
 assert.equal(resumed.state.players.find(p=>p.id===resumed.you).look,119)
 await call(2,'leave',1);await admin('next')
 assert((await watch(2)).players.some(p=>p.look===119))
 assert.equal(newPractice('멋쟁이',62).players[0].look,62)
})

import {watchView} from './api.js'
test('tower projectiles preserve tower type and material in student and spectator effects after destruction',()=>{
 for(let variant=0;variant<3;variant++)for(let mod=0;mod<=4;mod++){
   const {m}=nightLab(7,0,90)
   const tower={kind:'tower',variant,id:1000,side:0,lv:mod?5:4,hp:1,max:200,x:0,y:80,mod}
   m.pieces.push(tower)
   advance(m,.05)
   assert.equal(m.pieces.length,0)
   for(const snapshot of [{state:m,you:0},watchView({data:JSON.stringify(m),version:1},1,0)]){
     const {effects}=unpackReply(JSON.parse(JSON.stringify(packReply(snapshot)))).state
     const shot=effects.find(f=>f.type===['tower','ice','fire'][variant])
     assert.equal(shot.mod,mod||undefined)
     assert(!shot.keep)
     assert(!effects.find(f=>f.type==='hit').mod)
     assert.equal(effects.filter(f=>f.mod).length,mod?1:0)
   }
 }
})
test('lethal impacts keep their defensive effect for every material without adding an extra hit',()=>{
 for(let mod=1;mod<=4;mod++)for(const keep of [true,false]){
   const {m}=nightLab(4,0,keep?15:94)
   const wall={kind:'wall',variant:1,id:1000,side:0,x:0,y:80}
   if(!keep)m.pieces.push(wall)
   Object.assign(keep?m.build[0]:wall,{mod,lv:5,hp:1,max:840})
   advance(m,.05)
   assert(keep?m.phase==='lost':!m.pieces.length)
   const {effects}=unpackReply(JSON.parse(JSON.stringify(packReply({state:m,you:0})))).state
   const hits=effects.filter(f=>f.type==='smash')
   assert.equal(hits.length,1)
   assert.equal(hits[0].keep,keep)
   assert.equal(hits[0].mod,mod)
 }
})
