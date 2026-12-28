import {skills,emptySkills,spent,skillCap,gearLevel,forgeCost,weapons,sites,within,enough,sides,nightly} from './world.js'
import {monsters,counters,forecast} from './economy.js'
import {weaponStats} from './sim.js'
import {symbol} from './art.js'

const tools=['sword','bow','wand']
const stats=(w,lv,rank)=>{
 const s=weaponStats(w,lv,rank)
 return '피해 '+s.damage+' · '+(w===2?'폭발 반경 '+s.blast:'사거리 '+s.range)
}
export function workshop({panel,modal,game,act,costIcons,home}){
 let tab='gear',cached='',root,draft
 const tabs={skills:'내 특성',gear:'공용 무기',wave:'습격 정보'}
 function open(){
   const {m,me}=game()
   if(!m||!me||['lost','won'].includes(m.phase))return
   if(modal.open){if(document.getElementById('smithy'))modal.close();return}
   draft=[...(me.skills||emptySkills())]
   tab=m.phase==='night'?'wave':spent(draft)<skillCap(m,me)?'skills':'gear'
   panel('대장간','<section id="smithy"><nav>'+Object.entries(tabs).map(([key,label])=>
     '<button data-tab="'+key+'">'+label+'</button>').join('')+'</nav><div id="smithBody"></div>'+
     '<div class="benchFoot"><span id="benchClock"></span><button data-back class="plain">게임으로</button></div></section>')
   root=document.getElementById('smithy')
   cached=''
   root.onclick=e=>{
     const b=e.target.closest('button')
     if(!b||b.disabled)return
     const d=b.dataset
     if(d.tab){tab=d.tab;modal.scrollTop=0}
     else if(d.back!=null){modal.close();return}
     else if(d.home!=null){modal.close();home();return}
     else if(d.change!=null){
       const i=+d.change
       draft[i]+=Number(d.delta)
     }else if(d.reset!=null)draft=emptySkills()
     else if(d.save!=null)act('train',{skills:[...draft]})
     else if(d.w!=null)act('forge',{weapon:+d.w,level:+d.lv})
     refresh()
   }
   refresh()
 }
 function equipment(m,me,busy){
   const close=within(sites[0],me),active=m.phase==='day'&&close&&!me.revive
   const msg=m.phase!=='day'?'낮에 중앙 성 근처에서 강화할 수 있어요.':!close?'중앙 성으로 돌아오세요.':me.revive?'부활 후 강화할 수 있어요.':'한 명이 강화하면 조원 모두에게 즉시 적용돼요.'
   return '<div class="benchStock"><b>조 창고</b>'+m.stock.map((n,i)=>symbol(['wood','rock','gem'][i],21)+n).join('')+'</div>'+
     '<div class="benchMsg">'+msg+(!close&&m.phase==='day'?'<button class="mini" data-home>기지 복귀</button>':'')+'</div>'+
     weapons.map((name,i)=>{
       const level=gearLevel(m,i),rank=me.skills?.[i]||0,cost=forgeCost(i,level),available=cost&&enough(m.stock,cost)
       const next=cost?'<small>→ '+stats(i,level+1,rank)+'</small>':'<small>최고 단계</small>'
       return '<div class="forgeLine">'+symbol(tools[i],42)+'<div><strong>'+name+' Lv.'+level+'</strong><span>'+stats(i,level,rank)+'</span>'+next+'</div>'+
         (cost?'<button class="gold" data-w="'+i+'" data-lv="'+level+'" '+(!available||busy||!active?'disabled':'')+'><b>'+
           (!available?'자재 부족':'Lv.'+(level+1)+' 강화')+'</b><span class="ore">'+costIcons(cost)+'</span></button>':'<b class="maxed">완성</b>')+'</div>'
     }).join('')+'<div class="benchMsg">내 특성을 반영한 수치입니다. 기지 보너스는 전투 때 더해져요. 5마리마다 목재 2개와 돌 2개, 10마리마다 수정 1개도 창고에 들어옵니다.</div>'
 }
 function training(m,me,busy){
   const edit=['lobby','day'].includes(m.phase)&&!me.revive&&!busy
   const cap=skillCap(m,me),free=cap-spent(draft)
   const changed=draft.some((v,i)=>v!==(me.skills?.[i]||0))
   const step=(i,delta,allowed)=>'<button aria-label="'+skills[i].name+(delta>0?' 올리기':' 내리기')+'" data-change="'+i+'" data-delta="'+delta+'" '+(edit&&allowed?'':'disabled')+'>'+(delta>0?'+':'−')+'</button>'
   return '<div class="benchStock"><b>남은 특성 포인트</b><strong>'+free+' / '+cap+'</strong></div>'+
     '<div class="benchMsg">'+(m.phase==='night'?'다음 낮에 무료로 다시 배분할 수 있어요.':'아침마다 2점씩 최대 12점 · 한 특성에 최대 3점')+'</div>'+
     '<div class="skillList">'+skills.map((s,i)=>{
       const n=draft[i]
       return '<div class="skillRow">'+symbol(s.icon,29)+'<div><strong>'+s.name+'</strong><small>1점당 '+s.text+'</small></div>'+
         step(i,-1,n>0)+'<span aria-label="'+n+'단계">'+[1,2,3].map(j=>'<i class="'+(j<=n?'lit':'')+'"></i>').join('')+'</span>'+step(i,1,n<3&&free>0)+'</div>'
     }).join('')+'</div>'+
     '<div class="skillSave"><button class="plain" data-reset '+(edit&&spent(draft)?'':'disabled')+'>다시 배분</button>'+
     '<button class="gold" data-save '+(edit&&changed?'':'disabled')+'>'+(busy?'저장 중…':changed?'특성 적용':spent(draft)?'적용됨':'특성을 골라요')+'</button></div>'+
     '<div class="benchMsg">내 캐릭터에만 적용돼요. 대기실이나 낮에 무료로 변경할 수 있고, 모든 무기는 언제든 바꿔 쓸 수 있어요.</div>'
 }
 function intel(m){
   const extra=(m.bank?.queue||[]).map(q=>q?.type).filter(Number.isInteger)
   const types=[...new Set([...forecast(m.day),...extra,...m.enemies.filter(e=>e.type>=3).map(e=>e.type)])]
   const route=nightly[Math.min(4,m.day-1)].map(i=>sides[i]).join(' · ')
   return '<div class="benchStock"><b>'+m.day+'일차 습격</b><strong>'+route+'</strong></div>'+
     (m.day>10?'<div class="benchMsg">11일차부터 적의 체력과 공격력이 더 빨리 올라요. '+(m.day>=13?'와이번이 두 배로 출현해요. 활로 화살탑을 지켜 주세요.':'13일차부터 와이번이 늘어나요.')+'</div>':'')+
     '<div class="benchMsg">기본 무리와 함께 나타나는 주요 적입니다. 다른 조가 보낸 적에게는 금색 별이 표시돼요.</div>'+
     types.map((i,n)=>'<div class="scoutLine">'+symbol('unit'+i,49)+'<div><strong>'+monsters[i]+(!n?' · 주력':'')+
       (extra.includes(i)?' · 추가 '+extra.filter(t=>t===i).length+'마리':'')+'</strong><span>'+counters[i]+'</span></div></div>').join('')+
     '<div class="benchMsg">장검은 지상 적만 맞힙니다. 활과 지팡이, 모든 화살탑은 공중도 공격합니다.</div>'
 }
 function refresh(){
   if(!root?.isConnected||!modal.open)return
   const {m,me,pending}=game()
   if(!m||!me)return
   const busy=pending.some(a=>a.cmd==='forge'||a.cmd==='train')
   const clock=m.phase==='day'?'낮 '+Math.ceil(m.left)+'초':m.phase==='lobby'?'대기실':'밤 전투 중'
   root.querySelector('#benchClock').textContent=busy?'처리 중…':m.practice?'연습 일시정지':clock+' · 실시간'
   const key=JSON.stringify([tab,m.round,m.phase,m.day,me.id,!!me.revive,within(sites[0],me),m.stock,m.gear,me.skills,skillCap(m,me),draft,busy,tab==='wave'&&m.bank?.queue,tab==='wave'&&m.enemies.map(e=>e.type)])
   if(cached===key)return
   cached=key
   for(const b of root.querySelectorAll('nav button'))b.setAttribute('aria-pressed',String(b.dataset.tab===tab))
   root.querySelector('#smithBody').innerHTML=tab==='gear'?equipment(m,me,busy):tab==='skills'?training(m,me,busy):intel(m)
 }
 return {open,refresh}
}
