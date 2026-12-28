import {spawn} from './public/sim.js'
const staleRoster={error:'학생이나 조 상태가 바뀌었어요. 새 명단에서 다시 선택하세요.'}
export const studentId=p=>p.sid||'seat-'+p.id
const teamRows=(db,code)=>db.prepare('SELECT code,data FROM rooms WHERE code BETWEEN ? AND ? ORDER BY code').bind(code+':01',code+':12').all()

export async function studentRoom(db,code,token){
 return db.prepare(`SELECT code,version,touched,data FROM rooms
   WHERE code BETWEEN ? AND ? AND EXISTS
   (SELECT 1 FROM json_each(rooms.data,'$.players') WHERE json_extract(value,'$.token')=?)`)
   .bind(code+':01',code+':12',token).first()
}

function mix(students,rooms){
 for(let i=students.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1))
   ;[students[i],students[j]]=[students[j],students[i]]
 }
 students.forEach((s,i)=>s.to=rooms[i%rooms.length].team)
 // Even a two-person shuffle should produce a visible change.
 if(students.every(s=>s.from===s.to)){
   const first=students[0],second=students[1]
   ;[first.to,second.to]=[second.to,first.to]
 }
}
export async function rearrange(db,code,data,now){
 const {results}=await teamRows(db,code)
 const plan=assignments(results,data,now)
 if(plan.error)return plan
 const {rooms,students,plans}=plan
 // Read all source players in one snapshot, including their latest health and
 // inventory. No heartbeat can interrupt the transfer or overwrite another team.
 // If someone joined, left or finished, the whole UPDATE is skipped.
 const targets=rooms.map(r=>({code:r.code,lobby:Number(r.phase==='lobby')}))
 const result=await db.prepare(`WITH
   targets AS MATERIALIZED (SELECT json_extract(value,'$.code') AS k,json_extract(value,'$.lobby') AS lobby FROM json_each(?)),
   games AS MATERIALIZED (SELECT code,data FROM rooms JOIN targets ON code=k
     WHERE json_extract(data,'$.phase') IN ('day','night','lobby')
       AND (json_extract(data,'$.phase')='lobby')=lobby),
   current_players AS MATERIALIZED (
     SELECT games.code AS src,p.value AS person,json_extract(p.value,'$.token') AS token
     FROM games,json_each(games.data,'$.players') p WHERE json_extract(p.value,'$.seen')>?),
   schedule AS MATERIALIZED (
     SELECT json_extract(value,'$.token') AS token,json_extract(value,'$.src') AS src,
       json_extract(value,'$.dst') AS dst,json_extract(value,'$.id') AS seat,
       json_extract(value,'$.x') AS x,json_extract(value,'$.y') AS y FROM json_each(?)),
   assigned AS MATERIALIZED (
     SELECT dst,CASE WHEN src=dst THEN person ELSE
       json_set(json_remove(person,'$.strike','$.queuedStrike'),'$.id',seat,'$.x',x,'$.y',y,'$.input',json('{}'),
       '$.life',coalesce(json_extract(person,'$.life'),0)+1,'$.credit',0) END AS person
     FROM current_players JOIN schedule USING(token,src))
   UPDATE rooms SET version=version+1,
     data=json_remove(json_set(data,'$.players',json((SELECT json_group_array(json(person)) FROM assigned WHERE dst=rooms.code)),
       '$.pings',json((SELECT json_group_array(json(ping.value)) FROM json_each(rooms.data,'$.pings') ping
         WHERE EXISTS (SELECT 1 FROM schedule WHERE src=rooms.code AND dst=src AND seat=json_extract(ping.value,'$.id'))))),'$.inbox')
   WHERE code IN (SELECT code FROM games)
     AND (SELECT count(*) FROM games)=?
     AND (SELECT count(*) FROM current_players)=?
     AND (SELECT count(*) FROM assigned)=?`)
   .bind(JSON.stringify(targets),now-25000,JSON.stringify(plans),rooms.length,students.length,students.length).run()
 return result.meta.changes===rooms.length?null:staleRoster
}

export function assignments(results,data,now){
 const shuffle=data.cmd==='shuffle',active=data.scope==='active'
 if(!shuffle&&(!Number.isInteger(data.to)||data.to===data.team))return {error:'다른 조를 선택하세요.'}
 const rooms=results.map(r=>({...JSON.parse(r.data),code:r.code})).filter(m=>
   !['won','lost'].includes(m.phase)&&(shuffle?(active?m.phase!=='lobby':m.phase==='lobby'):m.team===data.team||m.team===data.to))
 if(rooms.length<2)return {error:'이동할 수 있는 조가 두 개 이상 필요해요.'}
 const students=rooms.flatMap(m=>m.players.filter(p=>now-p.seen<25000).map(p=>({
   from:m.team,to:m.team,old:p.id,uid:studentId(p),token:p.token
 })))
 if(shuffle){
   if(students.length<2)return {error:'학생이 두 명 이상 있어야 섞을 수 있어요.'}
   mix(students,rooms)
 }else{
   const who=students.find(s=>s.from===data.team&&s.uid===data.student)
   if(!who)return staleRoster
   if(data.swap){
     const other=students.find(s=>s.from===data.to&&s.uid===data.swap)
     if(!other||other===who)return staleRoster
     other.to=data.team
   }
   who.to=data.to
 }
 const plans=[]
 for(const room of rooms){
   const list=students.filter(s=>s.to===room.team)
   if(list.length>4)return {error:'정원이 찬 조예요. 맞바꿀 학생을 선택하세요.'}
   const used=new Set(list.filter(s=>s.from===s.to).map(s=>s.old))
   for(const s of list){
     const id=s.to===s.from?s.old:[0,1,2,3].find(n=>!used.has(n))
     used.add(id)
     plans.push({token:s.token,src:rooms.find(g=>g.team===s.from).code,dst:room.code,id,...spawn(id)})
   }
 }
 return {rooms,students,plans}
}
