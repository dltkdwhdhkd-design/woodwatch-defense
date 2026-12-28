import {spawn} from './public/sim.js'
import {reconnectWindow} from './public/world.js'
export const holdsSeat=(m,p,now)=>now-p.seen<(m.team?reconnectWindow:25000)
export const expiredSeat={gone:true,expired:true,error:'복귀할 자리가 만료됐어요. 방 코드로 다시 참가하세요.'}
const staleRoster={error:'학생이나 조 상태가 바뀌었어요. 새 명단에서 다시 선택하세요.'}
export const studentId=p=>p.sid||'seat-'+p.id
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
export function assignments(results,data,now){
 const shuffle=data.cmd==='shuffle',active=data.scope==='active'
 if(!shuffle&&(!Number.isInteger(data.to)||data.to===data.team))return {error:'다른 조를 선택하세요.'}
 const rooms=results.map(r=>({...JSON.parse(r.data),code:r.code})).filter(m=>
   !['won','lost'].includes(m.phase)&&(shuffle?(active?m.phase!=='lobby':m.phase==='lobby'):m.team===data.team||m.team===data.to))
 if(rooms.length<2)return {error:'이동할 수 있는 조가 두 개 이상 필요해요.'}
 const students=rooms.flatMap(m=>m.players.filter(p=>holdsSeat(m,p,now)).map(p=>({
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
