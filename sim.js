import {validLook,maxLevel,corePower,essences,essenceOf,emptyEssences,elite,growth,rescueRange,items,nightShop,rollShop,edgeX,edgeY,entry,enemySpeed,gearLevel,forgeCost,skills,emptySkills,spent,skillCap,weapons} from './world.js'
import {dist,cap,polar,anchor,sites,bagSize,enough,options,templates,walk,nightly,model,durability,towerRange,buildError,boxDistance,size,siteAt,within,refund,SPEED} from './world.js'
import {newBank,waveType,earnGold,record,values} from './economy.js'
export const DAY_ONE=42,DAY_LATER=36
export const attacks=[
 {wind:.09,cool:.38,range:52,damage:52,halfArc:Math.PI/3},
 {wind:.14,cool:.49,range:220,speed:750,damage:41},
 {wind:.22,cool:.78,range:158,speed:415,damage:56,blast:40}
]
// A swing keeps the weapon level and direction it was started with.
export function weaponStats(w,lv=1,rank=0){
 const base=attacks[w],n=growth(lv)-1
 if(!n&&!rank)return base
 const spec={...base,damage:Math.round(base.damage*(1+.25*n)*(1+rank*[.15,.12,.08][w]))}
 if(w===2)spec.blast+=10*n+6*rank
 else spec.range+=Math.round((w===0?8:30)*n)
 // The arrow must finish its flight before the next swing replaces it.
 if(w===1)spec.speed=Math.max(spec.speed,Math.ceil(spec.range/(spec.cool-spec.wind-.005)))
 return spec
}
// Validate both balances and the quoted level before debiting either.
function payUpgrade(m,p,a,lv,cost){
 if(!cost||lv>=maxLevel||a.level!==lv&&(a.level!==undefined||lv===4)){
   note(p,'강화 단계가 바뀌었어요. 다시 확인하세요');return false
 }
 if(lv===4&&(!Number.isInteger(a.mod)||!essenceOf(a.mod)||!(m.essence?.[a.mod-1]>0))){
   note(p,'조 창고에 있는 특수 재료 1개를 선택하세요');return false
 }
 if(!enough(m.stock,cost)){note(p,'창고에 물자가 부족해요');return false}
 cost.forEach((n,i)=>m.stock[i]-=n)
 if(lv===4)m.essence[a.mod-1]--
 record(m,p,'upgrades')
 return true
}
function forge(m,p,a){
 const w=a.weapon
 if(m.phase!=='day'||p.revive)return note(p,'무기 강화는 낮에만 가능해요')
 if(!within(sites[0],p))return note(p,'중앙 성으로 돌아오세요')
 if(![0,1,2].includes(w))return
 const lv=gearLevel(m,w),cost=forgeCost(w,lv)
 if(!cost||a.level!==lv)return note(p,'현재 무기 레벨을 확인하세요')
 if(!payUpgrade(m,p,a,lv,cost))return
 m.gear??=[1,1,1]
 m.gear[w]=lv+1
 if(lv===4)(m.gearMods??=[0,0,0])[w]=a.mod
 emit(m,'forge',p)
 note(p,'공용 '+weapons[w]+' Lv.'+(lv+1)+' 강화 완료')
}
export const empty=()=>({bank:newBank(),shop:null,records:[],gear:[1,1,1],gearMods:[0,0,0],essence:emptyEssences(),survived:0,pings:[],phase:'lobby',day:1,left:DAY_ONE,clock:0,stock:[40,32,3],pieces:[],nextId:1000,players:[],build:templates(),enemies:[],effects:[],serial:0,count:0,kills:0,host:0})
export const spawn=id=>[{x:-27,y:34},{x:27,y:34},{x:-34,y:-24},{x:34,y:-24}][id]
export const hero=(id,name,token,now,look)=>({id,name,look:validLook(look)?look:id*20,token,seen:now,...spawn(id),hp:100,bag:[0,0,0],skills:emptySkills(),weapon:id%3,aimX:1,aimY:0,hit:0,cool:0,revive:0,face:1,gathered:0,kills:0,builds:0,ack:0,input:{}})
// Preserve the material at impact, even if the source is destroyed before
// the next snapshot. Reuse the existing event to keep the same traffic rate.
function emit(m,type,a,b=a,value=0,source){
 const event={id:++m.serial,type,x:a.x,y:a.y,u:b.x,v:b.y,t:m.clock,value}
 if(source?.mod){
   event.mod=source.mod
   if(source===m.build[0])event.keep=true
 }
 m.effects.push(event)
 if(m.effects.length>45)m.effects.shift()
}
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
 record(m,p,'builds');p.builds++;emit(m,'build',s)
 note(p,model(s).name+' 설치 완료')
}
function use(m,p,a){
 const {site:i,cmd}=a
 const s=siteAt(m,i),b=m.build[i]||s
 if(!s||s.kind==='shop'||!within(s,p))return note(p,'조금 더 가까이 가세요')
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
   let loot=(s.outer?[[12,0,0],[0,15,0],[0,0,5],[7,6,5]]:[[7,0,0],[0,10,0],[0,0,3],[6,5,3]])[s.item]
   if(s.item<3)loot[s.item]+=p.skills?.[5]||0
   let n=0
   const row=record(m,p,'gathered',0)
   loot.forEach((v,k)=>{
     const part=Math.min(room,v)
     room-=part;p.bag[k]+=part;n+=part
     row[['wood','stone','gems'][k]]+=part
   })
   row.gathered+=n
   b.ready=m.clock+(s.item===3?52:s.item===1?14:22)
   emit(m,'loot',s,p,n);p.gathered+=n
   earnGold(m,s.item===3?'chest':'gather',s.item===3?5:1)
   note(p,(s.item===3?'보급품':['목재','돌','수정'][s.item])+' +'+n+(room===0?' · 기지로 복귀하세요':''))
   return
 }
 if(cmd==='store'){
   note(p,'공용 창고에 '+bagSize(p)+'개 보관')
   p.bag.forEach((n,k)=>m.stock[k]+=n);p.bag=[0,0,0]
   emit(m,'build',s)
   return
 }
 if(cmd==='mend'){
   if(!enough(m.stock,opt.cost))return note(p,'기지 창고의 물자가 부족해요')
   opt.cost.forEach((n,k)=>m.stock[k]-=n)
   const before=b.hp
   b.hp=Math.min(b.max,b.hp+(i===0?190:145)+35*(p.skills?.[4]||0))
   record(m,p,'repairs').healed+=b.hp-before
 }else{
   if(!payUpgrade(m,p,a,b.lv,opt.cost))return
   if(b.lv===4)b.mod=a.mod
   b.lv++
   if(i===0){b.max+=180;b.hp=Math.min(b.max,b.hp+250)}
   else b.hp=b.max=durability(s,b.lv)
 }
 p.builds++;emit(m,'build',s)
 note(p,opt.name+' 완료')
}
function purchase(m,p,a){
 const shop=nightShop(m)
 if(!shop||a.day!==m.day)return note(p,'지금은 야간 상점이 열리지 않았어요.')
 if(!within(shop,p))return note(p,'야간 상점 가까이 이동하세요.')
 const {item,n}=a
 if(!Number.isInteger(item)||item<0||item>=values.length||![1,5,10].includes(n))return note(p,'상품을 다시 선택하세요.')
 const price=values[item]*n
 if(!m.bank||m.bank.gold<price)return note(p,'금화가 부족해요.')
 m.bank.gold-=price;m.stock[item]+=n
 note(p,items[item]+' '+n+'개 입고 · −'+price+'금화')
 emit(m,'supply',shop)
}
function night(m){
 m.phase='night';m.count=0;m.delay=.7;m.left=0
 m.total=7+m.day*5+m.players.length*(m.day+1)+Math.ceil(m.players.length/2)
 m.party=m.players.length
 m.shop=rollShop(m)
}
// A click fixes the direction for this swing, even if the player turns later.
export function look(p,x,y){
 if(!Number.isFinite(x)||!Number.isFinite(y))return
 const d=Math.hypot(x,y)
 if(d<.001||!Number.isFinite(d))return
 p.aimX=x/d;p.aimY=y/d
 if(Math.abs(p.aimX)>.01)p.face=Math.sign(p.aimX)
}
export const respawnSeconds=12
function revivePlayer(m,p,rescuer){
 if(!rescuer)Object.assign(p,spawn(p.id))
 Object.assign(p,{revive:0,hp:100,hit:0,cool:0,input:{},life:(p.life||0)+1,safeUntil:m.clock+1.5})
 delete p.strike;delete p.queuedStrike
 emit(m,'rescue',p)
 if(rescuer){
   record(m,rescuer,'rescues')
   note(rescuer,p.name+' 대원 구조 완료')
   note(p,rescuer.name+' 대원이 구조했어요!')
 }else note(p,'기지에서 부활했어요')
}
function startStrike(m,p,shot){
 p.strike={...shot,t:m.clock,x:p.x,y:p.y}
 p.cool=attacks[shot.w].cool
}
export function command(m,p,a){
 if(!a||!Number.isInteger(a.seq)||a.seq<=p.ack)return
 p.ack=a.seq
 const host=!m.team&&p.id===m.host
 if(a.cmd==='again'&&host&&(m.phase==='won'||m.phase==='lost')){
   const {players,host,serial}=m
   Object.assign(m,empty(),{host,serial,players:players.map(q=>({...hero(q.id,q.name,q.token,q.seen,q.look),ack:q.ack}))})
 }else if(a.cmd==='start'&&host&&m.phase==='lobby'){m.phase='day';m.left=DAY_ONE}
 else if(a.cmd==='dusk'&&host&&m.phase==='day')night(m)
 else if(a.cmd==='dress'&&m.phase==='lobby'&&validLook(a.look)){
   p.look=a.look
   note(p,'내 캐릭터 변경 완료')
 }
 else if(a.cmd==='train'){
   if(!['lobby','day'].includes(m.phase)||p.revive)return note(p,'낮이나 대기실에서만 바꿀 수 있어요')
   const points=a.skills,limit=skillCap(m,p)
   if(!Array.isArray(points)||points.length!==skills.length||
      !points.every(n=>Number.isInteger(n)&&n>=0&&n<=3)||spent(points)>limit)
     return note(p,'특성 포인트를 다시 확인하세요')
   p.skills=[...points];p.earned=limit
   note(p,'내 특성 적용 완료')
 }
 else if(a.cmd==='forge')forge(m,p,a)
 else if(a.cmd==='weapon'&&[0,1,2].includes(a.weapon))p.weapon=a.weapon
 else if(['day','night'].includes(m.phase)&&!p.revive){
   if(a.cmd==='rescue'){
     const fallen=m.players.find(q=>q.id===a.player)
     if(!fallen||fallen===p||!fallen.revive||fallen.hp>0)return note(p,'이미 구조됐거나 대상이 없어요.')
     if(dist(p,fallen)>rescueRange)return note(p,'쓰러진 대원에게 더 가까이 가세요.')
     revivePlayer(m,fallen,p)
   }else if(a.cmd==='purchase')purchase(m,p,a)
   else if(a.cmd==='ping'){
     if(!Number.isFinite(a.x)||!Number.isFinite(a.y))return
     m.pings??=[]
     if(m.pings.some(sig=>sig.id===p.id&&m.clock-sig.t<1.5))return
     m.pings=m.pings.filter(sig=>sig.id!==p.id)
     m.pings.push({id:p.id,t:m.clock,x:Math.round(cap(a.x,-edgeX,edgeX)),y:Math.round(cap(a.y,-edgeY,edgeY))})
   }else if(a.cmd==='attack'){
     // A single press can arrive a little early on a jittery connection.
     // Keep its aim, never shorten the cooldown or synthesize new presses.
     if(p.queuedStrike||p.cool>(m.practice?1e-6:.10))return
     look(p,a.aimX,a.aimY)
     const shot={seq:a.seq,w:p.weapon,lv:gearLevel(m,p.weapon),mod:m.gearMods?.[p.weapon]||0,rank:p.skills?.[p.weapon]||0,dx:p.aimX??p.face,dy:p.aimY??0}
     if(p.cool>1e-6)p.queuedStrike=shot
     else startStrike(m,p,shot)
   }else if(a.cmd==='place')placeStructure(m,p,a)
   else if(Number.isInteger(a.site))use(m,p,a)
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
// Increase per-enemy pressure after the first dragon without adding more
// networked entities or setting a hard cutoff on survival.
const lateBonus=day=>Math.max(0,day-10)
function enemy(m,raider){
 let i=raider?m.total+m.bank.queue.length:m.count++,sides=nightly[Math.min(4,m.day-1)]
 let side=sides[(i+Math.floor(i/7))%sides.length],lane=(i+Math.floor(i/3))%3
 const type=raider?.type??waveType(m.day,i,m.total)
 const baseHP=[28,41,92,650,105,43,31,150,1050][type]+(m.day-1)*13
 const hp=Math.round(baseHP*(1+.21*(m.party-1))*(1+.16*lateBonus(m.day)))
 let pt=polar(side,(lane-1)*242+(i*41%105)-52,entry(side))
 m.enemies.push({...pt,raid:raider?.from,id:++m.serial,type,side,lane,hp,max:hp,cd:0,frost:0})
}
export function rollDrops(type,random=Math.random){
 if(!elite(type)||type===7&&random()>=.18)return []
 return Array.from({length:type===8?2:1},()=>1+Math.floor(random()*essences.length))
}
function hurt(m,e,n){
 if(e.hp<=0)return false
 e.hp=Math.max(0,e.hp-Math.round(n));e.flash=.12
 if(!e.hp){
   m.kills++
   earnGold(m,'kill',[1,2,4,10,5,4,3,7,22][e.type])
   // Every source of damage contributes, including thorns, fire and towers.
   if(m.kills%5===0){
     m.stock[0]+=2;m.stock[1]+=2
     if(m.kills%10===0)m.stock[2]++
     emit(m,'supply',anchor)
   }
   emit(m,'die',e)
   if(elite(e.type))for(const id of rollDrops(e.type)){
     m.essence??=emptyEssences()
     m.essence[id-1]++
     emit(m,'drop'+id,e)
   }
   return true
 }
 return false
}
// Towers alone select targets. Player weapons always use a locked unit vector.
function towerTarget(m,p,r){
 let target=null,best=r
 for(const e of m.enemies){
   const d=dist(e,p)
   if(!e.hp||d>r)continue
   if(!p.variant&&target&&(target.type>=6)!==(e.type>=6)){
     if(e.type>=6){best=d;target=e}
   }else if(d<=best){best=d;target=e}
 }
 return target
}
function chainTarget(m,first,groundOnly=false){
 let closest=null,best=72
 for(const e of m.enemies){
   if(!e.hp||e===first||groundOnly&&e.type>=6)continue
   const d=dist(first,e)
   if(d<=best){closest=e;best=d}
 }
 return closest
}
function inflictChill(e){
 e.chill=1.5
 e.frost=Math.max(e.frost||0,1.5)
}
// Chain and heal only once per swing/arrow, even for area weapons. Only
// direct hits can trigger the effect. Secondary damage never chains again.
function enchantedHit(m,source,mod,e,damage,deal,groundOnly=false){
 deal(e,mod===1&&elite(e.type)?damage*1.3:damage)
 if(mod===1&&elite(e.type))emit(m,'ember',e)
 if(mod===2&&e.hp)inflictChill(e)
 if(mod===3){
   const next=chainTarget(m,e,groundOnly)
   if(next){deal(next,damage*.45);emit(m,'arc',e,next)}
 }
 if(mod===4&&source.hp>0){
   const tower=source.kind==='tower',before=source.hp
   source.hp=Math.min(tower?source.max:100,before+(tower?14:6))
   if(source.hp>before)emit(m,'bloom',source)
 }
}
function volley(m,b,e,power){
 const lv=growth(b.lv),kind=b.variant
 emit(m,['tower','ice','fire'][kind||0],b,e,0,b)
 b.cd=model(b).delay
 const damage=(!kind?10+7*lv:kind===1?5+4*lv:9+6*lv)*power
 if(b.mod)enchantedHit(m,b,b.mod,e,damage,(victim,n)=>hurt(m,victim,n))
 else hurt(m,e,damage)
 if(!kind)return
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
 const weapon=weaponStats(s.w,s.lv,s.rank),age=m.clock-s.t
 if(age>1.25){delete p.strike;return}
 if(s.done||age<weapon.wind)return
 if(!s.released){
   record(m,p,'attacks');s.released=true;s.x=p.x;s.y=p.y
 }
 const deal=(e,n)=>{
   const hp=e.hp,killed=hurt(m,e,n)
   const row=record(m,p,'damage',hp-e.hp)
   if(killed){row.kills++;p.kills++}
 }
 let triggered=false
 const hit=e=>{
   const damage=weapon.damage*power
   if(s.mod&&(s.mod<=2||!triggered)){
     triggered=true
     enchantedHit(m,p,s.mod,e,damage,deal,s.w===0)
   }else deal(e,damage)
 }
 if(s.w===0){
   for(const e of m.enemies){
     const d=dist(s,e),dot=(e.x-s.x)*s.dx+(e.y-s.y)*s.dy
     if(e.hp&&e.type<6&&d<=weapon.range&&dot>=d*Math.cos(weapon.halfArc))hit(e)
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
   const radius=[11,12,15,21,16,12,13,18,26][e.type]+(s.w===2?3:0)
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
function hitDefense(m,e,obj,point){
 const core=m.build[0],player=obj.weapon!=null
 if(player&&obj.safeUntil>m.clock)return
 const baseDamage=[8,12,21,46,16,13,10,23,48][e.type]+m.day*2
 let dmg=Math.round(baseDamage*(1+.095*lateBonus(m.day)))
 if(player)dmg=Math.round(dmg*.64*(1-.1*(obj.skills?.[3]||0)))
 if(obj.kind==='wall'){
   if(e.type===4)dmg*=3
   if(obj.variant===1)dmg=Math.max(1,dmg-(3+2*obj.lv))
   if(obj.variant===2&&e.type!==5&&e.type!==8){
     emit(m,'thorn',obj,e);hurt(m,e,6+8*obj.lv)
   }
 }
 if(obj===core||obj.kind==='wall'){
   if(obj.mod===1){hurt(m,e,32);emit(m,'ember',e)}
   if(obj.mod===2&&e.hp)inflictChill(e)
   if(obj.mod===3){
     hurt(m,e,20)
     const next=chainTarget(m,e)
     if(next){hurt(m,next,20);emit(m,'arc',e,next)}
   }
   if(obj.mod===4)dmg=Math.max(1,dmg-12)
 }
 obj.hp=Math.max(0,obj.hp-dmg)
 emit(m,e.type===4?'smash':'hit',e,point,dmg,obj===core||obj.kind==='wall'?obj:null)
 if(player){obj.hit=.18;if(!obj.hp){obj.revive=respawnSeconds;delete obj.strike;delete obj.queuedStrike}}
 else if(!obj.hp){obj.lv=0;if(obj===core)m.phase='lost'}
}
function rangedTurn(m,e,dt){
 // Lock a point before firing. Moving out of the marked circle dodges it.
 if(e.aim){
   const a=e.aim
   a.left-=dt
   if(a.left>0)return true
   const hit=m.players.find(q=>q.hp>0&&dist(q,a)<=15)||
     m.pieces.find(b=>b.hp&&boxDistance(b,a)<5)||(dist(anchor,a)<26?m.build[0]:null)
   emit(m,'bolt',e,a)
   if(hit)hitDefense(m,e,hit,a)
   delete e.aim;e.cd=1.25
   return true
 }
 let point=null,best=116
 const consider=(target,d)=>{if(d<=best){best=d;point=target}}
 consider(anchor,dist(e,anchor))
 for(const q of m.players)if(q.hp>0)consider(q,dist(q,e))
 for(const b of m.pieces){
   if(!b.hp||Math.abs(e.x-b.x)>best+30||Math.abs(e.y-b.y)>best+30)continue
   const d=boxDistance(b,e)
   if(d>best)continue
   const [w,h]=size(b)
   consider({x:cap(e.x,b.x-w,b.x+w),y:cap(e.y,b.y-h,b.y+h)},d)
 }
 if(point&&!e.cd)e.aim={x:point.x,y:point.y,left:.72}
 return !!point
}
function dragonBreath(m,e,dt){
 if(!e.aim){
   if(dist(e,anchor)>108)return false
   if(!e.cd)e.aim={...anchor,left:1.4}
   return true
 }
 const a=e.aim
 a.left-=dt
 if(a.left>0)return true
 emit(m,'breath',e,a)
 for(const q of m.players)if(q.hp>0&&dist(q,a)<=46)hitDefense(m,e,q,q)
 for(const b of m.pieces)if(b.hp>0&&boxDistance(b,a)<=46)hitDefense(m,e,b,b)
 hitDefense(m,e,m.build[0],anchor)
 delete e.aim;e.cd=2.1
 return true
}
function enemyTurn(m,e,dt,pace){
 if(e.type===8&&dragonBreath(m,e,dt))return
 if(e.type===5&&rangedTurn(m,e,dt))return
 const flyer=e.type>=6,breaker=e.type===4
 let target=anchor,obj=m.build[0],blocked=dist(e,anchor)<=26
 if(e.type===7&&!blocked){
   let best=120
   for(const b of m.pieces)if(b.hp&&b.kind==='tower'&&dist(e,b)<best){
     best=dist(e,b);target=obj=b;blocked=best<=22
   }
 }
 if(!flyer){
   let nearest=86
   for(const b of m.pieces){
     const reach=breaker&&b.kind==='wall'?116:45
     if(!b.hp||Math.abs(b.x-e.x)>reach||Math.abs(b.y-e.y)>reach)continue
     const d=boxDistance(b,e)
     if(d<=(e.type===3?15:10)){target=obj=b;blocked=true;break}
     if(breaker&&b.kind==='wall'&&d<nearest&&!blocked){nearest=d;target=obj=b}
   }
   // A defender can hold ground enemies back, except a breaker already at a wall.
   if(!(breaker&&blocked&&obj.kind==='wall')){
     const guard=m.players.find(p=>p.hp>0&&dist(e,p)<17)
     if(guard){obj=target=guard;blocked=true}
   }
 }
 if(!blocked){
   const f=Math.min(1,dt*pace/Math.max(.001,dist(e,target)))
   e.x+=(target.x-e.x)*f;e.y+=(target.y-e.y)*f
 }else if(!e.cd){
   e.cd=e.type===3?1.5:breaker?1.4:1.1
   hitDefense(m,e,obj,target)
 }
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
 // Every tenth night, clear the main wave before the dragon lands.
 const waitForBoss=m.day%10===0&&m.count===m.total-1&&(m.enemies.length||m.bank?.queue.length)
 if(inNight&&m.count<m.total&&!waitForBoss){
   m.delay-=dt
   if(m.delay<=0){enemy(m);m.delay=Math.max(.32,.96-.085*m.day-.08*(m.party-1))}
 }
 if(inNight&&m.bank?.queue.length){
   m.raidWait=(m.raidWait||0)-dt
   if(m.raidWait<=0){enemy(m,m.bank.queue.shift());m.raidWait=m.practice?.65:Math.max(.48,2.3-.28*(m.day-3))}
 }
 const power=corePower(m.build[0].lv)
 for(let p of m.players){
   if(p.revive>0){
     delete p.strike;delete p.queuedStrike
     p.revive-=dt
     if(p.revive<=1e-7)revivePlayer(m,p,null)
     continue
   }
   p.cool=Math.max(0,p.cool-dt);p.hit=Math.max(0,p.hit-dt)
   let {x=0,y=0,goal}=p.input
   if(!p.input.tracked)walk(p,x,y,dt,goal)
   if(m.phase!=='night')p.hp=Math.min(100,p.hp+dt*4)
   progressStrike(m,p,power)
   if(p.queuedStrike&&p.cool<=1e-6){
     startStrike(m,p,p.queuedStrike)
     delete p.queuedStrike
   }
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
   const cdStep=e.chill>0?dt*(e.type===3||e.type===8?.88:.75):dt
   if(e.chill)e.chill=Math.max(0,e.chill-dt)
   e.cd=Math.max(0,e.cd-cdStep);e.flash=Math.max(0,(e.flash||0)-dt)
   enemyTurn(m,e,dt,pace)
   if(m.phase==='lost')return
 }
 m.pieces=m.pieces.filter(b=>b.hp>0)
 m.enemies=m.enemies.filter(e=>e.hp)
 if(m.count===m.total&&!m.enemies.length&&!m.bank?.queue.length){
   if(m.bank){earnGold(m,'dawn',8);Object.assign(m.bank,{harvestCount:0,huntCount:0,sent:0,received:0,sentCost:0,receivedCost:0})}
   m.shop=null;m.phase='day';m.day++;m.left=DAY_LATER
   for(let p of m.players){p.earned=skillCap(m,p);if(!p.revive)p.hp=100}
   m.stock[0]+=3;m.stock[1]+=2
 }
}
export function advance(m,elapsed){
 let n=Math.ceil(elapsed/.05)
 for(let i=0;i<n&&!['won','lost'].includes(m.phase);i++)step(m,elapsed/n)
}

// Solo runs use the same automatic day timer as shared rooms.
export function newPractice(name,look){
 const m=empty()
 m.practice=true;m.bank.gold=30
 m.players.push({...hero(0,name,'',0,look),online:true})
 command(m,m.players[0],{cmd:'start',seq:1})
 return m
}
