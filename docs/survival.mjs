// Deterministic stress trials, not player telemetry. Each night starts with
// restored defenses. No paid raids or outside goods. Aim and repairs use the
// same command and cooldown checks as online players.
import {empty,hero,command,advance} from '../public/sim.js'
import {buildError,dist,durability} from '../public/world.js'
import assert from 'node:assert/strict'
// Mixed gives four players three shared weapons, a core, and a limited
// selection of fifth-tier defenses. TRIAL=old uses the pre-v24 level caps.
// TRIAL=full is an intentionally unrealistic upper bound.
const trial=process.env.TRIAL||'mixed',old=trial==='old',full=trial==='full'
const patterns=[[0,1,2,0],[0,2,2,1],[0,0,0,1],[1,2,0,2,0],[0,1,2,1,2]]
function battle(day,towers,id,fast){
 const m=empty()
 Object.assign(m,{day,phase:'day',left:.01,team:1,stock:[120,90,20],gear:[3,3,3]})
 const mod=i=>1+(id+i)%4
 if(!old){m.gear=[5,5,5];m.gearMods=[mod(0),mod(1),mod(2)]}
 const core=m.build[0]
 Object.assign(core,old?{lv:4,hp:1140,max:1140}:{lv:5,hp:1320,max:1320,mod:mod(3)})
 for(let j=0;j<4;j++){
   const p=hero(j,'P'+j,'',0)
   p.weapon=j<(1+id%3)?1:2
   p.skills=[0,3,3,3,3,0]
   m.players.push(p)
 }
 function place(kind,x,y,variant,side=0){
   const s={id:m.nextId++,kind,x,y,variant,side,lv:3}
   assert.equal(buildError(m,s),'',JSON.stringify(s))
   const index=m.pieces.length
   if(!old){
     const bound=full||(kind==='tower'?index-8<Math.min(6,Math.floor(towers/2)):index<2)
     s.lv=bound?5:index%2?4:3
     if(bound)s.mod=mod(index)
   }
   s.hp=s.max=durability(s,s.lv);m.pieces.push(s)
 }
 const ring=[]
 for(let i=0;i<4;i++){
   const turn=([x,y])=>[[x,y],[-y,x],[-x,-y],[y,-x]][i]
   for(const x of [-31,31])place('wall',...turn([x,-99]),1,i%2)
   for(const x of [-66,-33,0,33])ring.push(turn([x,-66]))
 }
 for(let i=0;i<towers;i++){
   const at=ring[(Math.floor(i*ring.length/towers)+id)%ring.length]
   place('tower',...at,patterns[id][i%patterns[id].length])
 }
 const send=(p,cmd,data)=>command(m,p,{seq:p.ack+1,cmd,...data})
 for(let frame=0;frame<1100;frame++){
   if(frame%(fast?3:12)===0&&core.max-core.hp>=250){
     const player=m.players.find(q=>!q.revive)
     if(player)send(player,'mend',{site:0})
   }
   for(const p of m.players){
     if(p.cool>.001||p.revive)continue
     const targets=m.enemies.filter(e=>dist(e,p)<(p.weapon===2?202:274))
     if(!targets.length)continue
     targets.sort((a,b)=>dist(a,p)-dist(b,p))
     const target=targets[(id%2?p.id:0)%targets.length]
     send(p,'attack',{aimX:target.x-p.x,aimY:target.y-p.y})
   }
   advance(m,.1)
   if(m.phase!=='night')return m.phase==='day'
 }
 throw Error('wave timed out')
}
console.log('Defense',trial)
const days=process.argv.slice(2).map(Number)
for(const day of days.length?days:[11,12,13,14,15,16,17]){
 const scores=[8,10,12,14,16].map(n=>patterns.filter((_,i)=>battle(day,n,i,false)).length)
 const fast=patterns.filter((_,i)=>battle(day,16,i,true)).length
 console.log('Day',day,'survivors by tower count (8–16)',scores.join('/'),'total',scores.reduce((a,b)=>a+b,0)+'/25','fast repair',fast+'/5')
}
