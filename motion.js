import {edgeX,edgeY,entry,enemySpeed} from './world.js'
import {cap,SPEED,dist,anchor,boxDistance} from './world.js'

// Keep a lane for explicit inputs even if two state requests are still travelling.
export function cadence(rtt,active,phase,urgent,connected){
 if(!connected)return [800,1]
 if(urgent)return [30,3]
 if(!active)return [phase==='day'?190:600,1]
 return [cap(rtt*.48,80,245),rtt>120?2:1]
}

// Calculate displacement only from consecutive authoritative samples, never
// from the previous predicted point. Nothing here feeds the combat simulation.
export function trackMotion(m,prev,now){
 m.sampleTime=now
 m.sampleClock=m.clock
 if(!prev||m.phase!==prev.phase||m.round!==prev.round||m.team!==prev.team)return
 const gap=m.clock-(prev.sampleClock??prev.clock)
 if(gap<0||gap>.85)return
 const players=new Map(prev.players.map(p=>[p.id,p]))
 const enemies=new Map(prev.enemies.map(e=>[e.id,e]))
 function speed(p,before,limit){
   if(!before)return
   if(!gap){p.vx=before.vx;p.vy=before.vy;return}
   const scale=Math.max(gap,dist(p,before)/limit)
   p.vx=(p.x-before.x)/scale;p.vy=(p.y-before.y)/scale
 }
 if(!gap)m.sampleTime=prev.sampleTime??now
 for(const p of m.players){
   const other=players.get(p.id)
   if(p.moving&&p.online&&!p.revive&&other?.name===p.name&&!other.revive)speed(p,other,SPEED)
 }
 for(const e of m.enemies){
   if(e.aim||e.cd>0||dist(e,anchor)<=27||e.type!==6&&m.players.some(p=>p.hp&&dist(p,e)<=18))continue
   if(e.type!==6&&m.pieces.some(s=>Math.abs(s.x-e.x)<49&&Math.abs(s.y-e.y)<49&&boxDistance(s,e)<=(e.type===3?16:11)))continue
   speed(e,enemies.get(e.id),enemySpeed(e,m.day))
 }
}
export function screenPoint(p,age){
 if(!p.vx&&!p.vy)return p
 const actor=p.weapon!=null,dt=cap(age,0,actor ? .14 : .22)
 const w=actor?edgeX:entry(1),h=actor?edgeY:entry(0)
 return {x:cap(p.x+p.vx*dt,-w,w),y:cap(p.y+p.vy*dt,-h,h)}
}
