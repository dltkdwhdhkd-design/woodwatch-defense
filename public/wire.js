import {templates} from './world.js'

// Self-contained snapshots. Packet loss and reordering never require a previous
// frame to decode the next one. Only display values are quantized.
const pos=n=>Math.round(n*10)/10
const unit=n=>Math.round(n*1000)/1000
export function packReply(reply){
 if(!reply.state)return reply
 const {state:m,...meta}=reply
 const {team,host,round,phase,day,clock,survived,left,count,total,kills,stock,forfeit}=m
 const ready=[]
 for(let i=1;i<m.build.length;i++){
   if(m.build[i].ready>clock)ready.push(i,pos(m.build[i].ready))
 }
 const players=m.players.map(p=>{
   const s=p.strike
   // Two bits per skill, four for earned points, above the motion flags.
   const kit=(p.skills||[]).reduce((bits,n,i)=>bits|(n<<(3+i*2)),(p.earned||0)<<15)
   const data=[p.id,p.name,pos(p.x),pos(p.y),Math.ceil(p.hp),p.weapon,p.face,unit(p.aimX??p.face),unit(p.aimY??0),
     Math.ceil(p.revive*10)/10,p.kills,p.builds,p.gathered,+p.online|(+p.moving<<1)|(+!!p.hit<<2)|kit,
     s?[s.seq,unit(s.t),s.w,unit(s.dx),unit(s.dy),pos(s.x),pos(s.y),+!!s.done,pos(s.distance||0),s.lv||1,s.rank||0]:0]
   if(p.id===reply.you)data.push(p.bag,p.ack,p.life||0,p.msgId||0,p.message)
   return data
 })
 const pieces=m.pieces.map(s=>[s.id,+(s.kind==='tower'),s.side,s.x,s.y,s.lv,s.hp,s.max,s.variant||0,...(s.mod?[s.mod]:[])])
 const enemies=m.enemies.map(e=>{
   const frame=[e.id,e.type,pos(e.x),pos(e.y),e.hp,e.max,pos(e.cd),+(e.flash>0),e.raid,+(e.frost>0)|(+!!e.burnTicks<<1)|(+!!e.chill<<2)]
   if(e.aim)frame.push(pos(e.aim.x),pos(e.aim.y),unit(e.aim.left))
   return frame
 })
 const effects=m.effects.filter(f=>clock-f.t<.56).map(f=>[f.id,f.type,pos(f.x),pos(f.y),pos(f.u),pos(f.v),unit(f.t),...(f.mod?[f.mod,+!!f.keep]:[])])
 return {...meta,wire:2,state:{team,host,round,phase,day,clock:unit(clock),survived:unit(survived||0),left:unit(left),
   count,total,kills,stock,looks:m.players.map(p=>p.look),gear:m.gear,gearMods:m.gearMods,essence:m.essence,shop:m.shop||undefined,report:m.report,champion:m.champion,forfeit,core:m.build[0],ready,players,pieces,enemies,effects,
   offers:m.bank?.requests?.filter(q=>q.expires>Date.now()).length||undefined,
   incoming:m.bank?.queue.length?m.bank.queue.map(q=>q.type):m.incoming,gold:m.bank?.gold??m.gold,extra:m.bank?.queue.length??m.extra,notice:m.bank?.notice||undefined,pings:m.pings}}
}
export function unpackReply(reply){
 if(reply.wire!==2)return reply
 const m=reply.state
 m.build=templates();m.build[0]=m.core
 for(let i=0;i<m.ready.length;i+=2)m.build[m.ready[i]].ready=m.ready[i+1]
 m.players=m.players.map(([id,name,x,y,hp,weapon,face,aimX,aimY,revive,kills,builds,gathered,flags,s,bag,ack,life,msgId,message],i)=>{
   const p={id,name,look:m.looks?.[i]??id*20,x,y,hp,weapon,face,aimX,aimY,revive,kills,builds,gathered,
     online:!!(flags&1),moving:!!(flags&2),hit:!!(flags&4)}
   p.skills=Array.from({length:6},(_,i)=>(flags>>(3+i*2))&3)
   p.earned=flags>>15
   if(s){
     const [seq,t,w,dx,dy,x,y,done,distance,lv=1,rank=0]=s
     p.strike={seq,t,w,dx,dy,x,y,done,distance,lv,rank}
   }
   if(bag)Object.assign(p,{bag,ack,life,msgId,message})
   return p
 })
 m.pieces=m.pieces.map(([id,tower,side,x,y,lv,hp,max,variant=0,mod])=>({id,variant,...(mod?{mod}:{}),kind:tower?'tower':'wall',side,x,y,lv,hp,max}))
 m.enemies=m.enemies.map(([id,type,x,y,hp,max,cd,flash,raid,flags,u,v,left])=>({id,type,x,y,hp,max,cd,flash,raid,frost:flags&1,burnTicks:(flags>>1)&1,chill:(flags>>2)&1,aim:left!=null?{x:u,y:v,left}:null}))
 m.effects=m.effects.map(([id,type,x,y,u,v,t,mod,keep])=>({id,type,x,y,u,v,t,...(mod?{mod,keep:!!keep}:{})}))
 m.bank={gold:m.gold,notice:m.notice||'',queue:m.incoming?.map(type=>({type}))||Array(m.extra||0)}
 delete reply.wire
 return reply
}
