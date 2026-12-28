import {items} from './world.js'
export const monsters=['슬라임','고블린','오크','오크 왕']
export const fares=[5,10,18,55]
export const values=[2,3,6]
export const raidLimit=12
export const newBank=()=>({gold:30,offer:null,queue:[],sent:0,received:0,notice:'',orders:[]})
export const playing=m=>m?.phase==='day'||m?.phase==='night'
export const duration=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0')
export function standings(teams){
 const ranked=teams.filter(g=>g.phase!=='lobby').sort((a,b)=>Math.floor(b.time)-Math.floor(a.time)||a.id-b.id)
 let rank=0
 return ranked.map((g,i)=>{
   if(!i||Math.floor(g.time)!==Math.floor(ranked[i-1].time))rank=i+1
   return {...g,rank}
 })
}
export function marketCard(m){
 return {id:m.team,phase:m.phase,time:m.survived||0,day:m.day,kills:m.kills,hp:m.build[0].hp,max:m.build[0].max,offer:m.bank?.offer,received:m.bank?.received||0}
}
export function deal(m,other,o){
 if(!playing(m))return '게임 진행 중에만 거래할 수 있어요.'
 const b=m.bank
 if(!o||typeof o.id!=='string'||!/^[a-f0-9]{32}$/.test(o.id))return '요청 번호 오류'
 if(b.orders.includes(o.id))return '이미 처리한 요청이에요.'
 const {kind,item,n,unit,type}=o
 const qty=(max)=>Number.isInteger(n)&&n>0&&n<=max
 const itemOK=Number.isInteger(item)&&item>=0&&item<3
 const solo=!!m.practice
 let msg
 if(kind==='list'&&!solo){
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
     if(b.gold<amount)return '금화가 부족해요.'
     if(b.sent+n>raidLimit||target.received+n>raidLimit)return '한 조가 하루에 보내거나 받을 수 있는 한도는 '+raidLimit+'마리예요.'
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
