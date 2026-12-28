import {siteAt,model,options,essences,essenceOf,skills,emptySkills,spent,skillCap,gearLevel,forgeCost,weapons,sites,within,enough,sides,nightly} from './world.js'
import {monsters,counters,forecast} from './economy.js'
import {weaponStats} from './sim.js'
import {buildingPreview,symbol} from './art.js'

const sourceHint='와이번 18% · 오크 왕 1개 · 드래곤 2개. 종류는 무작위이며 조 창고로 바로 들어와요.'
const stockOf=(m,i)=>m.essence?.[i]||0
const effect=(r,kind)=>kind==='tower'?r.tower||r.attack:kind==='weapon'?r.attack:r.guard
const jewel=r=>'<i class="facet" style="--hue:'+r.color+'"></i>'
const tools=['sword','bow','wand']
const stats=(w,lv,rank)=>{
 const s=weaponStats(w,lv,rank)
 return '피해 '+s.damage+' · '+(w===2?'폭발 반경 '+s.blast:'사거리 '+s.range)
}
export function workshop({panel,modal,game,act,costIcons,home}){
 let tab='gear',cached='',root,draft,choice
 const tabs={skills:'내 특성',gear:'공용 무기',wave:'습격 정보'}
 function open(gearTab=false){
   const {m,me}=game()
   if(!m||!me||['lost','won'].includes(m.phase))return
   if(modal.open){if(document.getElementById('smithy'))modal.close();return}
   draft=[...(me.skills||emptySkills())]
   tab=gearTab===true?'gear':m.phase==='night'?'wave':spent(draft)<skillCap(m,me)?'skills':'gear'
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
     else if(+d.lv===4)return choose({weapon:+d.w})
     else if(d.w!=null)act('forge',{weapon:+d.w,level:+d.lv})
     refresh()
   }
   refresh()
 }
 function choose(target){
   choice={target,mod:0}
   cached=''
   panel('5단계 특수 강화','<section id="imbue"></section>')
   root=document.getElementById('imbue')
   root.onclick=e=>{
     const b=e.target.closest('button')
     if(!b||b.disabled)return
     if(b.dataset.mod){
       choice.mod=+b.dataset.mod
       refresh()
     }else if(b.dataset.cancel!=null){
       modal.close()
       if(target.weapon!=null)open(true)
     }else if(b.dataset.apply!=null){
       modal.close()
       act(target.weapon!=null?'forge':'improve',{...target,level:4,mod:choice.mod})
     }
   }
   refresh()
 }
 function selectMaterial(m,me,pending){
   const {target,mod}=choice,{site,weapon}=target,forge=weapon!=null
   const s=siteAt(m,forge?0:site),b=m.build[site]||s
   const lv=forge?gearLevel(m,weapon):b?.lv
   if(lv!==4||!s){
     root.innerHTML='<p>조원이 이미 강화했거나 시설이 사라졌어요.</p><button class="plain wide" data-cancel>돌아가기</button>'
     cached='';return
   }
   const kind=forge?'weapon':s.kind
   const name=forge?weapons[weapon]:site===0?'기지':model(s).name
   const price=forge?forgeCost(weapon,4):options(m,me,site).find(a=>a.cmd==='improve').cost
   const busy=pending.some(a=>a.cmd==='forge'||a.cmd==='improve')
   const reason=busy?'강화 처리 중…':me.revive?'부활 후 강화 가능':!within(s,me)?'가까이 이동하세요':
     forge&&m.phase!=='day'?'낮에 강화 가능':!enough(m.stock,price)?'일반 자재 부족':!mod?'재료를 선택하세요':
     !stockOf(m,mod-1)?'선택한 재료 부족':''
   const key=JSON.stringify([mod,m.stock,m.essence,reason])
   if(key===cached)return
   cached=key
   root.innerHTML='<div class="benchStock"><b>'+name+' Lv.4 → 5</b>'+costIcons(price)+'</div>'+
     '<p>조 창고에서 특수 재료 1개를 골라 능력을 정하세요. 강화 후에는 교체하거나 돌려받을 수 없어요.</p>'+
     '<div class="inlayList">'+essences.map((r,i)=>'<button data-mod="'+(i+1)+'" style="--hue:'+r.color+'" aria-pressed="'+(mod===i+1)+'" '+(stockOf(m,i)?'':'disabled')+'>'+
       (forge?jewel(r):'<img class="inlayPreview" width="50" height="58" alt="" src="'+buildingPreview(kind,s.variant||0,i+1)+'">')+'<span><b>'+r.name+'</b><small>'+effect(r,kind)+'</small></span><strong>×'+stockOf(m,i)+'</strong></button>').join('')+'</div>'+
     '<div class="benchMsg">'+sourceHint+'</div><div class="actions"><button class="plain" data-cancel>돌아가기</button>'+
     '<button class="gold" data-apply '+(reason?'disabled':'')+'>'+(reason||essenceOf(mod).name+' 사용 · 강화')+'</button></div>'
 }
 function equipment(m,me,busy){
   const close=within(sites[0],me),active=m.phase==='day'&&close&&!me.revive
   const msg=m.phase!=='day'?'낮에 중앙 성 근처에서 강화할 수 있어요.':!close?'중앙 성으로 돌아오세요.':me.revive?'부활 후 강화할 수 있어요.':'한 명이 강화하면 조원 모두에게 즉시 적용돼요.'
   return '<div class="benchStock"><b>조 창고</b>'+m.stock.map((n,i)=>symbol(['wood','rock','gem'][i],21)+n).join('')+'</div>'+
     '<div class="rareStock">'+essences.map((r,i)=>'<span>'+jewel(r)+r.name+' <b>'+stockOf(m,i)+'</b></span>').join('')+'</div>'+
     '<div class="benchMsg">'+msg+(!close&&m.phase==='day'?'<button class="mini" data-home>기지 복귀</button>':'')+'</div>'+
     weapons.map((name,i)=>{
       const level=gearLevel(m,i),rank=me.skills?.[i]||0,cost=forgeCost(i,level),available=cost&&enough(m.stock,cost)
       const r=essenceOf(m.gearMods?.[i])
       const next=cost?'<small>→ '+stats(i,level+1,rank)+'</small>':r?'<small style="color:'+r.color+'">'+r.name+' · '+r.attack+'</small>':'<small>최고 단계</small>'
       return '<div class="forgeLine">'+symbol(tools[i],42)+'<div><strong>'+name+' Lv.'+level+'</strong><span>'+stats(i,level,rank)+'</span>'+next+'</div>'+
         (cost?'<button class="gold" data-w="'+i+'" data-lv="'+level+'" '+(busy||level!==4&&(!available||!active)?'disabled':'')+'><b>'+
           (level===4?'◆ 재료 선택':!available?'자재 부족':'Lv.'+(level+1)+' 강화')+'</b><span class="ore">'+costIcons(cost)+'</span></button>':'<b class="maxed">완성</b>')+'</div>'
     }).join('')+'<div class="benchMsg">5단계에는 특수 재료 1개가 필요해요. '+sourceHint+'</div><div class="benchMsg">표시된 피해에 내 특성이 포함돼요. 기지 보너스는 전투 때 더해져요.</div>'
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
   if(root.id==='imbue')return selectMaterial(m,me,pending)
   const busy=pending.some(a=>a.cmd==='forge'||a.cmd==='train')
   const clock=m.phase==='day'?'낮 '+Math.ceil(m.left)+'초':m.phase==='lobby'?'대기실':'밤 전투 중'
   root.querySelector('#benchClock').textContent=busy?'처리 중…':m.practice?'연습 일시정지':clock+' · 실시간'
   const key=JSON.stringify([tab,m.round,m.phase,m.day,me.id,!!me.revive,within(sites[0],me),m.stock,m.gear,m.essence,m.gearMods,me.skills,skillCap(m,me),draft,busy,tab==='wave'&&m.bank?.queue,tab==='wave'&&m.enemies.map(e=>e.type)])
   if(cached===key)return
   cached=key
   for(const b of root.querySelectorAll('nav button'))b.setAttribute('aria-pressed',String(b.dataset.tab===tab))
   root.querySelector('#smithBody').innerHTML=tab==='gear'?equipment(m,me,busy):tab==='skills'?training(m,me,busy):intel(m)
 }
 return {open,refresh,choose}
}
