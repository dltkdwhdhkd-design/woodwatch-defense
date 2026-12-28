import {items} from './world.js'
import {monsters,counters,fares,values,raidLimit,raidCap,eliteCap,raidIssue,unlockDay,playing,standings,marketCard,deal,duration} from './economy.js'

export function showArena({game,modal,panel,request,randomKey,symbol,redraw,back}){
 const $=id=>document.getElementById(id)
 const solo=game.practice,over=!playing(game)
 let tab=over?'score':'trade',busy=false,snapshot,which=0,target=0,qty=1,unit=2,grade=0,count=1
 const coin=n=>'<span class="cash">'+symbol('coin',21)+n+'</span>'
 const icon=i=>symbol(['wood','rock','gem'][i],25)
 const tabs=[['trade',solo?'상점 연습':'물자 거래'],['raid',solo?'습격 연습':'몬스터 파견'],['score','생존 순위']]
 panel(solo?'혼자 연습 · 상점':over?'생존 순위':game.team+'조 · 교역소',
   '<section id="arena"><div class="row" id="wallet"></div>'+
   (over?'':'<nav>'+tabs.filter(([k])=>!solo||k!=='score').map(([k,v])=>'<button data-tab="'+k+'">'+v+'</button>').join('')+'</nav>')+
   '<div id="arenaNote" role="status">불러오는 중…</div><div id="products"></div>'+
   '<div class="row arenaBottom"><button id="refreshMarket" class="mini">새로고침</button><button id="backMarket" class="plain">'+(over?'결과로 돌아가기':'게임으로')+'</button></div></section>',over)
 const root=$('arena')
 const current=()=>modal.open&&$('arena')===root
 const pick=(v,label,selected)=>'<option value="'+v+'" '+(v===selected?'selected':'')+'>'+label+'</option>'
 const num=(id,v,max,label)=>'<label>'+label+'<input type="number" inputmode="numeric" id="'+id+'" value="'+v+'" min="1" max="'+max+'"></label>'
 function trade(me){
   const offers=snapshot.teams.filter(t=>playing(t)&&t.id!==game.team&&t.offer)
   let out=solo?'<p>연습 상점과 자유롭게 사고팔 수 있어요. 금화와 물자는 이번 연습에서만 사용합니다.</p>':
     '<p>등록한 물자는 창고에서 빠져요. 다른 조가 한 묶음을 사면 금화가 들어옵니다.</p>'
   if(me.offer){
     const f=me.offer
     out+='<div class="offer">'+icon(f.item)+'판매 중 · '+items[f.item]+' '+f.n+'개 '+coin(f.n*f.unit)+'<button class="mini" data-order="cancel">판매 취소</button></div>'
   }else{
     out+='<div class="tradeForm"><label>물자<select id="itemPick">'+items.map((s,i)=>pick(i,s,which)).join('')+'</select></label>'+num('qty',qty,20,'수량')+
       (solo?'':num('unit',unit,99,'개당 금화'))+'</div><div class="row bill"><b id="quote"></b>'+
       (solo?'<button class="blue" data-order="sell">판매</button><button class="gold" data-order="buy">구매</button>':'<button class="gold" data-order="list">판매 등록</button>')+'</div>'
   }
   if(!solo)out+='<h3>다른 조의 판매 물자</h3>'+(offers.map(g=>{
     const f=g.offer
     return '<div class="offer">'+icon(f.item)+g.id+'조 · '+items[f.item]+' '+f.n+'개 '+coin(f.n*f.unit)+'<button class="blue" data-order="buy" data-to="'+g.id+'" '+(snapshot.gold<f.n*f.unit?'disabled':'')+'>구매</button></div>'
   }).join('')||'<p>아직 판매 중인 물자가 없어요.</p>')
   return out
 }
 function raid(me){
   const opponents=snapshot.teams.filter(t=>playing(t)&&t.id!==game.team)
   if(!solo&&!opponents.some(g=>g.id===target))target=opponents[0]?.id||0
   const dest=solo?me:opponents.find(t=>t.id===target)
   const out=solo?raidLimit:raidCap(me.day),incoming=solo?raidLimit:raidCap(dest?.day||1)
   const info=solo?'내 기지에 몬스터를 불러 방어를 연습하세요.':me.day===1||dest?.day===1?
     '첫날 보호 중 · 양쪽이 모두 2일차가 되면 슬라임부터 보낼 수 있어요.':
     '낮에 보내면 그날 밤, 밤에 보내면 바로 합류해요. 받는 한도는 모든 공격 조가 공유해요.'
   return '<p>'+info+'</p>'+
     (solo?'':opponents.length?'<label>상대 조<select id="opponent">'+opponents.map(g=>pick(g.id,g.id+'조 · '+g.day+'일차 · 기지 '+g.hp+'/'+g.max,g.id===target)).join('')+'</select></label>':'<p class="warn">상대할 다른 조가 아직 시작하지 않았어요.</p>')+
     '<div class="grades">'+monsters.map((s,i)=>{
       const lock=!solo&&Math.min(me.day,dest?.day??me.day)<unlockDay[i]
       return '<button class="'+(grade===i?'chosen':'')+'" data-grade="'+i+'" '+(lock?'disabled':'')+'>'+symbol('unit'+i,36)+'<span>'+s+'</span>'+(lock?'<small>'+unlockDay[i]+'일차</small>':coin(fares[i]))+'</button>'
     }).join('')+'</div>'+
     '<div class="raidHint">'+counters[grade]+'</div>'+
     '<div class="tradeForm raidForm">'+num('raidQty',count,5,'수량 1~5')+'<b id="quote"></b><button data-order="raid" class="gold">'+(solo?'소환':target?target+'조에 파견':'파견')+'</button></div><p>오늘 보낸 수 '+snapshot.sent+'/'+out+(dest?' · 남은 수신 한도 '+Math.max(0,incoming-dest.received)+'마리':'')+'</p>'+
     (!solo&&dest&&incoming>=4?'<p>상대 조가 더 받을 수 있는 오크·특수 적은 합계 '+Math.max(0,eliteCap(dest.day)-dest.eliteReceived)+'마리예요. 오크 왕은 하루 한 마리까지 가능해요.</p>':'')
 }
 function score(){
   const rows=standings(snapshot.teams)
   const playingNow=rows.some(playing)
   return '<p>'+(playingNow?'진행 중 · ':'최종 결과 · ')+'각 조가 시작한 순간부터 기지가 함락될 때까지의 시간으로 순위를 정합니다. 같은 초는 공동 순위입니다.</p>'+
     rows.map(g=>'<div class="scoreRow '+(g.id===game.team?'myTeam':'')+'"><b>'+g.rank+'위</b><strong>'+g.id+'조</strong><span>'+g.day+'일차 '+(playing(g)?g.phase==='day'?'낮':'밤':'종료')+'</span><b>'+duration(g.time)+'</b></div>').join('')
 }
 function quote(){
   const tag=$('quote')
   if(!tag)return
   const amount=tab==='raid'?count*fares[grade]:qty*(solo?values[which]:unit)
   const valid=x=>Number.isInteger(x)&&x>0
   const ok=tab==='raid'?valid(count)&&count<=5:valid(qty)&&qty<=20&&(solo||valid(unit)&&unit<=99)
   tag.innerHTML=ok?'총 '+coin(amount):'수량 확인'
   const dest=snapshot.teams.find(g=>g.id===(solo?game.team:target))
   const issue=tab!=='raid'?'':solo?(snapshot.sent+count>raidLimit?'오늘의 소환 한도를 넘어요.':''):
     raidIssue(snapshot.teams.find(g=>g.id===game.team),dest,grade,count)
   $('purchaseIssue').textContent=!ok?'수량 또는 가격을 확인하세요.':tab==='raid'?
     issue||(!dest?'':snapshot.gold<amount?'금화가 '+(amount-snapshot.gold)+'개 부족해요.':
     '')
     :snapshot.stock[which]<qty?'창고에 판매할 물자가 부족해요.':solo&&snapshot.gold<amount?'구매할 금화가 부족해요.':''
   root.querySelectorAll('.bill button,.raidForm button').forEach(b=>{
     const kind=b.dataset.order
     b.disabled=busy||!ok||(kind==='raid'?(!dest||snapshot.gold<amount||!!issue):kind==='buy'?snapshot.gold<amount:snapshot.stock[which]<qty)
   })
 }
 function paint(){
   if(!current()||!snapshot)return
   const me=snapshot.teams.find(g=>g.id===game.team)
   if(!me)return
   $('wallet').innerHTML=coin(snapshot.gold)+snapshot.stock.map((v,i)=>'<span>'+icon(i)+v+'</span>').join('')
   root.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('chosen',b.dataset.tab===tab))
   $('products').innerHTML=tab==='score'?score():tab==='trade'?trade(me):raid(me)
   $('refreshMarket').hidden=!!solo
   if($('quote'))$('products').insertAdjacentHTML('beforeend','<p class="purchaseIssue" id="purchaseIssue"></p>')
   quote()
 }
 async function update(order){
   if(!current()||busy)return
   busy=true;root.classList.add('waiting')
   try{
     let r
     if(solo){
       const error=order?deal(game,null,order):''
       r={teams:[marketCard(game)],gold:game.bank.gold,stock:game.stock,sent:game.bank.sent,error,message:order&&game.bank.notice}
       redraw()
     }else r=await request(order)
     if(!current())return
     if(!r.teams&&!r.error)throw Error('missing market data')
     if(r.teams)snapshot=r
     if(order&&!r.error){if(order.kind==='raid')count=1;else qty=1}
     $('arenaNote').textContent=r.error||r.message||''
     $('arenaNote').classList.toggle('bad',!!r.error)
     if(order)modal.scrollTop=0
   }catch{if(current())$('arenaNote').textContent='연결 상태와 거래 내역을 확인하세요.'}
   finally{busy=false;root.classList.remove('waiting');paint()}
 }
 root.oninput=e=>{
   const value=Number(e.target.value)
   switch(e.target.id){
     case 'qty':qty=value;break
     case 'unit':unit=value;break
     case 'raidQty':count=value;break
     case 'itemPick':which=value;unit=values[which];if($('unit'))$('unit').value=unit;break
     case 'opponent':target=value;paint();break
   }
   quote()
 }
 root.onclick=e=>{
   const b=e.target.closest('button')
   if(!b)return
   if(b.id==='backMarket'){if(over)back();else modal.close();return}
   if(busy)return
   if(b.id==='refreshMarket')return update()
   if(b.dataset.tab){tab=b.dataset.tab;modal.scrollTop=0;paint();return update()}
   if(b.dataset.grade!=null){grade=Number(b.dataset.grade);paint();return}
   const kind=b.dataset.order
   if(!kind)return
   const to=kind==='raid'?target:Number(b.dataset.to)
   const listing=snapshot.teams.find(g=>g.id===(kind==='cancel'?game.team:to))?.offer
   update({kind,id:randomKey(),item:which,n:kind==='raid'?count:qty,unit,type:grade,to,offer:listing?.id})
 }
 const ticker=setInterval(()=>{
   if(!current()){clearInterval(ticker);return}
   if((tab==='score'||tab==='raid'&&!solo&&document.activeElement?.tagName!=='INPUT'&&document.activeElement?.tagName!=='SELECT')&&!busy)update()
 },3000)
 update()
}
