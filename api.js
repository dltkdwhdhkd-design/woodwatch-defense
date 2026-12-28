import {packReply} from './public/wire.js'
// Class codes reserve one directory row plus one independently versioned game per team.
import {empty,hero,control,command,advance,DAY_ONE} from './public/sim.js'
import {arenaRequest} from './arena.js'
import {newBank} from './public/economy.js'
import {studentId,studentRoom,rearrange} from './roster.js'
import {polar,dist,sites,templates} from './public/world.js'
const alphabet='ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const generate=(seoul=false)=>Array.from(crypto.getRandomValues(new Uint8Array(6)),(x,i)=>{
 const chars=i?alphabet:seoul?'S':alphabet.replace('S','')
 return chars[x%chars.length]
}).join('')
export const expiry=1000*60*30, classTTL=1000*60*60*3
const groupKey=(code,i)=>code+':'+String(i).padStart(2,'0')
export const absent={error:'방이 없거나 만료됐어요. 코드를 확인하세요.',gone:true}
export const denied={error:'이 수업방을 만든 교사만 관리할 수 있어요.'}
export const finished=m=>m.phase==='won'||m.phase==='lost'
export const activePlayers=(m,now)=>m.players.filter(p=>now-p.seen<25000)
// Seat numbers can be reused immediately after leaving or changing teams.
export function keepPlayers(m,keep){
 m.players=m.players.filter(keep)
 if(m.pings?.length)m.pings=m.pings.filter(sig=>m.players.some(q=>q.id===sig.id))
}
export function expose(m,code,token,version,now){
 const self=m.players.find(p=>p.token===token)
 if(!self)return {error:'연결이 만료됐어요. 다시 참가하세요.',gone:true}
 const {inbox,...state}=m
 const players=m.players.map(({token,sid,seen,input,motionAt,credit,packet,queuedStrike,...p})=>({...p,online:now-seen<6000,moving:!!(input.x||input.y||input.goal)}))
 return {code,version,you:self.id,received:self.packet||0,stamp:now,state:{...state,players}}
}
const loadRow=(db,key)=>db.prepare('SELECT version,touched,data FROM rooms WHERE code=?').bind(key).first()
async function writeRow(db,key,version,m,now){
 const r=await db.prepare('UPDATE rooms SET version=version+1,touched=?,data=? WHERE code=? AND version=?').bind(now,JSON.stringify(m),key,version).run()
 return r.meta.changes
}
// Commit a tick or leave this player's latest input for the next tick, in one
// database trip. A competing teammate never has to retry the whole simulation.
// Only active games use this queue. The four private slots never reach clients.
async function saveTick(db,key,code,row,m,p,data,now){
 const slot='$.inbox.p'+p.id
 const packet={token:p.token,at:now,n:data.packet,input:data.input||{},actions:Array.isArray(data.actions)?data.actions.slice(0,6):[]}
 const updated=await db.prepare(`UPDATE rooms SET
   data=CASE WHEN version=? THEN
     json_set(?, '$.inbox', json(coalesce(json_extract(data,'$.inbox'),'{}')))
   WHEN coalesce(json_extract(data,?),0) < ? AND json_extract(data,'$.phase') IN ('day','night')
     AND coalesce(json_extract(data,'$.round'),0)=?
   THEN json_set(data,?,json(?)) ELSE data END,
   touched=CASE WHEN version=? THEN ? ELSE touched END,
   version=CASE WHEN version=? THEN version+1 ELSE version END
   WHERE code=? RETURNING data,touched,version`)
   .bind(row.version,JSON.stringify(m),slot+'.n',data.packet,m.round||0,slot,JSON.stringify(packet),
     row.version,now,row.version,key).first()
 if(!updated)return absent
 return expose(JSON.parse(updated.data),code,p.token,updated.version,updated.touched)
}
function collectInputs(m,now){
 let changed=false
 for(const q of m.players){
   const saved=m.inbox?.['p'+q.id]
   if(!saved||saved.token!==q.token||saved.n<=(q.packet||0)||now-saved.at>2500)continue
   const at=Math.max(q.seen,saved.at)
   control(q,saved.input,at);q.seen=at;q.packet=saved.n
   if(Array.isArray(saved.actions))for(const action of saved.actions)command(m,q,action)
   changed=true
 }
 delete m.inbox
 return changed
}
async function createRoom(db,data,code,token,now,name){
 const school=data.op==='teach',count=school?data.count:0
 if(school&&(!Number.isInteger(count)||count<1||count>12))return {error:'1~12개 조 중에서 선택하세요'}
 let base=school?{directory:true,teacher:token,count}:empty()
 if(!school)base.players.push(hero(0,name,token,now))
 await db.prepare('DELETE FROM rooms WHERE touched < ?').bind(now-classTTL).run()
 const args=[code,now,JSON.stringify(base)]
 for(let i=1;i<=count;i++)args.push(groupKey(code,i),now,JSON.stringify({...empty(),team:i,host:null,round:0}))
 const tuples=Array(count+1).fill('(?,1,?,?)').join(',')
 // An existing code aborts the complete insert including its team rows.
 try{await db.prepare('INSERT INTO rooms VALUES '+tuples).bind(...args).run()}
 catch(e){if(/unique|constraint/i.test(e.message))return {error:'한 번 더 방을 만들어 주세요'};throw e}
 return school?{code,classroom:await overview(db,code,now,true)}:expose(base,code,token,1,now)
}
async function overview(db,code,now,admin){
 const {results}=await db.prepare('SELECT code,version,data,touched FROM rooms WHERE code BETWEEN ? AND ? ORDER BY code').bind(groupKey(code,1),groupKey(code,12)).all()
 const out=[]
 for(const row of results){
   const m=JSON.parse(row.data),live=activePlayers(m,now)
   if(admin&&!live.length&&now-row.touched>25000&&['night','day'].includes(m.phase)){
     const ended={...m,players:[],pings:[],phase:'lost',forfeit:true}
     if(await writeRow(db,row.code,row.version,ended,now))Object.assign(m,ended)
   }
   out.push(teamCard(m,now,admin))
 }
 return out
}
export function teamCard(m,now,admin){
   const live=activePlayers(m,now)
   const item={id:m.team,count:live.length,phase:m.phase}
   if(admin)Object.assign(item,{names:live.map(p=>p.name),forfeit:m.forfeit,time:m.survived||0,gold:m.bank?.gold??30,members:live.map(p=>({id:studentId(p),name:p.name,seat:p.id})),day:m.day,kills:m.kills,hp:m.build[0].hp,max:m.build[0].max,level:m.build[0].lv})
   return item
}
async function classRequest(db,data,code,token,now,meta,touched){
 if(now-touched>=classTTL)return absent
 const admin=['manage','board'].includes(data.op)
 if(admin&&meta.teacher!==token)return denied
 if(!admin&&data.op!=='join'&&data.op!=='groups')return absent
 if(admin&&now-touched>=60000)await db.prepare('UPDATE rooms SET touched=? WHERE code=?').bind(now,code).run()
 if(data.op==='manage'){
   const team=data.team
   if(!Number.isInteger(team)||team<0||team>meta.count)return {error:'조 번호를 확인하세요'}
   if(data.cmd==='close'){
     await db.prepare('DELETE FROM rooms WHERE code=? OR code BETWEEN ? AND ?').bind(code,groupKey(code,1),groupKey(code,12)).run()
     return {closed:true}
   }
   if(data.cmd==='shuffle'||data.cmd==='move'){
     const failure=await rearrange(db,code,data,now)
     if(failure)return {...failure,classroom:await overview(db,code,now,true)}
   }else if(data.cmd==='start'){
     // One SQL update gives every occupied lobby the same starting instant.
     const r=await db.prepare(`UPDATE rooms SET version=version+1,touched=?,
       data=json_set(data,'$.phase','day','$.left',?)
       WHERE code BETWEEN ? AND ? AND json_extract(data,'$.phase')='lobby'
       AND EXISTS(SELECT 1 FROM json_each(rooms.data,'$.players') WHERE json_extract(value,'$.seen')>?)`)
       .bind(now,DAY_ONE,groupKey(code,team||1),groupKey(code,team||meta.count),now-25000).run()
     if(!r.meta.changes)return {error:'시작할 수 있는 조가 없어요'}
   }else if(data.cmd==='reset'&&team){
     const key=groupKey(code,team)
     let saved=false
     for(let i=0;i<6;i++){
       const row=await loadRow(db,key)
       if(!row)return absent
       const old=JSON.parse(row.data)
       if(!finished(old))return {error:'게임이 끝난 조만 다시 준비할 수 있어요'}
       const next={...empty(),host:null,team,round:old.round+1,players:activePlayers(old,now).map(p=>({...hero(p.id,p.name,p.token,p.seen),ack:p.ack,sid:p.sid}))}
       if(await writeRow(db,key,row.version,next,now)){saved=true;break}
     }
     if(!saved)return {error:'잠시 후 다시 시도하세요'}
   }else return {error:'명령을 확인하세요'}
 }
 return {code,classroom:await overview(db,code,now,admin)}
}
// Preserve existing casual matches when a player refreshes after the update.
function extendMap(m){
 if(m.build.length<sites.length){
   const defaults=templates()
   m.build.push(...defaults.slice(m.build.length))
 }
}
function migrate(m){
 if(m.pieces)return
 m.pieces=[];m.nextId=1000
 for(let i=1;i<=16;i++){
   const b=m.build[i]
   if(!b.hp)continue
   const side=i<=12?Math.floor((i-1)/3):i-13
   const pos=i<=12?polar(side,((i-1)%3-1)*60,90):polar(side,53,56)
   m.pieces.push({...pos,...b,side:side%2,kind:i<=12?'wall':'tower',id:m.nextId++})
 }
 m.build.splice(1,16)
}
// Spectating reads one committed snapshot. It never joins the roster, advances
// the simulation, touches a player's heartbeat or accepts any player commands.
async function watchTeam(db,code,team,token,now){
 if(!team)return absent
 const row=await db.prepare(`SELECT d.touched AS lastClass,d.data AS meta,g.version,g.data
   FROM rooms d LEFT JOIN rooms g ON g.code=? WHERE d.code=?`)
   .bind(groupKey(code,team),code).first()
 if(!row||now-row.lastClass>=classTTL)return absent
 const meta=JSON.parse(row.meta)
 if(!meta.directory||meta.teacher!==token)return denied
 if(!row.data||team>meta.count)return absent
 return watchView(row,team,now)
}
export function watchView(row,team,now){
 const game=JSON.parse(row.data)
 extendMap(game)
 const {phase,day,clock,survived,left,count,total,round,kills,build,pieces,enemies,effects,stock,forfeit}=game
 const players=game.players.map(p=>{
   const {id,name,x,y,hp,weapon,skills,earned,face,aimX,aimY,strike,hit,revive,kills,builds,gathered}=p
   const online=now-p.seen<6000
   return {id,name,x,y,hp,weapon,skills,earned,face,aimX,aimY,strike,hit,revive,kills,builds,gathered,online,
     moving:online&&!!(p.input.x||p.input.y||p.input.goal)}
 })
 return {version:row.version,state:{team,phase,day,clock,survived,left,count,total,round,kills,build,
   pieces,enemies,effects,stock,players,forfeit,gear:game.gear,pings:game.pings,gold:game.bank?.gold??30,incoming:game.bank?.queue.map(q=>q.type),extra:game.bank?.queue.length||0}}
}
export async function request(db,data,now=Date.now(),hops=0){
 if(!data||!['create','join','sync','leave','teach','board','groups','manage','arena','watch'].includes(data.op))return {error:'잘못된 요청'}
 const {token,op}=data
 if(typeof token!=='string'||!/^[a-f0-9]{32}$/.test(token))return {error:'연결 키 오류'}
 let name=String(data.name||'대원').replace(/[<>\x00-\x1f]/g,'').trim().slice(0,8)||'대원'
 if(op==='create'||op==='teach')return createRoom(db,data,generate(),token,now,name)
 const code=String(data.code||'').toUpperCase()
 if(!/^[A-Z2-9]{6}$/.test(code))return {error:'방 코드 여섯 자리를 확인하세요'}
 const team=data.team??0
 if(!Number.isInteger(team)||team<0||team>12)return absent
 if(op==='watch')return watchTeam(db,code,team,token,now)
 if(op==='arena'&&team)return arenaRequest(db,code,data,now)
 const key=team&&!['board','groups','manage'].includes(op)?groupKey(code,team):code
 for(let attempt=0;attempt<7;attempt++){
   const row=await loadRow(db,key)
   if(!row)return absent
   const m=JSON.parse(row.data)
   if(!m.directory)extendMap(m)
   if(m.directory)return classRequest(db,data,code,token,now,m,row.touched)
   if(!['join','leave','sync'].includes(op)||now-row.touched>(m.team?classTTL:expiry))return absent
   migrate(m);m.bank??=newBank()
   now=Math.max(now,row.touched)
   // Even if a competing write queued a packet too old to replay, it
   // still proves this player was connected at its server receipt time.
   for(const p of m.players){
     const queued=m.inbox?.['p'+p.id]
     if(queued?.token===p.token&&queued.n>(p.packet||0))p.seen=Math.max(p.seen,queued.at)
     if(now-p.seen>1800)p.input={}
   }
   keepPlayers(m,p=>now-p.seen<25000||p.token===token)
   if(!m.team&&!m.players.some(p=>p.id===m.host&&now-p.seen<6000))m.host=m.players.find(p=>now-p.seen<6000)?.id??m.players[0]?.id??0
   const elapsed=Math.min(m.team?6:2,(now-row.touched)/1000)
   const phaseBefore=m.phase
   const wasFinished=finished(m)
   advance(m,elapsed)
   let p=m.players.find(p=>p.token===token)
   if(!p&&m.team){
     const found=await studentRoom(db,code,token)
     if(found){
       const dest=JSON.parse(found.data)
       if(op==='sync')return expose(dest,code,token,found.version,found.touched)
       if(hops>=3)return {busy:true}
       return request(db,{...data,team:dest.team},now,hops+1)
     }
   }
   if(!p&&op==='join'){
     if(m.team&&finished(m))return {error:'게임이 끝난 조입니다'}
     if(m.players.length>=4)return {error:'이미 네 명이 참여한 조입니다'}
     let id=[0,1,2,3].find(i=>!m.players.some(q=>q.id===i))
     p=hero(id,name,token,now)
     if(m.team)p.sid=crypto.randomUUID()
     m.players.push(p)
     if(!m.team&&m.players.length===1)m.host=p.id
   }
   if(!p)return {error:'연결이 만료됐어요. 다시 참가하세요.',gone:true}
   if(op==='leave'){
     keepPlayers(m,q=>q!==p)
     if(p.id===m.host)m.host=m.players[0]?.id??0
   }else{
     if(op==='sync'&&data.packet!=null&&data.packet<=(p.packet||0))return expose(m,code,token,row.version,now)
     const commands=op==='sync'&&Array.isArray(data.actions)?data.actions.slice(0,6):[]
     const stream=op==='sync'&&Number.isSafeInteger(data.packet)&&m.players.length>1&&['day','night'].includes(m.phase)
     const waiting=m.inbox?.['p'+p.id]
     if(stream&&waiting?.token===token&&data.packet<=waiting.n)return expose(m,code,token,row.version,now)
     const collected=stream&&collectInputs(m,now)
     const change=collected||commands.some(a=>a?.seq>p.ack)
     const input=data.input||{}
     // Read-only polls for idle students avoid contending with active builders.
     const turning=Number.isFinite(input.aimX)&&Number.isFinite(input.aimY)&&
       Math.hypot(input.aimX-(p.aimX??1),input.aimY-(p.aimY??0))>.045
     if(op==='sync'&&phaseBefore===m.phase&&!change&&!turning&&!p.input.x&&!p.input.y&&!p.input.goal&&
       !input.x&&!input.y&&!input.goal&&(!input.track||dist(input.track,p)<.1)&&
       now-p.seen<1200&&(wasFinished||elapsed<(m.phase==='night' ? .16 : .48)&&!finished(m))){
        return expose(m,code,token,row.version,now)
     }
     if(op==='join')p.packet=0
     else if(Number.isSafeInteger(data.packet))p.packet=data.packet
     control(p,input,now);p.seen=now
     for(let a of commands)command(m,m.players.find(x=>x.token===token),a)
     if(stream){
       const next=await saveTick(db,key,code,row,m,p,data,now)
       if(next.gone&&m.team)continue
       return next
     }
   }
   if(op==='join'||op==='leave')delete m.inbox
   const saved=(m.players.length||m.team)?await writeRow(db,key,row.version,m,now):
       (await db.prepare('DELETE FROM rooms WHERE code=? AND version=?').bind(key,row.version).run()).meta.changes
   if(saved)return op==='leave'?{left:true}:expose(m,code,token,row.version+1,now)
 }
 return {busy:true}
}
export async function handle(req,db){
 const headers={'cache-control':'no-store','vary':'Origin'}
 const pages=req.headers.get('origin')==='https://dltkdwhdhkd-design.github.io'
 if(pages){
   headers['access-control-allow-origin']=req.headers.get('origin')
   if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,
     'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'Content-Type',
     'access-control-max-age':'86400'}})
 }
 const type=req.headers.get('content-type')?.split(';')[0]
 if(req.method!=='POST'||!(type==='application/json'||pages&&type==='text/plain'))return new Response('POST only',{status:405,headers})
 const body=await req.text()
 if(body.length>4096)return new Response('Too large',{status:413,headers})
 let data
 try{data=JSON.parse(body)}catch{return new Response('Invalid JSON',{status:400,headers})}
 const reply=await request(db,data)
 return Response.json(data?.wire===2?packReply(reply):reply,{headers})
}
