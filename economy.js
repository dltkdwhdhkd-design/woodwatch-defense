import {items} from './world.js'
export const monsters=['슬라임','고블린','오크','오크 왕','파괴병','해골 궁수','밤박쥐','와이번','드래곤']
export const fares=[5,10,18,55,24,20,16,45,140]
export const counters=[
 '느린 근접 무리 · 지팡이로 한꺼번에 공격',
 '빠른 접근 · 방벽으로 길목 차단',
 '두꺼운 갑옷 · 서리로 늦추고 집중 공격',
 '지상 보스 · 돌벽과 강화 무기로 집중 공격',
 '방벽에 3배 피해 · 돌벽과 수리로 버티며 먼저 처치',
 '멀리서 사격 · 붉은 조준선에서 벗어나 활로 반격',
 '방벽과 장검 무시 · 일반 화살탑이 우선 조준',
 '비행 · 화살탑을 먼저 습격해요. 활로 집중 공격하세요.',
 '최종 보스 · 붉은 원을 피하고 활과 지팡이로 화염 숨결을 막으세요.'
]
// Every team gets the same natural wave. Paid raids are additional.
export const specialty=day=>[6,4,5][(day-1)%3]
export function waveType(day,i,total){
 if(day%10===0&&i===(total==null?4:total-1))return 8
 if(day%10===5&&i===4)return 3
 if(day>=4&&i%24===12)return 7
 if(i%6===2)return specialty(day)
 if(day>=3&&i%12===5)return specialty(day+1)
 if(day>=3&&i%12===10)return specialty(day+2)
 return day>=2&&i%4===3?2:i%3===0?0:1
}
export const forecast=day=>[specialty(day),...(day>=3?[specialty(day+1),specialty(day+2)]:[]),...(day>=4?[7]:[]),...(day%5===0?[waveType(day,4)]:[])]
export const values=[2,3,6]
export const raidLimit=12 // practice
export const unlockDay=[2,3,4,6,5,5,4,7,11]
export const raidCap=day=>day<2?0:Math.min(6,day)
export const eliteCap=day=>day<4?0:day===4?1:2
// Client quotes and server transactions use the same rules. The receiver's
// allowance is shared across all attackers and lasts after enemies spawn.
export function raidIssue(src,dst,type,n){
 if(!dst)return '진행 중인 상대 조를 선택하세요.'
 if(Math.min(src.day,dst.day)<2)return '첫날은 보호 기간이에요. 양쪽 모두 2일차부터 파견할 수 있어요.'
 if(Math.min(src.day,dst.day)<unlockDay[type])return monsters[type]+' 파견은 양쪽 모두 '+unlockDay[type]+'일차부터 가능해요.'
 if(src.sent+n>raidCap(src.day))return '우리 조의 오늘 파견 한도를 넘어요.'
 if(dst.received+n>raidCap(dst.day))return '상대 조가 오늘 받을 수 있는 수를 넘어요.'
 if(type===3||type===8){
   if(dst.day%5===0)return '보스가 자연 등장하는 밤에는 보낼 수 없어요.'
   if(n>1||src.kingSent||dst.kingReceived)return '오크 왕·드래곤은 합쳐서 하루에 한 조당 한 마리만 보내거나 받을 수 있어요.'
 }
 if(type>=2&&((src.eliteSent||0)+n>eliteCap(src.day)||(dst.eliteReceived||0)+n>eliteCap(dst.day)))
   return '오크와 특수 적을 합친 하루 한도를 넘어요.'
 return ''
}
// Smaller early income is shared by the whole classroom team.
export function earnGold(m,source,value){
 if(!m.team&&!m.practice)return
 const b=m.bank,early=m.team&&m.day<=2
 if(!early){b.gold+=value;return}
 const first=m.day===1
 if(source==='dawn'){b.gold+=first?4:6;return}
 if(source==='chest'){b.gold+=first?2:3;return}
 const key=source==='gather'?'harvestCount':'huntCount'
 b[key]=(b[key]||0)+1
 if(b[key]>=(first?3:2)){b.gold++;b[key]=0}
}
export const newBank=()=>({gold:10,offer:null,queue:[],sent:0,received:0,notice:'',orders:[]})
export const playing=m=>m?.phase==='day'||m?.phase==='night'
export const duration=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0')
export function standings(teams){
 const group=g=>g.phase==='won'?2:playing(g)?1:0
 const ranked=teams.filter(g=>g.phase!=='lobby').sort((a,b)=>group(b)-group(a)||Math.floor(b.time)-Math.floor(a.time)||a.id-b.id)
 let rank=0
 return ranked.map((g,i)=>{
   if(!i||group(g)!==group(ranked[i-1])||Math.floor(g.time)!==Math.floor(ranked[i-1].time))rank=i+1
   return {...g,rank}
 })
}
export function marketCard(m){
 return {id:m.team,report:roundReport(m),phase:m.phase,time:m.survived||0,day:m.day,kills:m.kills,hp:m.build[0].hp,max:m.build[0].max,offer:m.bank?.offer,forfeit:m.forfeit,
   eliteReceived:m.bank?.eliteReceived||0,kingReceived:!!m.bank?.kingReceived,
   sent:m.bank?.sent||0,eliteSent:m.bank?.eliteSent||0,kingSent:!!m.bank?.kingSent,received:m.bank?.received||0}
}
const direct=['propose','accept','decline','withdraw']
export const paired=kind=>kind==='buy'||kind==='raid'||direct.includes(kind)
export const requestsFor=(teams,id,now)=>teams.flatMap(g=>
  (g.bank?.requests||[]).filter(q=>q.expires>now&&(q.from===id||g.team===id)).map(q=>({...q,to:g.team})))
// Store just one copy at the recipient. No stock or gold is held hostage.
// Both teams are locked and terms are read from that copy on acceptance.
function exchange(m,other,o,now){
 if(!m.team||!other?.team||other.team===m.team)return {error:'다른 조를 선택하세요.'}
 const outgoing=o.kind==='propose'||o.kind==='withdraw'
 const [sender,receiver]=outgoing?[m,other]:[other,m]
 const inbox=(receiver.bank.requests||[]).filter(q=>q.expires>now)
 const pending=inbox.find(q=>q.from===sender.team)
 if(o.kind==='propose'){
   const {item,n,unit,side}=o
   if(!playing(other))return {error:'경기 중인 조를 선택하세요.'}
   if(!Number.isInteger(item)||!items[item]||!Number.isInteger(n)||n<1||n>20||
      !Number.isInteger(unit)||unit<1||unit>99||!['buy','sell'].includes(side))return {error:'거래 조건을 확인하세요.'}
   if(pending)return {error:'이 조에 보낸 요청이 남아 있어요. 먼저 취소하세요.'}
   if(side==='sell'?m.stock[item]<n:m.bank.gold<n*unit)return {error:'우리 조의 물자 또는 금화가 부족해요.'}
   receiver.bank.requests=[...inbox,{from:m.team,id:o.id,side,item,n,unit,expires:now+90000}]
   other.bank.notice=m.team+'조의 거래 요청 · '+items[item]+' '+n+'개 · G로 확인'
   return {msg:other.team+'조에 거래 요청을 보냈어요.'}
 }
 if(!pending||pending.id!==o.offer)return {error:'이미 처리됐거나 만료된 거래 요청이에요.'}
 const {item,n,unit,side}=pending,price=n*unit
 let msg
 if(o.kind==='accept'){
   if(!playing(other))return {error:'상대 조의 경기가 끝났어요.'}
   const [buyer,seller]=side==='buy'?[sender,receiver]:[receiver,sender]
   if(buyer.bank.gold<price)return {error:buyer.team+'조의 금화가 부족해요.'}
   if(seller.stock[item]<n)return {error:seller.team+'조의 물자가 부족해요.'}
   buyer.bank.gold-=price;seller.bank.gold+=price
   seller.stock[item]-=n;buyer.stock[item]+=n
   const receipt=g=>items[item]+' '+n+'개 '+(g===buyer?'구매 · −':'판매 · +')+price+'금화'
   msg=receipt(m);other.bank.notice=m.team+'조 거래 완료 · '+receipt(other)
 }else{
   msg='거래 요청 '+(outgoing?'취소':'거절')
   other.bank.notice=m.team+'조 · '+msg
 }
 receiver.bank.requests=inbox.filter(q=>q!==pending)
 return {msg}
}
export function deal(m,other,o,now=Date.now()){
 if(!playing(m))return '게임 진행 중에만 거래할 수 있어요.'
 const b=m.bank
 if(!o||typeof o.id!=='string'||!/^[a-f0-9]{32}$/.test(o.id))return '요청 번호 오류'
 if(b.orders.includes(o.id))return '이미 처리한 요청이에요.'
 const {kind,item,n,unit,type}=o
 const qty=(max)=>Number.isInteger(n)&&n>0&&n<=max
 const itemOK=Number.isInteger(item)&&item>=0&&item<3
 const solo=!!m.practice
 let msg
 if(direct.includes(kind)){
   const x=exchange(m,other,o,now)
   if(x.error)return x.error
   msg=x.msg
 }else if(kind==='list'&&!solo){
   if(b.offer)return '기존 판매를 먼저 취소하세요.'
   if(!itemOK||!qty(20)||!Number.isInteger(unit)||unit<1||unit>99)return '수량은 1~20개, 개당 가격은 1~99금화로 정하세요.'
   if(m.stock[item]<n)return '창고에 판매할 물자가 부족해요.'
   m.stock[item]-=n;b.offer={id:o.id,item,n,unit}
   msg=items[item]+' '+n+'개 판매 등록'
 }else if(kind==='cancel'&&!solo){
   if(!b.offer||b.offer.id!==o.offer)return '판매가 이미 끝났어요.'
   m.stock[b.offer.item]+=b.offer.n;b.offer=null
   msg='판매 취소 · 물자가 창고로 돌아왔어요.'
 }else if((kind==='buy'||kind==='sell')&&solo){
   if(!itemOK||!qty(20))return '수량은 1~20개로 정하세요.'
   const amount=values[item]*n,sign=kind==='buy'?1:-1
   if(sign>0&&b.gold<amount)return '금화가 부족해요.'
   if(sign<0&&m.stock[item]<n)return '창고에 물자가 부족해요.'
   b.gold-=amount*sign;m.stock[item]+=n*sign
   msg=items[item]+' '+n+'개 '+(sign>0?'구매':'판매')+' 완료'
 }else if(kind==='buy'||kind==='raid'){
   if(!solo&&(!playing(other)||other.team===m.team))return '진행 중인 다른 조를 선택하세요.'
   const target=solo?b:other.bank
   if(kind==='buy'){
     const f=target.offer
     if(!f||f.id!==o.offer)return '이미 판매됐거나 취소된 물자예요.'
     const price=f.n*f.unit
     if(price>b.gold)return '금화가 부족해요.'
     b.gold-=price;target.gold+=price;m.stock[f.item]+=f.n;target.offer=null
     msg=other.team+'조에서 '+items[f.item]+' '+f.n+'개 구매'
     target.notice=m.team+'조에 '+items[f.item]+' 판매 · +'+price+'금화'
   }else{
     if(!Number.isInteger(type)||type<0||type>=fares.length||!qty(5))return '몬스터 등급과 수량을 확인하세요.'
     const amount=fares[type]*n
     const issue=!solo&&raidIssue(marketCard(m),marketCard(other),type,n)
     if(issue)return issue
     if(b.gold<amount)return '금화가 부족해요.'
     if(!solo){
       if(type>=2){
         b.eliteSent=(b.eliteSent||0)+n
         target.eliteReceived=(target.eliteReceived||0)+n
         if(type===3||type===8)b.kingSent=target.kingReceived=true
       }
     }else if(b.sent+n>raidLimit||target.received+n>raidLimit)return '한 조가 하루에 보내거나 받을 수 있는 한도는 '+raidLimit+'마리예요.'
     b.gold-=amount;b.sent+=n;target.received+=n
     for(let k=0;k<n;k++)target.queue.push({type,from:m.team||0})
     const desc=monsters[type]+' '+n+'마리'
     msg=(solo?'연습 기지에 '+desc+' 소환':other.team+'조에 '+desc+' 파견')+' · −'+amount+'금화'
     if(!solo)target.notice=m.team+'조에서 '+desc+' 습격!'
   }
 }else return '처리할 수 없는 거래예요.'
 b.notice=msg;b.orders=[...b.orders.slice(-31),o.id]
 return ''
}

// Records belong to the base where the work was done. A seat can be reused
// after a transfer, so use a stable, private participant key within the round.
const countersForReport=['builds','upgrades','repairs','healed','gathered','wood','stone','gems','attacks','damage','kills']
function emptyRecord(p){
 return {name:p.name,...Object.fromEntries(countersForReport.map(k=>[k,0]))}
}
export function record(m,p,field,n=1){
 if(!m.records){
   m.records=[]
   // Preserve measurements already available for games in progress at deployment.
   for(const q of m.players)record(m,q,'kills',q.kills).gathered=q.gathered
 }
 const key=p.sid||(p.actor??='seat'+m.records.length)
 let r=m.records.find(r=>r.key===key)
 if(!r){r={key,...emptyRecord(p)};m.records.push(r)}
 r[field]+=n
 return r
}
export function roundReport(m){
 if(m.phase!=='lost'&&m.phase!=='won')return
 const rows=(m.records||[]).map(({key,...r})=>r)
 for(const p of m.players){
   if((p.sid||p.actor)&&m.records?.some(r=>r.key===(p.sid||p.actor)))continue
   const r=emptyRecord(p)
   if(!m.records){r.gathered=p.gathered;r.kills=p.kills}
   rows.push(r)
 }
 const totals=Object.fromEntries(countersForReport.map(k=>[k,rows.reduce((n,r)=>n+r[k],0)]))
 const share=(v,t)=>t?v/t:0
 let best=0
 for(const r of rows){
   r.points=Math.round(100*(share(r.builds+r.upgrades,totals.builds+totals.upgrades)+share(r.healed,totals.healed)+
     share(r.gathered,totals.gathered)+share(r.damage,totals.damage)+share(r.kills,totals.kills)))
   best=Math.max(best,r.points)
 }
 rows.sort((a,b)=>b.points-a.points)
 return {rows,totals,defenses:Math.max(0,m.kills-totals.kills),kills:m.kills,
   mvps:rows.filter(r=>best>0&&r.points===best).map(r=>r.name)}
}
