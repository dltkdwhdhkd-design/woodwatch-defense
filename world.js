export const maxTeams=8
export const reconnectWindow=120000
export const rescueRange=40
// Preserve existing seats in older rooms until the teacher ends that class.
export const legacyTeams=12
export const dist=(a,b={x:0,y:0})=>Math.hypot(a.x-b.x,a.y-b.y)
export const cap=(n,min,max)=>Math.min(max,Math.max(min,n))
export const sides=['북','동','남','서']
export const items=['목재','돌','수정']
export const weapons=['장검','활','불꽃 지팡이']
export const skills=[
 {name:'검술',icon:'sword',text:'장검 피해 +15%'},
 {name:'궁술',icon:'bow',text:'활 피해 +12%'},
 {name:'마법',icon:'wand',text:'폭발 반경 +6, 피해 +8%'},
 {name:'생존',icon:'heart',text:'받는 피해 −10%'},
 {name:'정비',icon:'wall1',text:'수리량 +35'},
 {name:'채집',icon:'wood',text:'일반 채집량 +1'}
]
export const emptySkills=()=>skills.map(()=>0)
export const spent=spec=>spec?.reduce((a,b)=>a+b,0)??0
// Keep already earned points when the teacher moves a player to an earlier wave.
export const skillCap=(m,p)=>Math.min(12,Math.max(2*m.day+1,p.earned||3))
export const gearLevel=(m,w)=>m.gear?.[w]??1
export const maxLevel=5
export const forgeCost=(w,lv)=>[
 [[7,5,1],[13,9,2],[19,14,4],[25,18,6]],
 [[9,3,1],[16,6,2],[23,10,4],[30,14,6]],
 [[6,4,2],[11,7,3],[16,11,5],[21,15,7]]
][w]?.[lv-1]
// One-based IDs keep an unbound item distinct from every essence.
export const essences=[
 {name:'화염핵',color:'#ff9569',attack:'오크 왕·와이번·드래곤에게 피해 +30%',guard:'공격한 적에게 32 피해'},
 {name:'서리꽃',color:'#81e5ff',attack:'1.5초간 적의 이동과 공격을 늦춤',guard:'공격한 적을 1.5초간 둔화'},
 {name:'천둥석',color:'#ffe173',attack:'주변 적 하나에 피해 45% 전이',guard:'공격한 적과 주변 적 하나에 각각 20 피해'},
 {name:'생명씨앗',color:'#92ee95',attack:'명중 시 내 체력 6 회복',tower:'명중 시 이 탑의 체력 14 회복',guard:'공격마다 받는 피해 12 감소'}
]
export const essenceOf=id=>essences[id-1]
export const emptyEssences=()=>essences.map(()=>0)
export const elite=type=>type===3||type===7||type===8
export const corePower=lv=>1+.22*Math.min(3,lv-1)+.06*Math.max(0,lv-4)
export const hats=['기사 투구','마법사 모자','숲의 후드','여우 가면','날개 투구']
export const armors=['은빛','황금','흑철','장미']
export const dyes=['하늘','진홍','비취','보라','호박','분홍']
export const lookCount=hats.length*armors.length*dyes.length
export const validLook=n=>Number.isInteger(n)&&n>=0&&n<lookCount
export const colors=['#62cfff','#ff7475','#75eb84','#e1a0ff']
export const costs=['나무','돌','수정']
export const nightly=[[0,1],[2,3],[0,2,1],[3,1,2],[0,1,2,3]]
export function polar(side,along,away){
  return [{x:along,y:-away},{x:away,y:along},{x:-along,y:away},{x:-away,y:-along}][side]
}
export const anchor={x:0,y:15}
export const sites=[{kind:'core',x:0,y:15}]
const groups=[
 [[-147,-10],[-209,54],[-134,146],[28,189],[166,45],[216,-81],[82,-164],[-105,-145],[-256,-111],[284,134],[-309,108],[-35,-233],[352,32],[-180,235],[185,213],[175,-235]],
 [[-154,-79],[-71,155],[142,112],[141,-69],[26,-143],[-234,-16],[230,0],[44,243],[-201,-189],[82,-244],[268,-173],[-309,188]],
 [[-173,98],[178,-139],[78,170],[-66,-175],[277,70],[-264,-59],[-136,228],[240,232]],
 [[-247,146],[307,-64],[19,-246],[122,251],[-315,-181]]
]
groups.forEach((group,i)=>group.forEach(([x,y])=>sites.push({kind:'node',x,y,item:i})))
// Append outlying nodes so old resource IDs survive an update. Watchtowers
// and player weapons retain their original scale on the expanded map.
export const edgeX=750,edgeY=552
export const terrainWidth=1920,terrainHeight=1536
export const entry=side=>side%2?edgeX+12:edgeY+16
export const enemySpeed=(e,day)=>([34,44,25,22,26,32,57,42,21][e.type]+day*1.8)*(dist(e)>270?2.65:1.14)*slowFactor(e)
for(const x of [-1,1])for(const y of [-1,1]){
 const sector=(x+1)+(y+1)/2
 const nodes=[[68,362],[196,329],[338,365],[465,315],[617,393],[690,265],[531,182],
   [418,96],[659,76],[307,488],[476,456],[139,476],[715,502],[583,503],[574,44],[385,221]]
 nodes.forEach(([a,b],i)=>sites.push({kind:'node',x:x*(a+sector*6),y:y*(b-sector*8),
   item:i===4||i===11?3:[0,1,0,2,1,2,0][(i+sector)%7],outer:true}))
}
export const templates=()=>sites.map(s=>s.kind==='node'?{ready:0}:{lv:1,hp:600,max:600})
export const bagSize=p=>p.bag.reduce((a,b)=>a+b,0)
export const enough=(stock,price)=>price.every((c,i)=>c<=stock[i])
// The first model is also the default for structures saved before variants.
export const defenses={
 wall:[
   {name:'나무벽',cost:[3,1,0],hp:150,gain:155,tip:'저비용 · 150 HP'},
   {name:'돌벽',cost:[2,6,0],hp:360,gain:210,tip:'피해 5 감소'},
   {name:'가시나무벽',cost:[6,2,0],hp:190,gain:120,tip:'반격 14 피해'}
 ],
 tower:[
   {name:'화살탑',cost:[8,4,1],hp:170,gain:50,range:136,delay:.72,tip:'빠른 단일 공격'},
   {name:'서리 화살탑',cost:[7,5,1],hp:150,gain:50,range:124,delay:1.3,tip:'주변 45% 둔화'},
   {name:'불화살탑',cost:[11,4,2],hp:150,gain:50,range:116,delay:1.45,tip:'주변 2초 화상'}
 ]
}
export const model=s=>defenses[s.kind][s.variant??0]
// Smaller gains after level three leave room for the level five ability.
export const growth=lv=>Math.min(lv,3)+.4*Math.max(0,lv-3)
export const durability=(s,lv)=>Math.round(model(s).hp+model(s).gain*(growth(lv)-1))
export const towerRange=s=>model(s).range+12*(growth(s.lv||1)-1)
export const slowFactor=e=>e.chill>0?(e.type===3||e.type===8?.7:.4):e.frost>0?(e.type===3||e.type===8?.78:.55):1
export const title={wall:'방벽',tower:'화살탑'}
export const SPEED=150
export const shopId=999
export const nightShop=m=>m.phase==='night'&&m.day>=5?m.shop:null
export const siteAt=(m,i)=>i===shopId?nightShop(m):sites[i]||m.pieces.find(s=>s.id===i)
export const shopChance=.4
// A match seed and night number select the same opening and candidate plots
// across teams. Only conflicting buildings can force a different location.
export function rollShop(m){
 if(m.day<5)return null
 let state=(m.shopSeed??Math.floor(Math.random()*4294967296))^Math.imul(m.day,0x9e3779b1)
 function roll(){
   state=(state+0x6d2b79f5)|0
   let x=Math.imul(state^(state>>>15),state|1)
   x^=x+Math.imul(x^(x>>>7),x|61)
   return ((x^(x>>>14))>>>0)/4294967296
 }
 return roll()<shopChance?locateShop(m,roll):null
}
// Roll once when the server opens the shop. All clients use this snapshot.
export function locateShop(m,random=Math.random){
 const clear=spot=>sites.every(s=>dist(s,spot)>48)&&m.pieces.every(s=>boxDistance(s,spot)>36)
 const point=(x,y)=>({x:Math.round(x),y:Math.round(y),kind:'shop',id:shopId})
 for(let i=0;i<48;i++){
   const spot=point((random()*2-1)*(edgeX-48),(random()*2-1)*(edgeY-60))
   if(dist(spot)>=220&&dist(spot)<=710&&clear(spot))return spot
 }
 // Search the remaining map if a team fills the sampled area with walls.
 for(let y=60-edgeY;y<=edgeY-60;y+=40)for(let x=48-edgeX;x<=edgeX-48;x+=40){
   const spot=point(x,y)
   if(dist(spot)>=160&&clear(spot))return spot
 }
 // Friendly pieces are walkable even if every free plot is covered.
 return point(0,114)
}
export const size=s=>s.kind==='wall'?(s.side?[5,30]:[30,5]):s.kind==='tower'?[11,10]:[33,26]
export const boxDistance=(s,p)=>{
 const [w,h]=size(s)
 return Math.hypot(Math.max(0,Math.abs(s.x-p.x)-w),Math.max(0,Math.abs(s.y-p.y)-h))
}
export function within(s,p){
 if(s.kind==='shop')return dist(s,p)<=42
 if(s.kind==='node')return dist(s,p)<=43
 if(s.kind==='core')return boxDistance({kind:'core',x:0,y:0},p)<=23
 return boxDistance(s,p)<=28
}
// Rendering and validation use the same world coordinates. No fixed pads.
export function buildError(m,s,ignore=0){
 if(!s||!['wall','tower'].includes(s.kind)||![0,1].includes(s.side)||![s.x,s.y].every(Number.isInteger))return '위치를 선택하세요'
 if(s.variant!==undefined&&(!Number.isInteger(s.variant)||!model(s)))return '종류를 다시 선택하세요'
 const [x,y]=size(s)
 if(Math.abs(s.x)+x>edgeX||Math.abs(s.y)+y>edgeY)return '지도 안에 설치하세요'
 if(Math.abs(s.x)<x+36&&Math.abs(s.y)<y+27)return '중앙 성과 겹쳐요'
 if(nightShop(m)&&boxDistance(s,m.shop)<27)return '야간 상점과 겹쳐요'
 if(sites.some(q=>q.kind==='node'&&boxDistance(s,q)<11))return '채집 장소와 겹쳐요'
 for(const b of m.pieces){
   if(ignore&&b.id===ignore)continue
   const [u,v]=size(b)
   if(Math.abs(s.x-b.x)<x+u&&Math.abs(s.y-b.y)<y+v)return '다른 시설과 겹쳐요'
 }
 if(m.enemies.some(e=>e.hp>0&&boxDistance(s,e)<10))return '적이 지나가는 중이에요'
 return ''
}
export function placement(m,kind,side,x,y,variant=0){
 const s={kind,variant,side:kind==='wall'?side:0,x:Math.round(x),y:Math.round(y)}
 if(kind==='wall'){
  // Soft snapping only near existing ends. Empty ground remains continuous.
  let gap=10,closest
  for(const w of m.pieces)if(w.kind==='wall'){
   for(let sign of [-1,1]){
    let point={...w}
    if(w.side===s.side)point[s.side?'y':'x']+=60*sign
    else{
      point[s.side?'y':'x']+=35*sign
      point[s.side?'x':'y']+=25*Math.sign(s[s.side?'x':'y']-w[s.side?'x':'y'])
    }
    let d=dist(s,point)
    if(d<gap){gap=d;closest=point}
   }
  }
  if(closest){s.x=closest.x;s.y=closest.y}
 }
 return s
}
export function near(m,p,at=p,r=37){
 let best=-1,d=r
 const shop=nightShop(m)
 if(shop&&(dist(shop,at)<r||at!==p&&Math.abs(at.x-shop.x)<26&&at.y<shop.y&&at.y>shop.y-47))return shopId
 sites.forEach((s,i)=>{
   if(s.kind==='node'&&m.build[i].ready>m.clock)return
   let n=dist(s,at)
   if(s.kind==='core')n=Math.min(n,dist({x:0,y:-9},at))
   if(n<d){d=n;best=i}
 })
 for(const s of m.pieces){
   let n=boxDistance(s,at)
   if(at!==p&&s.kind==='tower'&&Math.abs(at.x-s.x)<12&&at.y<s.y&&at.y>s.y-48)n=0
   if(n<Math.min(d,28)){d=n;best=s.id}
 }
 return best
}
export const upgrade=(kind,l)=>kind==='wall'?[3*l,4*l,l-1]:[6*l,4*l,2*l]
export function refund(s){
 const c=[...model(s).cost]
 for(let l=1;l<s.lv;l++)upgrade(s.kind,l).forEach((n,i)=>c[i]+=n)
 return c.map(n=>Math.floor(n*s.hp/s.max))
}
export function options(m,p,i){
 const s=siteAt(m,i)
 if(!s)return []
 const b=m.build[i]||s,l=b.lv,out=[]
 const add=(name,cost,cmd)=>out.push({name,cost,cmd})
 if(s.kind==='shop'){
   add('야간 상점',[],'visit')
 }else if(s.kind==='node'){
   add(s.item===3?'보급 상자 열기':items[s.item]+' 채집',[], 'take')
 }else if(s.kind==='core'){
   if(bagSize(p))add('창고에 보관',[],'store')
   if(l<maxLevel)add(l===4?'기지 Lv.5 ◆':'기지 강화',[7+4*l,5+3*l,2*l],'improve')
   if(b.hp<b.max)add('기지 수리',[3,2,0],'mend')
 }else{
   if(l<maxLevel)add(model(s).name+(l===4?' Lv.5 ◆':' 강화'),upgrade(s.kind,l),'improve')
   if(b.hp<b.max)add('수리',[2,1,0],'mend')
   if(m.phase==='day')add('철거',[],'remove')
 }
 return out
}
export function walk(p,dx,dy,dt,goal){
 let f=SPEED*dt/Math.max(1,Math.hypot(dx,dy))
 if(goal){
   const d=dist(p,goal)
   f=Math.min(SPEED*dt,Math.max(0,d-(goal.site==null?0:13)))/Math.max(d,.001)
   dx=goal.x-p.x;dy=goal.y-p.y
 }
 if(dx*f)p.face=Math.sign(dx)
 p.x=cap(p.x+dx*f,-edgeX,edgeX);p.y=cap(p.y+dy*f,-edgeY,edgeY)
}
