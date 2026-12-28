import {reportView} from './reports.js'
import {items} from './world.js'
import {monsters,counters,fares,values,raidLimit,raidCap,raidCosts,raidIssue,unlockDay,playing,standings,marketCard,deal,duration} from './economy.js'

export function showArena({game,modal,panel,request,randomKey,symbol,redraw,back,selected=0,onSelect=()=>{}}){
 const $=id=>document.getElementById(id)
 const solo=game.practice,over=!playing(game)
 let tab=over?'score':game.offers?'direct':'trade',partner=0,side='buy',busy=false,reading=false,revision=0,snapshot,which=0,target=selected,qty=1,unit=2,grade=0,count=1
 const coin=n=>'<span class="cash">'+symbol('coin',21)+n+'</span>'
 const icon=i=>symbol(['wood','rock','gem'][i],25)
 const tabs=[['trade',solo?'상점 연습':'물자 거래'],['direct','거래 요청'],['raid',solo?'습격 연습':'몬스터 파견'],['score','생존 순위']]
 panel(solo?'혼자 연습 · 상점':over?'생존 순위':game.team+'조 · 교역소',
   '<section id="arena"><div class="row" id="wallet"></div>'+
   (over?'':'<nav>'+tabs.filter(([k])=>!solo||!['score','direct'].includes(k)).map(([k,v])=>'<button data-tab="'+k+'">'+v+'</button>').join('')+'</nav>')+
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
 function pickTeam(target,action){
   const opponents=snapshot.teams.filter(t=>t.id!==game.team)
   const dest=opponents.find(g=>g.id===target)
   return '<div class="raidRoute"><strong>'+(dest?game.team+'조 → '+dest.id+'조':action+'할 상대 조 선택')+
     '</strong><span>'+(playing(dest)?dest.day+'일차 · 기지 '+dest.hp+'/'+dest.max:dest?'다른 조를 골라 주세요.':'')+'</span></div>'+
     '<div class="raidTargets" role="group" aria-label="'+action+' 대상 선택">'+opponents.map(g=>{
       const active=playing(g),chosen=g.id===target
       const state=active?g.day+'일차':g.phase==='lobby'?'대기':g.phase==='won'?'우승':g.forfeit?'퇴장':'탈락'
       return '<button type="button" data-target="'+g.id+'" aria-pressed="'+chosen+'" '+(active?'':'disabled')+'><b>'+(chosen?'✓ ':'')+g.id+'조</b><small>'+state+'</small></button>'
     }).join('')+'</div>'
 }
 function direct(){
   const all=snapshot.requests||[],incoming=all.filter(q=>q.to===game.team),sent=all.filter(q=>q.from===game.team)
   const card=q=>{
     const received=q.to===game.team,id=received?q.from:q.to,buy=(q.side==='buy')!==received
     const button=(kind,title,cls='mini')=>'<button class="'+cls+'" data-order="'+kind+'" data-to="'+id+'" data-ref="'+q.id+'">'+title+'</button>'
     return '<div class="privateDeal"><div><b>'+id+'조'+(received?'의 요청':'에 보냄')+'</b><br>우리 조가 '+items[q.item]+' '+q.n+'개 '+(buy?'구매':'판매')+' · '+coin(q.n*q.unit)+'</div><div>'+
       (received?button('decline','거절')+button('accept','수락','gold'):button('withdraw','취소'))+'</div></div>'
   }
   return (incoming.length?'<h3>받은 요청 · '+incoming.length+'</h3>'+incoming.map(card).join(''):'')+
     pickTeam(partner,'거래')+
     '<div class="tradeWay">'+[['buy','우리 조가 구매'],['sell','우리 조가 판매']].map(([k,t])=>'<button data-side="'+k+'" class="'+(side===k?'chosen':'')+'">'+t+'</button>').join('')+'</div>'+
     '<div class="tradeForm"><label>물자<select id="itemPick">'+items.map((s,i)=>pick(i,s,which)).join('')+'</select></label>'+num('qty',qty,20,'수량')+num('unit',unit,99,'개당 금화')+'</div>'+
     '<div class="row bill"><b id="quote"></b><button class="gold" data-order="propose" data-to="'+partner+'">'+(partner?partner+'조에 ':'')+'요청 보내기</button></div>'+
     '<p>상대가 수락하면 창고에서 물자와 금화가 교환돼요. 요청은 90초 뒤에 만료돼요.</p>'+
     (sent.length?'<h3>보낸 요청 · '+sent.length+'</h3>'+sent.map(card).join(''):'')
 }
 function raid(me){
   const dest=solo?me:snapshot.teams.find(t=>t.id===target)
   const out=solo?raidLimit:raidCap(me.day),incoming=solo?raidLimit:raidCap(dest?.day||1)
   const left=Math.max(0,out-(me.sentCost??me.sent)),canReceive=dest?Math.max(0,incoming-(dest.receivedCost??dest.received)):0
   const max=playing(dest)?Math.floor(Math.min(left/raidCosts[grade],canReceive/raidCosts[grade],snapshot.gold/fares[grade])):0
   const info=solo?'내 기지에 몬스터를 불러 방어를 연습하세요.':me.day===1||dest?.day===1?
     '첫날 보호 중 · 양쪽이 모두 2일차가 되면 슬라임부터 보낼 수 있어요.':
     '낮에 보내면 그날 밤, 밤에 보내면 바로 합류해요. 받는 한도는 모든 공격 조가 공유해요.'
   const targets=solo?'':pickTeam(target,'파견')
   return targets+'<p>'+info+'</p>'+
     '<div class="raidBudget"><b>남은 '+(solo?'소환':'파견')+' 코스트 '+left+' / '+out+'</b>'+(solo||!dest?'':'<span>'+target+'조 수신 가능 '+canReceive+'코</span>')+'</div>'+
     '<div class="grades">'+monsters.map((s,i)=>{
       const lock=!solo&&Math.min(me.day,dest?.day??me.day)<unlockDay[i]
       return '<button class="'+(grade===i?'chosen':'')+'" data-grade="'+i+'" '+(lock?'disabled':'')+'>'+symbol('unit'+i,36)+'<span>'+s+' · '+raidCosts[i]+'코</span>'+(lock?'<small>'+unlockDay[i]+'일차</small>':coin(fares[i]))+'</button>'
     }).join('')+'</div>'+
     '<div class="raidHint">'+counters[grade]+'</div>'+
     '<div class="tradeForm raidForm">'+num('raidQty',count,raidLimit,'수량')+'<button class="mini" data-max="'+max+'" '+(!max?'disabled':'')+'>최대 '+max+'</button><b id="quote"></b><button data-order="raid" data-to="'+target+'" class="gold">'+(solo?'소환':target?target+'조에 파견':'파견')+'</button></div>'

 }
 function score(){
   const rows=standings(snapshot.teams)
   const playingNow=rows.some(playing)
   const winner=rows.find(g=>g.phase==='won')
   return (winner?'<div class="champion">'+symbol('crest',40)+'<strong>'+winner.id+'조 우승</strong></div>':
     '<p>'+(playingNow?'마지막 한 조가 남으면 승리합니다.':'경기가 종료되었습니다.')+' 탈락한 조는 생존 시간으로 순위를 정해요.</p>')+
     rows.map(g=>'<div class="scoreRow '+(g.id===game.team?'myTeam':'')+'"><b>'+g.rank+'위</b><strong>'+g.id+'조</strong><span>'+g.day+'일차 '+(playing(g)?g.phase==='day'?'낮':'밤':g.phase==='won'?'우승':g.forfeit?'퇴장':'탈락')+'</span><b>'+duration(g.time)+'</b></div>'+reportView(g.report,g.id+'조',true)).join('')
 }
 function quote(){
   const tag=$('quote')
   if(!tag)return
   const amount=tab==='raid'?count*fares[grade]:qty*(solo?values[which]:unit)
   const valid=x=>Number.isInteger(x)&&x>0
   const ok=tab==='raid'?valid(count)&&count<=raidLimit:valid(qty)&&qty<=20&&(solo||valid(unit)&&unit<=99)
   tag.innerHTML=ok?(tab==='raid'?count*raidCosts[grade]+'코 · ':'총 ')+coin(amount):'수량 확인'
   if(tab==='direct'){
     const issue=!ok?'수량과 금액을 확인하세요.':!snapshot.teams.some(g=>g.id===partner&&playing(g))?'거래할 조를 선택하세요.':
       snapshot.requests?.some(q=>q.from===game.team&&q.to===partner)?'이 조에 이미 요청했어요.':
       side==='buy'?(snapshot.gold<amount?'금화가 부족해요.':''):snapshot.stock[which]<qty?'판매할 물자가 부족해요.':''
     $('purchaseIssue').textContent=issue
     root.querySelector('[data-order="propose"]').disabled=busy||!!issue
     return
   }
   const dest=snapshot.teams.find(g=>g.id===(solo?game.team:target))
   const issue=tab!=='raid'?'':solo?((dest.sentCost??snapshot.sent)+count*raidCosts[grade]>raidLimit?'오늘의 소환 한도를 넘어요.':''):
     dest&&!playing(dest)?'선택한 조의 경기가 끝났어요. 다른 조를 선택하세요.':
     raidIssue(snapshot.teams.find(g=>g.id===game.team),dest,grade,count)
   $('purchaseIssue').textContent=!ok?'수량 또는 가격을 확인하세요.':tab==='raid'?
     issue||(!dest?'':snapshot.gold<amount?'금화가 '+(amount-snapshot.gold)+'개 부족해요.':
     '')
     :snapshot.stock[which]<qty?'창고에 판매할 물자가 부족해요.':solo&&snapshot.gold<amount?'구매할 금화가 부족해요.':''
   root.querySelectorAll('.bill button,.raidForm [data-order]').forEach(b=>{
     const kind=b.dataset.order
     b.disabled=busy||!ok||(kind==='raid'?(!dest||snapshot.gold<amount||!!issue):kind==='buy'?snapshot.gold<amount:snapshot.stock[which]<qty)
   })
 }
 let lastContent=''
 function paint(){
   if(!current()||!snapshot)return
   const me=snapshot.teams.find(g=>g.id===game.team)
   if(!me)return
   $('wallet').innerHTML=coin(snapshot.gold)+snapshot.stock.map((v,i)=>'<span>'+icon(i)+v+'</span>').join('')
   root.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('chosen',b.dataset.tab===tab))
   const directTab=root.querySelector('[data-tab="direct"]')
   if(directTab){
     const n=snapshot.requests?.filter(q=>q.to===game.team).length
     directTab.textContent=n?'요청 '+n:'거래 요청'
   }
   const products=$('products'),focus=document.activeElement
   const content=tab==='score'?score():tab==='trade'?trade(me):tab==='direct'?direct():raid(me)
   if(content!==lastContent){
     const key=products.contains(focus)&&['target','grade'].find(k=>focus.dataset[k]!=null)
     const y=modal.scrollTop
     const opened=[...products.querySelectorAll('details[open]')].map(d=>d.querySelector('summary').textContent)
     products.innerHTML=content;lastContent=content
     if(opened.length)for(const d of products.querySelectorAll('details'))if(opened.includes(d.querySelector('summary').textContent))d.open=true
     if($('quote'))products.insertAdjacentHTML('beforeend','<p class="purchaseIssue" id="purchaseIssue"></p>')
     if(key)products.querySelector('[data-'+key+'="'+focus.dataset[key]+'"]')?.focus({preventScroll:true})
     modal.scrollTop=y
   }
   $('refreshMarket').hidden=!!solo
   quote()
 }
 async function update(order){
   if(!current()||busy||(!order&&reading))return
   // A background read must never block selection or overwrite a later order.
   const ticket=++revision
   reading=!order;busy=!!order
   if(order){root.classList.add('waiting');quote()}
   try{
     let r
     if(solo){
       const error=order?deal(game,null,order):''
       r={teams:[marketCard(game)],gold:game.bank.gold,stock:game.stock,sent:game.bank.sent,error,message:order&&game.bank.notice}
       redraw()
     }else r=await request(order)
     if(!current()||ticket!==revision)return
     if(!r.teams&&!r.error)throw Error('missing market data')
     if(r.teams)snapshot=r
     if(order&&!r.error){lastContent='';if(order.kind==='raid')count=1;else qty=1}
     $('arenaNote').textContent=r.error||r.message||''
     $('arenaNote').classList.toggle('bad',!!r.error)
     if(order)modal.scrollTop=0
   }catch{if(current()&&ticket===revision)$('arenaNote').textContent='연결 상태와 거래 내역을 확인하세요.'}
   finally{
     if(ticket===revision){
       busy=reading=false;root.classList.remove('waiting')
       if(order||!root.contains(document.activeElement)||!document.activeElement.matches('input,select'))paint()
     }
   }
 }
 root.oninput=e=>{
   const value=Number(e.target.value)
   switch(e.target.id){
     case 'qty':qty=value;break
     case 'unit':unit=value;break
     case 'raidQty':count=value;break
     case 'itemPick':which=value;unit=values[which];if($('unit'))$('unit').value=unit;break
   }
   quote()
 }
 root.onclick=e=>{
   const b=e.target.closest('button')
   if(!b||b.disabled)return
   if(b.id==='backMarket'){if(over)back();else modal.close();return}
   if(busy)return
   if(b.id==='refreshMarket')return update()
   if(b.dataset.tab){tab=b.dataset.tab;modal.scrollTop=0;paint();return update()}
   if(b.dataset.target!=null){
     if(tab==='direct')partner=Number(b.dataset.target)
     else {target=Number(b.dataset.target);onSelect(target)}
     paint();return
   }
   if(b.dataset.side){side=b.dataset.side;paint();return}
   if(b.dataset.max!=null){count=Number(b.dataset.max);$('raidQty').value=count;quote();return}
   if(b.dataset.grade!=null){grade=Number(b.dataset.grade);count=1;paint();return}
   const kind=b.dataset.order
   if(!kind)return
   const to=Number(b.dataset.to)
   if(kind==='raid'&&!solo&&(!to||to!==target||!snapshot.teams.some(t=>t.id===to&&playing(t))))return
   const listing=snapshot.teams.find(g=>g.id===(kind==='cancel'?game.team:to))?.offer
   update({kind,id:randomKey(),side,item:which,n:kind==='raid'?count:qty,unit,type:grade,to,offer:b.dataset.ref||listing?.id})
 }
 const ticker=setInterval(()=>{
   if(!current()){clearInterval(ticker);return}
   if((tab==='score'||(tab==='raid'||tab==='direct')&&!solo&&document.activeElement?.tagName!=='INPUT'&&document.activeElement?.tagName!=='SELECT')&&!busy)update()
 },3000)
 update()
}
