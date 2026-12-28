import {reportView} from './reports.js'
import {gameURL,inSeoul} from './network.js'
import {watchClass} from './spectate.js'
import {duration,standings} from './economy.js'
import {colors,maxTeams} from './world.js'
// The directory has its own session. A shared invitation never carries teacher authority.
export function classroomUI({post,local,randomKey,safe,symbol,glyph,join,name,toast}){
 const $=id=>document.getElementById(id),root=$('classroom')
 let stopWatching=null,removed=[],resultsShown=false
 let code='',key='',groups=[],admin=false,session=0,revision=0,saving=false,checking=false
 const states={day:'낮',night:'밤',lobby:'대기',won:'우승',lost:'기지 함락'}
 const finished=g=>['won','lost'].includes(g.phase)
 const startable=g=>g.count>0&&g.phase==='lobby'
 const schoolURL=()=>gameURL(code)
 function header(title){
   return '<div class="row classHead"><div>'+symbol('crest',43)+'<h2>'+title+'</h2></div><button aria-label="닫기" id="closeSchool" class="tile">'+glyph('cross')+'</button></div>'
 }
 function show(title,body,narrow=false){
   root.hidden=false
   document.body.classList.add('school')
   root.innerHTML='<div class="plate classPanel '+(narrow?'small':'')+'">'+header(title)+body+'</div>'
   $('closeSchool').onclick=()=>{if(!saving)hide()}
 }
 function hide(entered=false){
   stopWatching?.()
   session++;revision++;checking=false;saving=false;root.hidden=true;root.innerHTML=''
   document.body.classList.remove('school')
   if(!entered)history.replaceState({},'',gameURL())
 }
 function error(s){if($('classError'))$('classError').textContent=s}
 function setup(){
   session++
   show('수업방 만들기',
     '<p>한 조에 최대 <strong>4명</strong>이 들어갑니다. 교사는 별도 화면에서 모든 조의 진행 상황을 확인할 수 있어요.</p>'+
     '<label for="groupCount">모둠 수</label><div class="counter"><button id="minus" class="plain" aria-label="한 조 줄이기">−</button><input type="number" id="groupCount" min="1" max="'+maxTeams+'" step="1" value="6"><button id="plus" class="plain" aria-label="한 조 늘리기">+</button></div>'+
     '<p id="capacity"></p><div id="classError" class="error"></div><button id="openClass" class="gold wide">수업방 열기</button>',true)
   const count=$('groupCount')
   const update=n=>{
     if(n)count.value=Math.max(1,Math.min(maxTeams,(Number(count.value)||1)+n))
     const num=Number(count.value),ok=Number.isInteger(num)&&num>=1&&num<=maxTeams
     $('minus').disabled=saving||num<=1
     $('plus').disabled=saving||num>=maxTeams
     $('openClass').disabled=!ok
     $('capacity').textContent=ok?num+'개 조 · 학생 최대 '+(4*num)+'명':'1부터 '+maxTeams+'까지 입력하세요.'
   }
   $('minus').onclick=()=>update(-1);$('plus').onclick=()=>update(1)
   count.oninput=()=>update(0);update(0)
   $('openClass').onclick=async()=>{
     const s=session,token=randomKey()
     saving=true;count.disabled=$('minus').disabled=$('plus').disabled=true
     $('openClass').disabled=true;$('openClass').textContent='만드는 중…'
     try{
       const r=await post({op:'teach',token,count:Number(count.value)})
       if(s!==session)return
       if(!r.classroom)throw Error(r.error||'생성 실패')
       local('teacher.'+r.code,token);local('lastClass',r.code)
       open(r.code,token,true,r.classroom)
     }catch{
       if(s!==session)return
       saving=false;count.disabled=$('minus').disabled=$('plus').disabled=false
       error('수업방 생성에 실패했어요. 다시 시도하세요.')
       $('openClass').disabled=false;$('openClass').textContent='다시 만들기'
     }
   }
 }
 function open(room,token,teacher,initial=[],excluded=[]){
   resultsShown=false;removed=excluded
   session++;revision=0;checking=false;saving=false
   code=room;key=token;admin=teacher;groups=initial
   history.replaceState({},'',gameURL(code,admin))
   const top=admin?
     '<div class="classCode"><div><span>학생 입장 코드'+(inSeoul(code)?' · 서울':'')+'</span><b>'+code+'</b></div><div class="inviteTools"><button class="mini" id="showQR">입장 QR</button><button class="blue" id="copyClass">초대 링크 복사</button></div></div>'+
     '<input id="schoolLink" hidden readonly aria-label="수업 초대 링크">'+
     '<div class="row toolbar"><strong id="classTotal"></strong><button id="mixTeams" class="blue" disabled>'+glyph('shuffle',18)+'조 섞기</button><button id="allStart" class="gold" disabled>'+glyph('play',16)+'전체 시작</button></div>'+
     '<div class="row rosterTip"><span>조 카드를 눌러 관전하고, 이름을 눌러 이동·추방하세요.</span><strong id="leading"></strong></div>':
     '<div class="studentInfo"><strong>'+safe(name())+'</strong> · '+code+'</div><p>우리 조를 선택하세요. 한 조는 최대 4명입니다.</p>'
   const bottom=admin?
     '<div id="removedList"></div><div class="row adminFoot"><span>학생이 있는 대기 조만 시작됩니다. 교사 탭을 유지하세요.</span><button id="finishClass">수업 종료</button></div>':
     '<button class="plain" id="backToCode">돌아가기</button>'
   show(admin?'수업 관리':'모둠 선택',top+(admin?'<div id="classReports"></div>':'')+'<div id="classError" class="error" role="status"></div><div id="groups" class="'+(admin?'adminGrid':'studentGrid')+'"></div>'+bottom)
   if(admin){
     $('closeSchool').title='관리 화면 닫기 · 수업은 유지됩니다'
     $('showQR').onclick=async()=>{
       const order=session
       try{
         const {qrcode}=await import('./qrcode.js')
         if(session!==order)return
         const qr=qrcode(0,'M')
         qr.addData(schoolURL());qr.make()
         const popup=document.createElement('dialog')
         popup.className='inviteQR'
         popup.innerHTML='<div class="row"><h2>학생 입장</h2><button class="mini" aria-label="닫기">'+glyph('cross')+'</button></div>'+
           qr.createSvgTag({cellSize:10,scalable:true,title:'학생용 수업방 입장 QR 코드'})+
           '<strong>'+code+'</strong><div>카메라로 QR 코드를 찍고 우리 조를 선택하세요.</div>'
         root.appendChild(popup)
         popup.querySelector('button').onclick=()=>popup.close()
         popup.onclose=()=>popup.remove()
         popup.showModal()
       }catch{error('QR 코드를 열 수 없어요. 초대 링크 복사를 이용하세요.')}
     }
     $('copyClass').onclick=async()=>{
       try{await navigator.clipboard.writeText(schoolURL());toast('학생 초대 링크를 복사했어요')}
       catch{const input=$('schoolLink');input.hidden=false;input.value=schoolURL();input.select()}
     }
     $('removedList').onclick=e=>{
       const b=e.target.closest('[data-allow]')
       if(b&&!saving)manage('allow',0,{student:b.dataset.allow})
     }
     $('mixTeams').onclick=()=>editTeams()
     $('allStart').onclick=()=>{
       if($('allStart').dataset.cmd==='next'){
         const dialog=document.createElement('dialog')
         dialog.className='arrange'
         dialog.innerHTML='<h2>다음 경기 준비</h2><p>이번 경기 결과와 기지를 초기화하고 조 편성은 유지할까요?</p><div class="actions"><button class="plain">취소</button><button class="gold" data-next>준비하기</button></div>'
         root.appendChild(dialog)
         dialog.onclick=e=>{
           const b=e.target.closest('button')
           if(!b)return
           dialog.close()
           if(b.hasAttribute('data-next'))manage('next',0)
         }
         dialog.onclose=()=>dialog.remove()
         dialog.showModal()
       }else manage('start',0)
     }
     $('finishClass').onclick=()=>{
       const foot=$('finishClass').parentNode
       foot.innerHTML='<span>모든 조의 게임과 기록을 지우고 종료할까요?</span><button id="keepClass">취소</button><button id="endNow">종료 확인</button>'
       $('endNow').onclick=()=>manage('close',0)
       $('keepClass').onclick=()=>open(code,key,true,groups,removed)
     }
   }else $('backToCode').onclick=()=>{if(!saving)hide()}
   $('groups').onclick=async e=>{
     const b=e.target.closest('[data-team]')
     if(!b||saving)return
     const id=+b.dataset.team
     if(admin&&b.dataset.person)return editTeams(id,b.dataset.person)
     if(admin&&b.dataset.cmd==='watch'){
       if(!stopWatching)stopWatching=watchClass({post,code,token:key,groups,initial:id,safe,onClose:()=>{stopWatching=null}})
       return
     }
     if(admin)return manage(b.dataset.cmd,id)
     const s=session
     saving=true;error('참가 중…')
     const msg=await join(code,id,key)
     if(s!==session)return
     saving=false
     if(!msg)hide(true)
     else{error(msg);refresh()}
   }
   paint();if(!initial.length)refresh()
 }
 function editTeams(from,person){
   const source=groups.find(g=>g.id===from),picked=source?.members.find(p=>p.id===person)
   const popup=document.createElement('dialog')
   popup.className='arrange';root.appendChild(popup)
   const head='<div class="row"><h2>'+(picked?'학생 관리 · '+safe(picked.name):'조 섞기')+'</h2><button aria-label="닫기" class="mini" id="backRoster">'+glyph('cross')+'</button></div>'
   let content=''
   if(!picked){
     content='<p>학생을 무작위로 섞어 조별 인원 차이가 한 명 이내가 되도록 배정해요. 기지와 창고는 각 조에 남아요.</p>'
     for(const scope of ['lobby','active']){
       const targets=groups.filter(g=>!finished(g)&&(g.phase==='lobby')===(scope==='lobby'))
       if(!targets.length)continue
       const n=targets.reduce((a,g)=>a+g.count,0),total=targets.length
       const label=scope==='lobby'?'대기 조':'진행 중인 조'
       content+='<div class="dest"><div class="row"><b>'+label+' '+total+'개 · '+n+'명</b></div><p>'+
         (total<2?'두 조 이상 필요합니다.':n<2?'학생 두 명 이상 필요합니다.':'배정 인원　'+targets.map((g,i)=>g.id+'조 '+(Math.floor(n/total)+(i<n%total?1:0))+'명').join(' · '))+
         '</p><button class="gold wide" data-scope="'+scope+'" '+(total<2||n<2?'disabled':'')+'>'+label+' 섞기</button></div>'
     }
   }else{
     content='<div class="kickRow"><span>'+source.id+'조 · '+(picked.seat+1)+'번 자리</span><button data-kick class="dangerBtn">추방</button></div>'
     if(!finished(source)){
     content+='<p>'+source.id+'조 <strong>'+safe(picked.name)+'</strong> 학생이 들어갈 조를 고르세요. 정원이 찬 조는 다른 학생과 교환할 수 있어요. 개인 배낭과 기록은 유지됩니다.</p>'
     const others=groups.filter(g=>g.id!==from&&!finished(g))
     content+=others.map(g=>'<div class="dest"><div class="row"><b>'+g.id+'조　'+g.count+'/4 · '+states[g.phase]+'</b>'+
       (g.count<4?'<button class="blue" data-to="'+g.id+'">'+g.id+'조로 이동</button>':'<span>정원 마감</span>')+
       '</div><div class="swaps">'+g.members.map(p=>'<button class="mini" data-to="'+g.id+'" data-swap="'+p.id+'">'+safe(p.name)+' · 교환</button>').join('')+'</div></div>').join('')||'<p>이동할 다른 조가 없습니다.</p>'
     }
   }
   popup.innerHTML=head+content
   popup.onclose=()=>popup.remove()
   popup.onclick=e=>{
     const b=e.target.closest('button')
     if(!b)return
     if(b.hasAttribute('data-kick')){
       popup.innerHTML='<h2>추방 확인</h2><p>'+from+'조 '+(picked.seat+1)+'번 자리 <strong>'+safe(picked.name)+'</strong> 학생을 수업방에서 내보낼까요?</p><p>이 학생의 현재 접속은 재입장 허용 전까지 차단돼요.'+
         (source.count===1&&!finished(source)&&source.phase!=='lobby'?' 조의 마지막 학생이라 이 조는 탈락합니다.':'')+'</p><div class="actions"><button class="plain">취소</button><button class="dangerBtn" data-confirm>추방 확인</button></div>'
       popup.scrollTop=0;popup.querySelector('.plain').focus();return
     }
     popup.close()
     if(b.hasAttribute('data-confirm'))manage('kick',from,{student:person})
     if(b.dataset.scope)manage('shuffle',0,{scope:b.dataset.scope})
     if(b.dataset.to)manage('move',from,{student:person,to:Number(b.dataset.to),swap:b.dataset.swap})
   }
   popup.showModal()
 }
 function showResults(){
   if(!admin||$('teacherResults'))return
   const ranking=standings(groups).filter(g=>g.report)
   if(!ranking.length)return
   stopWatching?.()
   const winner=ranking.find(g=>g.phase==='won')
   const dialog=document.createElement('dialog')
   dialog.id='teacherResults'
   dialog.setAttribute('aria-labelledby','finalTitle')
   const rows=ranking.map(g=>{
     const {totals:t,mvps,kills}=g.report
     return '<tr><th>'+g.rank+'위 · '+g.id+'조</th><td>'+g.day+'일</td><td>'+duration(g.time)+'</td>'+
       [t.builds,t.repairs,t.gathered,t.attacks,t.damage,kills,t.rescues||0].map(n=>'<td>'+n+'</td>').join('')+
       '<td>'+mvps.map(safe).join(' · ')+(mvps.length?'':'—')+'</td></tr>'
   }).join('')
   dialog.innerHTML='<div class="row resultHead"><h2 id="finalTitle">경기 종료 · 조별 통계</h2><button class="mini">닫기</button></div>'+
     (winner?'<div class="champion">'+symbol('crest',48)+'<strong>'+winner.id+'조 최후 생존 · 우승</strong></div>':'')+
     '<div class="reportTable"><table><thead><tr>'+['순위 · 모둠','일차','생존','건설','수리','채집','공격','피해량','처치','구조','MVP'].map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table></div>'+
     '<h3>조별 기여도</h3><div class="reportsGrid">'+ranking.map(g=>reportView(g.report,g.id+'조',true)).join('')+'</div>'
   root.appendChild(dialog)
   dialog.querySelector('button').onclick=()=>dialog.close()
   dialog.onclose=()=>dialog.remove()
   dialog.showModal()
 }
 function paint(){
   if(!groups.length)return
   const ranking=standings(groups)
   const live=ranking.filter(g=>!finished(g)),winner=ranking.find(g=>g.phase==='won')
   const ended=ranking.length>0&&!live.length
   if(admin){
     const count=groups.reduce((a,g)=>a+g.count,0)
     $('classTotal').textContent='학생 '+count+'명 · '+groups.length+'개 조'
     $('mixTeams').disabled=saving||groups.filter(g=>!finished(g)).length<2
     $('leading').textContent=winner?winner.id+'조 우승!':ended?'경기 종료':live.length?'생존 '+live.length+'개 조':''
     $('allStart').dataset.cmd=ended?'next':'start'
     $('allStart').textContent=ended?'다음 경기 준비':'전체 시작'
     $('allStart').disabled=saving||(!ended&&!groups.some(startable))
     const reports=$('classReports')
     const cards=ended?'<button id="reopenResults" class="blue wide">전체 경기 통계 다시 보기</button>':
       ranking.filter(g=>g.report).map(g=>reportView(g.report,g.rank+'위 · '+g.id+'조',true)).join('')
     if(reports.last!==cards){
       reports.last=cards
       reports.innerHTML=ended?cards:cards?'<h3>조별 경기 결과</h3><div class="reportsGrid">'+cards+'</div>':''
       if(ended)$('reopenResults').onclick=showResults
     }
     if(!ended)resultsShown=false
     else if(!resultsShown&&ranking.some(g=>g.report)){
       resultsShown=true;showResults()
     }
     const list=$('removedList'),entries=removed.map(p=>'<div class="kickRow"><span>'+p.team+'조 · '+safe(p.name)+'</span><button class="mini" data-allow="'+p.id+'">재입장 허용</button></div>').join('')
     if(list.last!==entries){list.last=entries;list.innerHTML=entries?'<h3>추방한 학생</h3>'+entries:''}
   }
   const html=groups.map(g=>{
     const full=g.count>=4,status=g.forfeit?'전원 퇴장':states[g.phase]
     const label=finished(g)?status:full?'정원 마감':g.phase==='lobby'?'참가 가능':'진행 중'
     const seats=[0,1,2,3].map(i=>'<i class="'+(i<g.count?'taken':'')+'"></i>').join('')
     const watch=admin?'<button class="mini watchButton" aria-label="'+g.id+'조 관전">관전</button>':''
     const top='<div class="row"><b>'+g.id+'조</b><span>'+g.count+' / 4</span>'+watch+'</div><div class="seats">'+seats+'</div>'
     if(!admin)return '<button data-team="'+g.id+'" class="teamCard" '+(full||finished(g)?'disabled':'')+'>'+top+'<strong>'+label+'</strong></button>'
     const action=finished(g)?'<b>'+g.kills+' 처치</b>':
       g.phase==='lobby'?'<button class="mini" data-cmd="start" data-team="'+g.id+'" '+(startable(g)&&!ended?'':'disabled')+'>조 시작</button>':'<b>'+g.kills+' 처치</b>'
     const place=ranking.find(t=>t.id===g.id)
     const members=g.members?.map(p=>'<button class="studentName" data-team="'+g.id+'" data-person="'+p.id+'" title="이동·추방 · '+safe(p.name)+'" '+(saving?'disabled':'')+'><i style="background:'+colors[p.seat]+'"></i>'+safe(p.name)+(p.reconnecting?' · 복귀 대기':'')+'</button>').join('')
     return '<article class="teamCard '+(g.phase==='won'?'victor':'')+'" data-cmd="watch" data-team="'+g.id+'">'+top+'<div class="names">'+(members||'참가 대기 중')+'</div>'+
       (place?'<div class="row rankLine"><strong>'+place.rank+'위 · '+duration(g.time)+'</strong><span>'+g.gold+' 금화</span></div>':'')+
       '<div class="row hpLine"><span>기지 Lv.'+g.level+'</span><span>'+g.hp+' / '+g.max+'</span></div><div class="meter"><i style="width:'+(100*g.hp/g.max)+'%"></i></div>'+
       '<div class="row teamFoot"><strong>'+(g.phase==='lobby'?status:g.day+'일차 '+status)+'</strong>'+action+'</div></article>'
   }).join('')
   const grid=$('groups')
   if(grid.last!==html){grid.innerHTML=html;grid.last=html}
 }
 async function refresh(){
   if(root.hidden||checking||saving||!code||!$('groups'))return
   const s=session,rev=revision
   checking=true
   try{
     const r=await post({code,token:key,op:admin?'board':'groups'})
     if(s!==session||rev!==revision)return
     if(r.busy)throw Error('busy')
     if(r.error){
       if(r.gone){local('teacher.'+code,'');if(local('lastClass')===code)local('lastClass','');hide();toast('수업이 종료되었어요')}
       else error(r.error)
       return
     }
     if(r.removed)removed=r.removed
     if(r.classroom){groups=r.classroom;paint()}
     if($('classError')?.textContent==='다시 연결 중…')error('')
   }catch{if(s===session)error('다시 연결 중…')}
   finally{if(s===session)checking=false}
 }
 async function manage(cmd,team,params={}){
   if(!admin||saving)return
   const s=session
   revision++;saving=true;error('');paint()
   try{
     const r=await post({code,token:key,op:'manage',team,cmd,...params})
     if(s!==session)return
     if(r.closed){local('teacher.'+code,'');local('lastClass','');hide();toast('수업을 종료했어요');return}
     if(r.error||!r.classroom)error(r.error||'명단을 확인하고 다시 시도하세요.')
     else if(cmd==='kick')toast('학생을 추방했어요. 아래에서 재입장을 허용할 수 있어요.')
     else if(cmd==='allow')toast('재입장을 허용했어요.')
     else if(cmd==='next')toast('다음 경기 준비 완료')
     else if(cmd==='shuffle')toast('조를 고르게 섞었어요')
     else if(cmd==='move')toast(params.swap?'두 학생을 교환했어요':params.to+'조로 이동했어요')
     if(r.removed)removed=r.removed
     if(r.classroom)groups=r.classroom
   }catch{if(s===session)error('연결을 확인하고 다시 시도하세요')}
   finally{if(s===session){saving=false;paint()}}
 }
 function resume(room){
   const token=local('teacher.'+room)
   if(!token||!/^[A-Z2-9]{6}$/.test(room))return false
   open(room,token,true);return true
 }
 setInterval(refresh,2000)
 return {setup,open,resume,hide}
}
