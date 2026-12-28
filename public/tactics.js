import {nightShop,colors,cap,nightly,sides,sites,polar,items,towerRange,terrainWidth,terrainHeight,entry} from './world.js'
import {monsters,specialty} from './economy.js'
import {symbol} from './art.js'

const W=1680,H=1260
const terrain=new Image()
terrain.src='terrain.webp?v=11'
const markers=['wood','rock','gem','chest','wallBuild','towerBuild','crest','tower1','tower2','coin'].map(key=>{
 const icon=document.createElement('span')
 icon.innerHTML=symbol(key,18)
 return icon.firstChild
})
function chart(canvas,m,me,t,full){
 const g=canvas.getContext('2d')
 g.save();g.scale(canvas.width/W,canvas.height/H);g.translate(W/2,H/2)
 g.fillStyle='#1a3440';g.fillRect(-W/2,-H/2,W,H)
 if(terrain.naturalWidth)g.drawImage(terrain,(terrainWidth-W)/2,(terrainHeight-H)/2,W,H,-W/2,-H/2,W,H)
 g.fillStyle=full?'#0a263a82':'#0a233cac';g.fillRect(-W/2,-H/2,W,H)
 const circle=(x,y,r,color,fill=false,line=3)=>{
   g.beginPath();g.arc(x,y,r,0,2*Math.PI)
   if(fill){g.fillStyle=color;g.fill()}
   else{g.lineWidth=line;g.strokeStyle=color;g.stroke()}
 }
 const icon=(i,x,y,size)=>{
   if(!markers[i].naturalWidth)return
   g.drawImage(markers[i],x-size/2,y-size/2,size,size)
 }
 if(full){
   g.strokeStyle='#ddf5c027';g.lineWidth=1.5
   for(let i=-3;i<=3;i++)g.strokeRect(i*200-100,-620,200,1240)
   for(let i=-2;i<=2;i++)g.strokeRect(-820,i*200-100,1640,200)
   g.imageSmoothingEnabled=false
   sites.forEach((s,i)=>{
     if(i&&m.build[i].ready<=m.clock){
       circle(s.x,s.y,29,'#0c202bac',true)
       icon(s.item,s.x,s.y,53)
     }
   })
 }
 if(m.phase==='day'){
   const wave=nightly[Math.min(m.day-1,4)]
   for(const side of wave){
     const point=polar(side,0,entry(side))
     g.save();g.translate(point.x,point.y);g.rotate(side*Math.PI/2);g.scale(1.7,1.7)
     g.lineJoin='round'
     g.strokeStyle=m.left<=6?'#ff704f':'#ffdd6c';g.lineWidth=full?9:15
     for(const y of [-12,12]){
       g.beginPath();g.moveTo(-27,y-12);g.lineTo(0,y+5);g.lineTo(27,y-12);g.stroke()
     }
     g.restore()
   }
 }
 for(const b of m.pieces){
   if(b.kind==='tower'){
     if(full)circle(b.x,b.y,towerRange(b),['#ffe98e91','#a6f7ff91','#ff996b91'][b.variant||0],false,2)
     circle(b.x,b.y,full?23:19,'#122d46',true)
     if(full)icon(b.variant?6+b.variant:5,b.x,b.y,52)
     else circle(b.x,b.y,14,['#ffdf78','#73e6fc','#ff7830'][b.variant||0],true)
   }else{
     const w=b.side?12:60,h=b.side?60:12
     g.fillStyle='#241d32';g.fillRect(b.x-w/2-3,b.y-h/2-3,w+6,h+6)
     g.fillStyle=b.hp<b.max*.4?'#ff6654':['#f5bd74','#d7dce6','#a8d555'][b.variant||0];g.fillRect(b.x-w/2,b.y-h/2,w,h)
   }
 }
 const core=m.build[0]
 circle(0,0,full?36:33,core.hp/core.max<.35?'#ff6243':'#ffe070',true)
 circle(0,0,full?30:23,'#172339',true)
 if(full)icon(6,0,0,61)
 for(const e of m.enemies){
   const r=(full?11:17)+(e.type===8?12:e.type===3?6:0)
   circle(e.x,e.y,r+3,e.raid?'#ffdb42':'#561832',true)
   circle(e.x,e.y,r,({4:'#ff9c3a',5:'#ffe272',6:'#ef86ff',7:'#5bf6ee',8:'#ff592f'})[e.type]||'#ff4d57',true)
   if(full&&e.type>=4){
     g.fillStyle='#fff';g.font='bold 22px Pixel';g.textAlign='center'
     g.fillText(['망','궁','비','익','용'][e.type-4],e.x,e.y-18)
   }
 }
 for(const p of m.players){
   const r=full?16:26
   circle(p.x,p.y,r+4,'#08132a',true)
   circle(p.x,p.y,r,p.revive?'#858991':colors[p.id],true)
   if(p.revive){
     const k=full?16:32
     g.fillStyle='#9bffc4';g.fillRect(p.x-k,p.y-k/3,k*2,k*2/3);g.fillRect(p.x-k/3,p.y-k,k*2/3,k*2)
   }
   if(p.id===me.id)circle(p.x,p.y,r+7,'#ffffff',false,full?3:6)
 }
 const shop=nightShop(m)
 if(shop){
   const {x,y}=shop
   circle(x,y,full?42:61,'#ffe776',false,full?5:9)
   circle(x,y,full?38:54,'#38253a',true)
   icon(9,x,y,full?60:92)
   if(full){g.font='bold 25px Pixel';g.textAlign='center';g.fillStyle='#ffe481';g.fillText('야간 상점',x,y-52)}
 }
 for(const sig of m.pings||[]){
   circle(sig.x,sig.y,25+10*Math.sin(t*6),colors[sig.id],false,full?5:10)
   circle(sig.x,sig.y,11,'#fff',true)
 }
 if(!full){
   g.strokeStyle='#ffffff8f';g.lineWidth=4
   const scale=Math.max(innerWidth/1000,innerHeight/900,cap(Math.min(innerWidth/479,innerHeight/333),1.35,3.4))
   const w=innerWidth/scale,h=innerHeight/scale
   g.strokeRect(me.x-w/2,me.y-h/2,w,h)
 }
 g.restore()
}
export function tactics({panel,modal,game,send,toast,visit}){
 const $=id=>document.getElementById(id)
 let last=-1
 function open(){
   const {m}=game()
   if(!m||!['day','night'].includes(m.phase))return
   if(modal.open){if($('mapBoard'))modal.close();return}
   const legend=items.concat('보급 상자').map((v,i)=>'<span>'+symbol(['wood','rock','gem','chest'][i],22)+v+'</span>').join('')
   panel('전술 지도','<div id="mapLine"></div><canvas id="mapBoard" width="840" height="630" aria-label="전술 지도에서 지원 요청할 위치 선택"></canvas>'+
     '<button id="toShop" class="gold wide" hidden>'+symbol('coin',22)+' 야간 상점으로 이동</button>'+
     '<div id="mapKey">'+legend+'<span><i></i>적</span><span>망 파괴병 · 궁 해골 궁수 · 비 밤박쥐 · 익 와이번 · 용 드래곤</span></div>'+
     '<div class="mapNote">'+(m.practice?'지도를 누르면 6초간 위치를 표시해요.':'지도를 누르면 조원에게 6초간 지원 신호를 보냅니다.')+'</div>')
   const board=$('mapBoard')
   $('toShop').onclick=visit
   board.onclick=e=>{
     const {m,me}=game()
     if(!m||me.revive||!['day','night'].includes(m.phase))return
     const rect=board.getBoundingClientRect()
     const x=Math.round((e.clientX-rect.left)/rect.width*W-W/2)
     const y=Math.round((e.clientY-rect.top)/rect.height*H-H/2)
     const shop=nightShop(m)
     if(shop&&Math.hypot(x-shop.x,y-shop.y)<58)return visit()
     if(m.pings?.some(p=>p.id===me.id&&m.clock-p.t<1.5)){
       $('mapLine').textContent='잠시 뒤에 다시 신호를 보낼 수 있어요'
       board.hint=performance.now()+900
       return
     }
     modal.close();send('ping',{x,y})
     toast(m.practice?'위치를 표시했어요':'조원에게 지원을 요청했어요',1300)
   }
   last=-1;refresh(performance.now())
 }
 function refresh(now){
   const {m,me}=game()
   if(!m||now-last<100)return
   last=now
   const board=modal.open&&$('mapBoard')
   if(board){
     $('toShop').hidden=!nightShop(m)||!!me.revive
     chart(board,m,me,now/1000,true)
     const dirs=nightly[Math.min(4,m.day-1)].map(i=>sides[i]).join(' · ')
     const summary=m.phase==='day'?'주력 '+monsters[specialty(m.day)]+' · '+dirs+'　'+Math.ceil(m.left)+'초 전':'전장에 있는 적 '+m.enemies.length+'마리'
     const line=$('mapLine')
     if(!(board.hint>now)&&line.textContent!==summary)line.textContent=summary
   }else if(!$('radar').hidden&&$('miniMap').clientWidth)chart($('miniMap'),m,me,now/1000,false)
 }
 $('radar').onclick=open
 return {open,refresh}
}
