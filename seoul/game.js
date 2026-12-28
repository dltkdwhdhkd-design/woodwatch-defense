import {holdsSeat,expiredSeat} from '../roster.js'
import {manage,settle,blocked,removedReply,rosterReply,keepPlayers,absent,denied,expiry,classTTL,activePlayers,finished,expose,watchView,teamCard,generate} from '../api.js'
import {empty,hero,control,command,advance} from '../public/sim.js'
import {templates,maxTeams,legacyTeams} from '../public/world.js'
import {deal,marketCard,paired,requestsFor} from '../public/economy.js'
import {packReply} from '../public/wire.js'

// Do not rewrite an array of empty harvest timers for every movement.
function encode(game){
 if(game.directory)return JSON.stringify(game)
 const {build,...state}=game,timers=[]
 for(let i=1;i<build.length;i++)if(build[i].ready>game.clock)timers.push(i,build[i].ready)
 return JSON.stringify({...state,base:build[0],timers})
}
function decode(row){
 const game=JSON.parse(row.data)
 if(!game.directory){
   game.build=templates();game.build[0]=game.base
   for(let i=0;i<game.timers.length;i+=2)game.build[game.timers[i]].ready=game.timers[i+1]
   delete game.base;delete game.timers
 }
 row.touched=Number(row.touched)
 row.game=game
 return row
}
async function create(sql,{op,token,count,look},name){
 const school=op==='teach',now=Date.now(),code=generate(true)
 if(school&&(!Number.isInteger(count)||count<1||count>maxTeams))return {error:'조 수는 1~'+maxTeams+'개입니다.'}
 const base=school?{directory:true,teacher:token,count}:empty()
 if(!school)base.players.push(hero(0,name,token,now,look))
 const teams=Array.from({length:school?count:0},(_,i)=>({...empty(),team:i+1,host:null,round:0}))
 const rows=[base,...teams].map((game,team)=>({code,team,touched:now,data:encode(game)}))
 await sql`delete from woodwatch.rooms where code in
   (select code from woodwatch.rooms where team=0 and touched<${now-classTTL})`
 await sql`insert into woodwatch.rooms ${sql(rows)}`
 return school?{code,classroom:teams.map(g=>teamCard(g,now,true))}:expose(base,code,token,1,now)
}
async function store(tx,code,rows){
 const changed=rows.filter(r=>r.dirty)
 if(!changed.length)return
 if(changed.length===1){
   const r=changed[0]
   await tx`update woodwatch.rooms set version=version+1, touched=${r.touched},data=${encode(r.game)}
     where code=${code} and team=${r.team}`
   return
 }
 const changes=changed.map(r=>[r.team,r.touched,encode(r.game)])
 await tx`update woodwatch.rooms r set version=version+1,touched=v.tick::bigint,data=v.body
   from (values ${tx(changes)}) v(id,tick,body) where r.code=${code} and r.team=v.id::smallint`
}
function trade(teams,{token,team,order},now){
 const own=teams.find(r=>r.team===team),m=own?.game
 if(!m||!activePlayers(m,now).some(p=>p.token===token))return {error:'조 배정을 확인해 주세요.'}
 const snapshot=()=>({teams:teams.map(r=>marketCard(r.game)),requests:requestsFor(teams.map(r=>r.game),team,now),gold:m.bank.gold,stock:m.stock,sent:m.bank.sent})
 if(!order)return snapshot()
 const other=teams.find(r=>r.team===order.to)
 const error=deal(m,other?.game,order,now)
 if(error)return {...snapshot(),error}
 own.dirty=true
 if(paired(order.kind))other.dirty=true
 return {...snapshot(),message:m.bank.notice}
}
async function transact(tx,data,name,full=false){
 const {code,token,op,team=0}=data
 const fast=(!full&&op==='sync')||(op==='leave'&&!team)
 const read=op==='watch'||op==='groups'||(op==='board'&&!full)||(op==='arena'&&!data.order)
 // Only lock teams that can spend or receive goods. The rest are a read-only
 // market snapshot. Always lock in team order, including opposing purchases.
 const order=op==='arena'&&data.order
 const target=order?.to
 const other=order&&paired(order.kind)&&Number.isInteger(target)&&target>=1&&target<=legacyTeams?target:team
 const rows=(order?await tx`with involved as materialized (
     select team,version,touched,data from woodwatch.rooms
     where code=${code} and team in (${team},${other}) order by team for update
   )
   select * from involved
   union all select team,version,touched,data from woodwatch.rooms
     where code=${code} and team not in (${team},${other}) order by team`
   :await tx`select team,version,touched,data from woodwatch.rooms where code=${code}
     ${fast?tx`and team=${team}`:op==='watch'?tx`and team in (0,${team})`:tx``}
     order by team ${read?tx``:tx`for update`}`).map(decode)
 const root=rows[0],now=Math.max(Date.now(),root?.touched||0)
 if(!root||now-root.touched>classTTL)return absent
 const directory=root.team===0&&root.game.directory
 const teams=directory?rows.slice(1):[]
 if(directory&&op==='join'&&blocked(root.game,token))return removedReply
 if(op==='watch'||op==='board'||op==='manage'){
   if(!directory||root.game.teacher!==token)return denied
   if(team>root.game.count)return absent
   if(op==='watch'){
     if(!team||!teams.length)return absent
     return watchView({...teams[0],data:JSON.stringify(teams[0].game)},team,now)
   }
   if(op==='manage'){
     if(data.cmd==='close'){
       await tx`delete from woodwatch.rooms where code=${code}`
       return {closed:true}
     }
     const failure=manage(root.game,teams,data,now)
     if(failure)return {...failure,classroom:teams.map(r=>teamCard(r.game,now,true))}
     settle(teams,now)
     root.dirty=true;root.touched=now
     await store(tx,code,rows)
   }else{
     settle(teams,now)
     if(teams.some(r=>r.dirty)){
       if(!full)return {recheck:true}
       await store(tx,code,teams)
     }
     if(now-root.touched>60000)await tx`update woodwatch.rooms set touched=${now} where code=${code} and team=0`
   }
   return rosterReply(root.game,teams,code,now)
 }
 if(op==='arena'){
   const result=trade(teams,data,now)
   if(data.order)await store(tx,code,teams)
   return result
 }
 if(op==='groups'||op==='join'&&directory&&!team)
   return directory?{code,classroom:teams.map(r=>teamCard(r.game,now,false))}:absent
 let r=rows.find(r=>r.team===team)
 if((op==='join'||op==='leave')&&directory)
   r=teams.find(r=>r.game.players.some(p=>p.token===token))||r
 if(!r||r.game.directory||now-r.touched>(team?classTTL:expiry))return absent
 const m=r.game
 let p=m.players.find(p=>p.token===token)
 if(m.team&&((op==='join'&&data.resume&&!p)||(p&&!holdsSeat(m,p,now)&&(op==='sync'||data.resume))))return expiredSeat
 if(m.team&&p&&!holdsSeat(m,p,now)&&op==='join')p=undefined
 if(!p&&op!=='join'){
   if(team&&op==='sync'){
     const all=await tx`select team,version,touched,data from woodwatch.rooms where code=${code}`
     const others=all.map(decode)
     if(blocked(others.find(x=>!x.team)?.game,token))return removedReply
     const dest=others.find(x=>x.team&&x.game.players.some(q=>q.token===token))
     if(dest&&!activePlayers(dest.game,now).some(q=>q.token===token))return expiredSeat
     if(dest)return expose(dest.game,code,token,dest.version,dest.touched)
   }
   return {error:'연결이 만료됐어요. 다시 참가하세요.',gone:true}
 }
 if(op==='sync'&&data.packet<=(p.packet||0))return expose(m,code,token,r.version,now)
 for(const q of m.players)if(now-q.seen>1800)q.input={}
 keepPlayers(m,q=>q===p||holdsSeat(m,q,now))
 if(!m.team&&!m.players.some(q=>q.id===m.host&&now-q.seen<6000))
   m.host=m.players.find(q=>now-q.seen<6000)?.id??m.players[0]?.id??0
 const elapsed=Math.max(0,now-r.touched)/1000
 const phaseBefore=m.phase
 if(m.phase!=='lobby')advance(m,Math.min(team?6:2,elapsed))
 if(m.team&&phaseBefore!=='lost'&&m.phase==='lost'&&!full&&op==='sync')return {recheck:true}
 if(!p){
   if(m.team&&finished(m))return {error:'게임이 끝난 조입니다'}
   if(m.players.length>=4)return {error:'이미 네 명이 참여한 조입니다'}
   p=hero([0,1,2,3].find(i=>!m.players.some(q=>q.id===i)),name,token,now,data.look)
   if(m.team)p.sid=crypto.randomUUID()
   m.players.push(p)
 }
 if(op==='leave'){
   keepPlayers(m,q=>q!==p)
   if(!team&&!m.players.length){
     await tx`delete from woodwatch.rooms where code=${code} and team=0`
     return {left:true}
   }
   if(m.host===p.id)m.host=m.players[0]?.id??0
 }else{
   const actions=op==='sync'&&Array.isArray(data.actions)?data.actions.slice(0,6):[]
   const input=data.input||{}
   if(op==='sync'&&m.phase===phaseBefore&&!actions.length&&now-p.seen<1100&&!p.input.x&&!p.input.y&&!input.x&&!input.y&&
      input.track?.x===p.x&&input.track?.y===p.y&&Math.abs(input.aimX-p.aimX)<.03&&Math.abs(input.aimY-p.aimY)<.03&&
      (m.phase==='lobby'||finished(m)||elapsed<(m.phase==='night'?.095:.24)))
      return expose(m,code,token,r.version,now)
   p.packet=op==='join'?0:data.packet
   control(p,input,now);p.seen=now
   for(const a of actions)command(m,m.players.find(q=>q.token===token),a)
 }
 r.dirty=true;r.touched=now
 if(directory&&(op==='leave'||phaseBefore!=='lost'&&m.phase==='lost')){
   settle(teams,now)
   await store(tx,code,teams)
 }else await store(tx,code,[r])
 return op==='leave'?{left:true}:expose(m,code,token,r.version+1,now)
}
export async function serveGame(sql,data){
 if(typeof data?.token!=='string'||!/^[a-f0-9]{32}$/.test(data.token))return {error:'연결 키 오류'}
 const {op,team=0}=data
 const name=String(data.name||'대원').replace(/[<>\x00-\x1f]/g,'').trim().slice(0,8)||'대원'
 if(op==='create'||op==='teach')return packReply(await create(sql,data,name))
 if(!['join','sync','leave','groups','board','manage','arena','watch'].includes(op)||
   typeof data.code!=='string'||!/^S[A-Z2-9]{5}$/.test(data.code)||!Number.isInteger(team)||team<0||team>legacyTeams)return absent
 if(op==='sync'&&(!Number.isSafeInteger(data.packet)||data.packet<1))return {error:'요청 번호 오류'}
 // A possible elimination is rare. Release the single-team lock first,
 // then recompute it in team order so simultaneous defeats have one winner.
 const reply=await sql.begin(tx=>transact(tx,data,name))
 return packReply(reply.recheck?await sql.begin(tx=>transact(tx,data,name,true)):reply)
}
