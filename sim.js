import {edgeX,edgeY,entry,enemySpeed} from './world.js'
import {dist,cap,polar,anchor,sites,bagSize,enough,options,templates,walk,nightly,model,durability,towerRange,buildError,boxDistance,siteAt,within,refund,SPEED} from './world.js'
import {newBank} from './economy.js'
export const DAY_ONE=42,DAY_LATER=36
export const attacks=[
 {wind:.09,cool:.38,range:52,damage:52,halfArc:Math.PI/3},
 {wind:.14,cool:.49,range:220,speed:750,damage:41},
 {wind:.22,cool:.78,range:158,speed:415,damage:56,blast:40}
]
export const empty=()=>({bank:newBank(),survived:0,pings:[],phase:'lobby',day:1,left:DAY_ONE,clock:0,stock:[40,20,3],pieces:[],nextId:1000,players:[],build:templates(),enemies:[],effects:[],serial:0,count:0,kills:0,host:0})
export const spawn=id=>[{x:-27,y:34},{x:27,y:34},{x:-34,y:-24},{x:34,y:-24}][id]
export const hero=(id,name,token,now)=>({id,name,token,seen:now,...spawn(id),hp:100,bag:[0,0,0],weapon:id%3,aimX:1,aimY:0,hit:0,cool:0,revive:0,face:1,gathered:0,kills:0,builds:0,ack:0,input:{}})
const emit=(m,type,a,b=a,value=0)=>{m.effects.push({id:++m.serial,type,x:a.x,y:a.y,u:b.x,v:b.y,t:m.clock,value});if(m.effects.length>45)m.effects.shift()}
const note=(p,msg)=>{p.message=msg;p.msgId=(p.msgId||0)+1}
function placeStructure(m,p,a){
 const s={kind:a.kind,variant:a.variant===undefined?0:a.variant,side:a.kind==='tower'?0:a.side,x:a.x,y:a.y}
 const failure=buildError(m,s)
 if(failure)return note(p,failure)
 const cost=model(s).cost
 if(!enough(m.stock,cost))return note(p,'창고에 물자가 부족해요')
 cost.forEach((n,i)=>m.stock[i]-=n)
 let hp=durability(s,1)
 m.pieces.push({...s,lv:1,hp,max:hp,id:m.nextId++})
 p.builds++;emit(m,'build',s)
 note(p,model(s).name+' 설치 완료')
}
function use(m,p,i,cmd){
 const s=siteAt(m,i),b=m.build[i]||s
 if(!s||!within(s,p))return note(p,'조금 더 가까이 가세요')
 const opt=options(m,p,i).find(a=>a.cmd===cmd)
 if(!opt)return note(p,'이미 변경된 시설입니다')
 if(cmd==='remove'){
   refund(s).forEach((n,k)=>m.stock[k]+=n)
   m.pieces=m.pieces.filter(b=>b.id!==i)
   emit(m,'build',s);note(p,model(s).name+' 철거 완료');return
 }
 if(cmd==='take'){
   if(b.ready>m.clock)return note(p,'다른 대원이 먼저 채집했어요')
   let room=18-bagSize(p)
   if(room<=0)return note(p,'배낭이 가득 찼어요. 기지에 보관하세요')
   let loot=(s.outer?[[12,0,0],[0,10,0],[0,0,5],[7,6,5]]:[[7,0,0],[0,6,0],[0,0,3],[6,5,3]])[s.item]
   let n=0
   loot.forEach((v,k)=>{let part=Math.min(room,v);room-=part;p.bag[k]+=part;n+=part})
   b.ready=m.clock+(s.item===3?52:22)
   emit(m,'loot',s,p,n);p.gathered+=n
   if(m.team||m.practice)m.bank.gold+=s.item===3?5:1
   note(p,(s.item===3?'보급품':['목재','돌','수정'][s.item])+' +'+n+(room===0?' · 기지로 복귀하세요':''))
   return
 }
 if(cmd==='store'){
   note(p,'공용 창고에 '+bagSize(p)+'개 보관')
   p.bag.forEach((n,k)=>m.stock[k]+=n);p.bag=[0,0,0]
   emit(m,'build',s)
   return
 }
 if(!enough(m.stock,opt.cost))return note(p,'기지 창고의 물자가 부족해요')
 opt.cost.forEach((n,k)=>m.stock[k]-=n)
 if(cmd==='mend')b.hp=Math.min(b.max,b.hp+(i===0?190:145))
 else{
   b.lv++
   if(i===0){b.max+=180;b.hp=Math.min(b.max,b.hp+250)}
   else b.hp=b.max=durability(s,b.lv)
 }
 p.builds++;emit(m,'build',s)
 note(p,opt.name+' 완료')
}
function night(m){
 m.phase='night';m.count=0;m.delay=.7;m.left=0
 m.total=7+m.day*5+m.players.length*(m.day+1)+Math.ceil(m.players.length/2)
 m.party=m.players.length
}
// A click fixes the direction for this swing, even if the player turns later.
export function look(p,x,y){
 if(!Number.isFinite(x)||!Number.isFinite(y))return
 const d=Math.hypot(x,y)
 if(d<.001||!Number.isFinite(d))return
 p.aimX=x/d;p.aimY=y/d
 if(Math.abs(p.aimX)>.01)p.face=Math.sign(p.aimX)
}
export function command(m,p,a){
 if(!a||!Number.isInteger(a.seq)||a.seq<=p.ack)return
 p.ack=a.seq
 const host=!m.team&&p.id===m.host
 if(a.cmd==='again'&&host&&(m.phase==='won'||m.phase==='lost')){
   const {players,host,serial}=m
   Object.assign(m,empty(),{host,serial,players:players.map(q=>({...hero(q.id,q.name,q.token,q.seen),ack:q.ack}))})
 }else if(a.cmd==='start'&&host&&m.phase==='lobby'){m.phase='day';m.left=DAY_ONE}
 else if(a.cmd==='dusk'&&host&&m.phase==='day')night(m)
 else if(a.cmd==='weapon'&&[0,1,2].includes(a.weapon))p.weapon=a.weapon
 else if(['day','night'].includes(m.phase)&&!p.revive){
   if(a.cmd==='ping'){
     if(!Number.isFinite(a.x)||!Number.isFinite(a.y))return
     m.pings??=[]
     if(m.pings.some(sig=>sig.id===p.id&&m.clock-sig.t<1.5))return
     m.pings=m.pings.filter(sig=>sig.id!==p.id)
     m.pings.push({id:p.id,t:m.clock,x:Math.round(cap(a.x,-edgeX,edgeX)),y:Math.round(cap(a.y,-edgeY,edgeY))})
   }else if(a.cmd==='attack'){
     if(p.cool>1e-6)return
     look(p,a.aimX,a.aimY)
     p.strike={seq:a.seq,t:m.clock,w:p.weapon,dx:p.aimX??p.face,dy:p.aimY??0,x:p.x,y:p.y}
     p.cool=attacks[p.weapon].cool
   }else if(a.cmd==='place')placeStructure(m,p,a)
   else if(Number.isInteger(a.site))use(m,p,a.site,a.cmd)
 }
}
export function control(p,input={},now=0){
 const num=x=>Number.isFinite(x)?cap(x,-1,1):0
 look(p,input?.aimX,input?.aimY)
 const track=input?.track
 // Reconcile locally integrated movement with a bounded distance allowance.
 if(now&&Number.isFinite(track?.x)&&Number.isFinite(track?.y)){
   const elapsed=Math.max(0,now-(p.motionAt??p.seen))
   const budget=Math.min(2.2*SPEED,(p.credit??12)+elapsed*SPEED/1000)
   const d=dist(track,p)
   if(!p.revive&&track.life===(p.life||0)){
     const f=Math.min(1,budget/Math.max(.001,d))
     p.x=cap(p.x+(track.x-p.x)*f,-edgeX,edgeX);p.y=cap(p.y+(track.y-p.y)*f,-edgeY,edgeY)

   }
   p.credit=Math.min(50,Math.max(0,budget-d));p.motionAt=now
   p.input={tracked:true,x:num(input.x),y:num(input.y)}
   return
 }
 const goal=Number.isFinite(input?.goal?.x)&&Number.isFinite(input.goal.y)?
   {x:cap(input.goal.x,-edgeX,edgeX),y:cap(input.goal.y,-edgeY,edgeY),site:input.goal.site==null?null:1}:null
 p.input={goal,x:num(input?.x),y:num(input?.y)}
}
function enemy(m,raider){
 let i=raider?m.total+m.bank.queue.length:m.count++,sides=nightly[Math.min(4,m.day-1)]
 let side=sides[(i+Math.floor(i/7))%sides.length],lane=(i+Math.floor(i/3))%3
 let type=raider?.type??(m.day%5===0&&i===4?3:m.day>=2&&i%4===3?2:i%3===0?0:1)
 let hp=Math.round(([28,41,92,650][type]+(m.day-1)*13)*(1+.21*(m.party-1)))
 let pt=polar(side,(lane-1)*242+(i*41%105)-52,entry(side))
 m.enemies.push({...pt,raid:raider?.from,id:++m.serial,type,side,lane,hp,max:hp,cd:0,frost:0})
}
function hurt(m,e,n){
 if(e.hp<=0)return false
 e.hp=Math.max(0,e.hp-Math.round(n));e.flash=.12
 if(!e.hp){m.kills++;if(m.team||m.practice)m.bank.gold+=[1,2,4,10][e.type];emit(m,'die',e);return true}
 return false
}
// Towers alone select targets. Player weapons always use a locked unit vector.
function towerTarget(m,p,r){
 let target=null,best=r
 for(const e of m.enemies){
   const d=dist(e,p)
   if(e.hp&&d<=best){best=d;target=e}
 }
 return target
}
function volley(m,b,e,power){
 const lv=b.lv,kind=b.variant
 emit(m,['tower','ice','fire'][kind||0],b,e)
 b.cd=model(b).delay
 if(!kind)return hurt(m,e,(10+7*lv)*power)
 hurt(m,e,(kind===1?5+4*lv:9+6*lv)*power)
 // A new hit refreshes duration. It cannot postpone a tick, stack the
 // same slow or replace a stronger fire with a weaker one.
 for(const victim of m.enemies){
   if(!victim.hp||dist(e,victim)>34+lv*4)continue
   if(kind===1)victim.frost=2
   else{
     if(!victim.burnTicks)victim.fireWait=.5
     victim.burnTicks=4
     victim.burnPower=Math.max(victim.burnPower||0,Math.round((3+2*lv)*power))
   }
 }
}
function progressStrike(m,p,power){
 const s=p.strike
 if(!s)return
 const weapon=attacks[s.w],age=m.clock-s.t
 if(age>1.25){delete p.strike;return}
 if(s.done||age<weapon.wind)return
 if(!s.released){
   s.released=true;s.x=p.x;s.y=p.y
 }
 const hit=e=>{if(hurt(m,e,weapon.damage*power))p.kills++}
 if(s.w===0){
   for(const e of m.enemies){
     const d=dist(s,e),dot=(e.x-s.x)*s.dx+(e.y-s.y)*s.dy
     if(e.hp&&d<=weapon.range&&dot>=d*Math.cos(weapon.halfArc))hit(e)
   }
   s.done=true;return
 }
 // Sweep only the distance travelled this step. Resolve the first circle
 // intersected by the ray. An empty shot flies straight to maximum range.
 const start=s.distance||0,end=Math.min(weapon.range,(age-weapon.wind)*weapon.speed)
 let first=null,stop=end
 for(const e of m.enemies){
   if(!e.hp)continue
   const x=e.x-s.x,y=e.y-s.y,along=x*s.dx+y*s.dy,across=x*s.dy-y*s.dx
   const radius=[11,12,15,21][e.type]+(s.w===2?3:0)
   if(along<0||along===0&&across!==0||Math.abs(across)>radius)continue
   const half=Math.sqrt(Math.max(0,radius*radius-across*across))
   if(along+half<start||along-half>stop)continue
   stop=Math.max(start,along-half);first=e
 }
 s.distance=stop
 if(!first&&end<weapon.range)return
 s.done=true
 const point={x:s.x+s.dx*stop,y:s.y+s.dy*stop}
 if(s.w===1){if(first)hit(first)}
 else for(const e of m.enemies)if(e.hp&&dist(e,point)<=weapon.blast)hit(e)
}
function step(m,dt){
 m.clock+=dt
 if(m.pings?.length)m.pings=m.pings.filter(sig=>m.clock-sig.t<6-1e-8)
 m.effects=m.effects.filter(f=>m.clock-f.t<.85)
 const inNight=m.phase==='night'
 if(inNight||m.phase==='day')m.survived=(m.survived||0)+dt
 if(m.phase==='day'){
   m.left-=dt
   if(m.left<=1e-8)night(m)
 }
 if(inNight&&m.count<m.total){
   m.delay-=dt
   if(m.delay<=0){enemy(m);m.delay=Math.max(.32,.96-.085*m.day-.08*(m.party-1))}
 }
 if(inNight&&m.bank?.queue.length){
   m.raidWait=(m.raidWait||0)-dt
   if(m.raidWait<=0){enemy(m,m.bank.queue.shift());m.raidWait=.65}
 }
 const core=m.build[0],power=1+.22*(core.lv-1)
 for(let p of m.players){
   if(p.revive>0){
     delete p.strike
     p.revive=Math.max(0,p.revive-dt)
     if(p.revive===0)Object.assign(p,spawn(p.id),{hp:100,life:(p.life||0)+1,input:{}})
     continue
   }
   p.cool=Math.max(0,p.cool-dt);p.hit=Math.max(0,p.hit-dt)
   let {x=0,y=0,goal}=p.input
   if(!p.input.tracked)walk(p,x,y,dt,goal)
   if(m.phase!=='night')p.hp=Math.min(100,p.hp+dt*4)
   progressStrike(m,p,power)
 }
 if(!inNight)return
 for(let b of m.pieces){
   if(b.kind!=='tower'||!b.hp)continue
   const s=b
   b.cd=Math.max(0,(b.cd||0)-dt)
   if(!b.cd){
     const e=towerTarget(m,s,towerRange(b))
     if(e)volley(m,b,e,power)
   }
 }
 for(let e of m.enemies){
   if(!e.hp)continue
   if(e.burnTicks){
     e.fireWait-=dt
     if(e.fireWait<=1e-8){
       e.fireWait+=.5
       e.burnTicks--
       if(hurt(m,e,e.burnPower))continue
       if(!e.burnTicks)e.burnPower=0
     }
   }
   const pace=enemySpeed(e,m.day)
   if(e.frost)e.frost=Math.max(0,e.frost-dt)
   e.cd=Math.max(0,e.cd-dt);e.flash=Math.max(0,(e.flash||0)-dt)
   // Test actual footprints on the route to the keep, including rotated walls.
   // Each sub-step is shorter than the thinnest obstacle.
   let target=anchor,obj=core,blocked=dist(e,anchor)<=26
   const hero=m.players.find(p=>p.hp>0&&dist(e,p)<17)
   if(hero){target=hero;obj=hero;blocked=true}
   else for(const piece of m.pieces){
     if(piece.hp<=0||Math.abs(piece.x-e.x)>45||Math.abs(piece.y-e.y)>45)continue
     if(boxDistance(piece,e)<= (e.type===3?15:10)){
       obj=target=piece;blocked=true;break
     }
   }
   if(!blocked){
     let f=Math.min(1,dt*pace/dist(e,anchor))
     e.x+=(anchor.x-e.x)*f;e.y+=(anchor.y-e.y)*f
   }else if(!e.cd){
     e.cd=e.type===3?1.5:1.1
     let dmg=Math.round(([8,12,21,46][e.type]+m.day*2)*(hero ? .64:1))
     if(obj.kind==='wall'&&obj.variant===1)dmg=Math.max(1,dmg-(3+2*obj.lv))
     if(obj.kind==='wall'&&obj.variant===2){
       emit(m,'thorn',obj,e);hurt(m,e,6+8*obj.lv)
     }
     obj.hp=Math.max(0,obj.hp-dmg)
     emit(m,'hit',e,target,dmg)
     if(hero){hero.hit=.18;if(!hero.hp)hero.revive=4}
     else if(!obj.hp){obj.lv=0;if(obj===core){m.phase='lost';return}}
   }
 }
 m.pieces=m.pieces.filter(b=>b.hp>0)
 m.enemies=m.enemies.filter(e=>e.hp)
 if(m.count===m.total&&!m.enemies.length&&!m.bank?.queue.length){
   if(m.day===5&&!m.team&&!m.practice){m.phase='won';return}
   if(m.bank){m.bank.sent=0;m.bank.received=0;m.bank.gold+=8}
   m.phase='day';m.day++;m.left=DAY_LATER
   for(let p of m.players){if(p.revive)Object.assign(p,spawn(p.id),{life:(p.life||0)+1,input:{}});p.hp=100;p.revive=0}
   m.stock[0]+=3;m.stock[1]+=2
 }
}
export function advance(m,elapsed){
 let n=Math.ceil(elapsed/.05)
 for(let i=0;i<n&&!['won','lost'].includes(m.phase);i++)step(m,elapsed/n)
}

// Solo runs use the same automatic day timer as shared rooms.
export function newPractice(name){
 const m=empty()
 m.practice=true
 m.players.push({...hero(0,name,'',0),online:true})
 command(m,m.players[0],{cmd:'start',seq:1})
 return m
}
