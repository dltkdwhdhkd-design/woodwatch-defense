import {seatKey,readSeat,saveSeat,clearSeat} from './reconnect.js'
import {reportView} from './reports.js'
import {workshop} from './workshop.js'
import {specialty,monsters} from './economy.js'
import {hats,armors,dyes,lookCount,validLook,essenceOf,edgeX,edgeY,gearLevel,skillCap,spent} from './world.js'
import {tactics} from './tactics.js'
import {cadence,trackMotion} from './motion.js'
import {gameURL,post,inSeoul} from './network.js'
import {newPractice,command,advance,look,attacks} from './sim.js'
import {duration,roundReport,values} from './economy.js'
import {showArena} from './arena-ui.js'
import {classroomUI} from './classroom.js'
import {portrait,metalColors,clothColors,draw,coords,spot,glyph,symbol} from './art.js'
import {rescueRange,shopId,nightShop,sites,colors,items,weapons,bagSize,near,dist,nightly,sides,options,templates,cap,walk,siteAt,model,defenses,title,refund,buildError,placement,enough,polar,within} from './world.js'
const $=id=>document.getElementById(id)
const group='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><circle cx="9" cy="8" r="4"/><path d="M2 20v-2a4 4 0 014-4h6a4 4 0 014 4v2M16 4a4 4 0 010 8m2 2a5 5 0 014 5v1"/></svg>'
const safe=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
document.querySelectorAll('[data-img]').forEach(e=>e.outerHTML=symbol(e.dataset.img,+e.dataset.s))
document.querySelectorAll('[data-icon]').forEach(e=>{if(e.tagName==='BUTTON')e.innerHTML=glyph(e.dataset.icon);else e.outerHTML=glyph(e.dataset.icon)})
document.querySelector('.group').outerHTML=group
const icons=['wood','rock','gem']
const artwork=['sword','bow','wand']
const demo={clock:0,phase:'lobby',enemies:[],effects:[],build:templates(),players:[[-31,34,0,-1],[19,62,1,1],[76,9,2,1],[-61,-19,1,-1]].map(([x,y,weapon,face],id)=>({x,y,weapon,face,id}))}
// The title illustration is an example layout, independent of playable rooms.
demo.pieces=[]
for(let side=0;side<4;side++){
 for(let j=-1;j<=1;j++)demo.pieces.push({kind:'wall',variant:j===0?2:side%2,lv:j===0?2:3,side:side%2,...polar(side,j*60,90)})
 demo.pieces.push({kind:'tower',variant:[1,0,2,0][side],lv:5,mod:[2,3,1,4][side],side:0,...polar(side,53,56)})
}
demo.build[0].lv=4
let m=null,me=null,room='',token='',seq=0,pending=[],busy=false,lastUpdate=0,lastVersion=0,was=0,goal=null,focus=-1
let team=0,raidTarget=0,packet=0,lastStamp=-1,flights=0,localHero=null,buildMode='',rotation=0,cursor=null,point=null,touchBuild=false,needSync=false
let rtt=0,lastMeter=0,rejected=0
let remembered=null
let fieldAttack=null,pointerAim=null,dragAim=null,localStrike=null,nextStrike=0
let selection=[],keys=new Set(),joy={x:0,y:0},epoch=0,connected=true,activeCode=false,muted=false,ctx,toastID
const modal=$('modal')
const host=()=>m&&!m.team&&m.host===me.id
function sound(freq=550,length=.08){
 if(muted||!window.AudioContext)return
 try{
  ctx??=new AudioContext()
  if(ctx.state==='suspended')ctx.resume()
  const osc=ctx.createOscillator(),vol=ctx.createGain(),t=ctx.currentTime
  osc.type='triangle';osc.frequency.setValueAtTime(freq,t);osc.frequency.exponentialRampToValueAtTime(freq*.28,t+length)
  vol.gain.setValueAtTime(.11,t);vol.gain.exponentialRampToValueAtTime(.0001,t+length)
  osc.connect(vol).connect(ctx.destination);osc.start();osc.stop(t+length)
 }catch{}
}
function soundLabel(){$('sound').innerHTML=glyph(muted?'mute':'sound');$('sound').title=muted?'효과음 켜기':'효과음 끄기'}
$('sound').onclick=()=>{muted=!muted;soundLabel();sound()};soundLabel()
$('expand').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('이 브라우저에서는 전체 화면을 지원하지 않아요')}}
function toast(s,time=2100){clearTimeout(toastID);$('toast').textContent=s;toastID=setTimeout(()=>$('toast').textContent='',time)}
function playEffects(){
   const fx=m.effects.at(-1)
   if(!fx||fx.id<=was)return
   const drops=m.effects.filter(f=>f.id>was&&f.type.startsWith('drop')).map(f=>essenceOf(+f.type.slice(4)).name)
   if(drops.length)toast('조 창고 입고 · '+drops.join(' + '),2400)
   was=fx.id
   sound(drops.length?980:fx.type==='hit'?95:fx.type==='loot'?790:300)
}
function stopAttack(){fieldAttack=dragAim=null;keys.delete('Space')}
function resetInput(){keys.clear();stopAttack();pointerAim=null;joy={x:0,y:0};goal=null;$('stick').firstElementChild.style.transform=''}
function panel(title,html,lock=false){
 resetInput();if(buildMode)setMode('')
 modal.innerHTML='<div class="row"><h2>'+title+'</h2>'+(lock?'':'<button aria-label="닫기" id="close">'+glyph('cross')+'</button>')+'</div>'+html
 modal.dataset.lock=lock?'1':''
 if(!lock)$('close').onclick=()=>modal.close()
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
const smith=workshop({panel,modal,game:()=>({m,me,pending}),act,costIcons,home:()=>$('homeBase').click()})
const mapUI=tactics({panel,modal,game:()=>({m,me}),send:act,toast,visit:goShopping})
modal.oncancel=e=>{if(modal.dataset.lock)e.preventDefault()}
function guide(){
 panel('숲속 전초기지 지키기','<p>수업방에서는 <strong>마지막까지 살아남은 조</strong>가 승리합니다. 매일 적의 수와 힘이 늘고 10일마다 드래곤이 등장해요. 기지가 버티면 11일차 이후에도 계속됩니다. 방을 만들고 대원에게 초대 링크나 여섯 자리 코드를 알려 주세요. 도중 합류도 가능합니다.</p>'+
 '<h3>꾸미기와 재접속</h3><p>첫 화면이나 대기실에서 캐릭터 꾸미기를 누르세요. 연결이 끊겼다면 방 나가기를 누르지 마세요. 같은 기기와 브라우저에서 2분 안에 같은 게임 주소를 열고 내 별명 옆 이어하기를 누르면 됩니다.</p>'+
 '<h3>낮 · 채집과 건설</h3><p>첫날 낮은 42초, 그다음부터는 36초예요. 시간이 다 되면 자동으로 밤이 시작됩니다.</p><p>WASD나 방향키로 움직이세요. 이동할 곳을 클릭하거나 화면의 조이스틱을 사용해도 됩니다.</p><p>통나무, 바위, 수정, 상자를 누르거나 가까이 가서 <strong>E</strong>로 채집하세요. 배낭은 18개까지 담습니다. 중앙 성에 가져와 보관해야 모두 쓸 수 있어요.</p>'+
 '<h3>전술 지도 · M</h3><p>전술 지도에서 자원, 대원, 몬스터와 화살탑 사거리를 확인하세요. 흰 테두리가 나, 노란 화살표가 습격 방향입니다. 지도를 누르면 같은 조 대원에게 6초간 지원 신호가 보입니다.</p>'+
 '<h3>특성과 대장간 · B</h3><p>대기실이나 낮에 내 특성을 자유롭게 찍으세요. 3점으로 시작해 아침마다 2점씩, 최대 12점까지 얻습니다. 낮에는 무료로 다시 나눌 수 있어요. 조원이 낮에 중앙 성에서 무기를 강화하면 모두가 그 무기를 강화된 상태로 씁니다. 무기는 언제든 교체할 수 있어요.</p>'+
 '<p>조 전체가 5마리 처치할 때마다 목재 2개와 돌 2개, 10마리마다 수정 1개도 창고에 쌓입니다. 타워와 가시나무벽으로 처치해도 포함돼요.</p>'+
 '<p>습격 정보에서 오늘 밤의 주요 적을 확인하세요. 파괴병은 방벽에 세 배 피해를 줍니다. 해골 궁수의 붉은 조준선을 피하세요. 밤박쥐는 방벽을 통과하니 활이나 지팡이로 맞히세요. 일반 화살탑은 공중 적을 우선 공격합니다. 와이번은 화살탑을 노려요. 드래곤의 화염 숨결은 붉은 원 안의 기지, 시설, 대원 모두에 피해를 줘요.</p>'+
 '<h3>자유 건설</h3><p><strong>4 방벽 · 5 화살탑</strong>을 고르고 카드나 Q로 종류를 바꾸세요. 빈 땅을 골라 설치하세요. 초록은 설치 가능, 빨강은 불가입니다. 방벽은 R로 돌리고 끝을 맞춰 이을 수 있어요. 화살탑의 점선은 사거리입니다. PC는 클릭, 터치는 위치를 고른 뒤 설치를 누르세요. Esc 또는 우클릭으로 마칩니다.</p>'+
 '<p>나무벽은 저렴하고 돌벽은 타격마다 피해를 줄여요. 가시나무벽은 적이 때릴 때 반격합니다. 화살탑은 사거리가 길고 빠릅니다. 서리 화살탑은 2초간 주변 적을 45% 느리게 하고, 불화살탑은 2초 동안 네 번 피해를 줍니다. 입구에서 적을 모아 두 효과를 겹쳐 보세요.</p>'+
 '<p>성에서 먼 외곽에는 더 많은 자원이 있어요. M으로 지도를 확인하고, 밤이 오기 전에 성으로 돌아오세요.</p>'+
 '<p>시설 가까이에서 E, R, F 또는 동작 버튼을 사용하세요. 낮에 철거하면 남은 체력 비율에 따라 자재를 돌려받아요. 기지 강화는 최대 체력과 아군 공격력을 높입니다.</p>'+
 '<h3>수업으로 참여하기</h3><p>교사가 수업방을 만들고 코드를 공유합니다. 학생은 코드로 참가한 뒤 자기 조를 선택하세요. 각 조가 함께 쓸 자재와 기지는 조마다 따로 관리됩니다. 게임은 교사가 시작합니다. 교사는 관리 화면에서 조 카드를 눌러 실시간으로 관전할 수 있어요.</p>'+
 '<h3>금화와 조별 생존전</h3><p>수업방은 10금화로 시작해요. 첫날은 채집 3회 또는 처치 3마리당 1금화, 둘째 날은 2회 또는 2마리당 1금화예요. 셋째 날부터 정상 보상을 받아요. 첫날은 모든 조의 몬스터 파견이 금지됩니다. 왼쪽 금화 버튼이나 G로 교역소를 열고 물자 판매, 구매, 다른 조에 몬스터 파견, 순위 확인을 할 수 있어요. 파견된 적은 노란 별로 표시됩니다.</p>'+
 '<h3>5단계 특수 강화</h3><p>기지·방벽·화살탑과 공용 무기는 5단계까지 강화할 수 있어요. 4단계에서 일반 자재와 특수 재료 1개를 함께 씁니다. 시설 옆에서 강화 버튼을 누르거나 중앙 성에서 B → 공용 무기 → 재료 선택을 누르세요.</p>'+
 '<p>와이번은 18% 확률로 1개, 오크 왕은 1개, 드래곤은 2개를 조 창고에 남겨요. 화염핵·서리꽃·천둥석·생명씨앗 중 무작위예요. 재료 선택 화면에서 시설의 완성 모습과 효과를 비교하세요. 탑 앞면은 기존 종류를, 지붕은 특수 재료를 표시해요. 사용한 특수 재료는 철거해도 돌아오지 않아요.</p>'+
 '<h3>거래 요청과 야간 상점</h3><p>G의 거래 요청에서 원하는 조를 고르고 구매 또는 판매를 제안하세요. 수락하면 물자와 금화가 교환됩니다. 몬스터 파견은 2일차 2코부터 매일 2코씩 늘어 11일차에 최대 20코가 됩니다. 한 조로 들어오는 파견에도 같은 한도가 적용돼요.</p>'+
 '<p>5일차 밤부터 40% 확률로 야간 상점이 열려요. 위치는 매번 달라지니 M 지도에서 확인하세요. 금화 표시를 누르거나 상점까지 걸어가서 E로 여세요. 목재와 돌, 수정을 사면 창고에 바로 들어갑니다.</p>'+
 '<h3>혼자 연습</h3><p>밤 시작으로 습격을 앞당길 수 있어요. 금화 버튼에서 연습 상점과 몬스터 소환을 쓸 수 있습니다. 연습 중에는 메뉴와 도움말을 열면 시간이 멈춥니다.</p>'+
 '<h3>밤 · 방어전</h3><p><strong>1 장검</strong>은 가까운 적 여럿을 베고, <strong>2 활</strong>은 가장 멀리 닿아요. <strong>3 불꽃 지팡이</strong>는 적이 모인 곳에 효과적입니다.</p><p>마우스를 움직이거나 이동키로 방향을 정한 뒤 <strong>Space 또는 우클릭</strong>을 누르고 있으면 무기 속도에 맞춰 연속 공격합니다. 적을 직접 클릭하거나 터치 공격 버튼을 끌어 방향을 바꿀 수 있어요. 짧게 누르면 한 번 공격합니다. 장검은 정면을 베고, 화살은 직선으로 날아가며, 불꽃은 충돌 지점에서 폭발해요. 쓰러지면 12초 뒤 기지에서 부활합니다. 조원이 옆에서 E 또는 구조하기를 누르면 현장에서 즉시 부활해요. 부활 직후 1.5초 동안은 피해를 받지 않습니다.</p><p>방벽은 아군이 통과할 수 있습니다. 기지 체력이 0이 되면 모두 패배합니다. 온라인에서는 도움말을 열어도 전투는 계속됩니다.</p><button id="got" class="wide gold">확인</button>')
 $('got').onclick=()=>modal.close()
}
$('how').onclick=$('help').onclick=guide
function changeName(){
 let pick=a=>a[Math.floor(Math.random()*a.length)]
 $('name').value=pick(['용감한','푸른','노을빛','졸린','작은','느긋한','빛나는'])+pick(['여우','다람쥐','수달','오리','토끼','늑대','사슴','곰'])
}
$('dice').onclick=changeName;changeName()
const local=(k,v)=>{try{if(v===undefined)return sessionStorage.getItem(k);sessionStorage.setItem(k,v)}catch{}}
if(local('woodName'))$('name').value=local('woodName')
let costume=Number(local('woodLook'))
if(!validLook(costume))costume=0
function showLook(){
 $('myLook').innerHTML='<img width="41" alt="" src="'+portrait(costume)+'">'
 demo.players[0].look=costume
}
function customize(){
 if(m&&m.phase!=='lobby')return
 let draft=me?.look??costume
 panel('캐릭터 꾸미기','<section id="closet"></section>')
 const root=$('closet')
 const preview=()=>{
   const hat=draft%5,suit=Math.floor(draft/5)%4,dye=Math.floor(draft/20)
   const picks=(list,swatches,slot,current)=>'<div class="swatches">'+list.map((name,i)=>
     '<button data-slot="'+slot+'" data-choice="'+i+'" aria-pressed="'+(i===current)+'">'+
     (swatches?'<i style="background:'+swatches[i]+'"></i>':'')+name+'</button>').join('')+'</div>'
   root.innerHTML='<div class="fitting"><img alt="내 캐릭터" width="126" src="'+portrait(draft,me?.weapon||0)+'">'+
     '<div><strong>'+hats[hat]+'</strong><span>'+armors[suit]+' 갑옷 · '+dyes[dye]+' 망토</span><button data-random class="mini">무작위 조합</button></div></div>'+
     '<h3>머리 장식</h3>'+picks(hats,null,0,hat)+'<h3>갑옷</h3>'+picks(armors,metalColors,1,suit)+
     '<h3>망토</h3>'+picks(dyes,clothColors,2,dye)+'<p>외형만 바뀌어요. 무기와 특성은 자유롭게 고를 수 있어요.</p>'+
     '<button class="gold wide" data-wear>적용하기</button>'
 }
 root.onclick=e=>{
   const b=e.target.closest('button')
   if(!b)return
   const d=b.dataset
   if(d.wear!=null){
     modal.close()
     if(m&&m.phase!=='lobby')return
     costume=draft;local('woodLook',String(draft));showLook()
     if(m)act('dress',{look:draft})
     return
   }
   if(d.random!=null)draft=Math.floor(Math.random()*lookCount)
   else{
     const scale=[1,5,20][d.slot],n=[5,4,6][d.slot]
     draft+=(+d.choice-Math.floor(draft/scale)%n)*scale
   }
   preview()
 }
 preview()
}
$('myLook').onclick=$('customize').onclick=customize
showLook()
const tabId=randomKey()
let lastSeatWrite=0
function resumeTeamButton(){
 const s=readSeat(),b=$('resumeTeam')
 const entered=activeCode?$('code').value.trim().toUpperCase():''
 b.hidden=!s||!!(entered&&s.code!==entered)
 if(!b.hidden)b.textContent=s.name+' · '+s.team+'조 이어하기'
}
function rememberSeat(){
 if(!room||!team||!me)return
 lastSeatWrite=Date.now()
 saveSeat(room,team,token,me.name,tabId,lastSeatWrite)
}
$('resumeTeam').onclick=()=>{
 const s=readSeat()
 if(!s){resumeTeamButton();$('error').textContent='복귀 시간이 지났어요. 코드로 참가하세요.';return}
 $('name').value=s.name;$('code').value=s.code
 connect('join',s.team,s.token,s.code,true)
}
$('code').addEventListener('input',resumeTeamButton)
resumeTeamButton()
setInterval(()=>{if(!m&&!busy)resumeTeamButton()},3000)
window.addEventListener('storage',e=>{
 if(e.key!==seatKey)return
 const s=readSeat()
 if(team&&s?.token===token&&s.code===room&&s.owner!==tabId){
   // The new tab took over this character. Do not send a leave packet.
   leave(false,false,true)
   $('error').textContent='다른 탭에서 이 대원으로 이어서 플레이 중이에요.'
 }
 resumeTeamButton()
})
function showCode(on){
 activeCode=on;$('codeBox').hidden=!on;$('teach').hidden=$('solo').hidden=on;$('error').textContent=''
 $('join').innerHTML=group+(on?'방 참가하기':'코드로 참가')
 resumeTeamButton();if(on)$('code').focus()
}
$('cancelCode').onclick=()=>showCode(false)
$('create').onclick=()=>connect('create')
$('join').onclick=()=>activeCode?connect('join'):showCode(true)
$('code').onkeydown=e=>{if(e.key==='Enter')connect('join')}
$('name').onkeydown=e=>{if(e.key==='Enter')activeCode?connect('join'):showCode(true)}
function randomKey(){return Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')}
const school=classroomUI({post,local,randomKey,safe,symbol,glyph,toast,name:()=>$('name').value.trim(),
 join:(code,id,key)=>connect('join',id,key,code)})
$('teach').onclick=school.setup
$('resumeClass').onclick=()=>school.resume(local('lastClass'))
function resumeButton(){$('resumeClass').hidden=!local('lastClass')}
resumeButton()
new MutationObserver(resumeButton).observe($('classroom'),{attributes:true,attributeFilter:['hidden']})
async function connect(op,id=0,key='',targetCode='',resume=false){
 if(busy)return '연결 중입니다'
 let code=targetCode||$('code').value.trim().toUpperCase(),name=$('name').value.trim()
 if(!name){$('error').textContent='닉네임을 입력해 주세요';return '닉네임을 입력해 주세요'}
 if(op==='join'&&!/^[A-Z2-9]{6}$/.test(code)){$('error').textContent='방 코드 여섯 자리를 확인하세요';return '방 코드를 확인하세요'}
 if(op==='join'&&!key&&!id){
   const saved=readSeat(),tabTeam=Number(local('woodTeam'+code))
   if(tabTeam&&local('woodKey'+code)){
     key=local('woodKey'+code);id=tabTeam;resume=true
   }else if(saved?.code===code&&saved.name===name){
     key=saved.token;id=saved.team;resume=true
   }
 }
 busy=true;sound();$('error').textContent=resume?'원래 조로 복귀 중…':'연결 중…'
 $('resumeTeam').disabled=$('solo').disabled=$('teach').disabled=$('create').disabled=$('join').disabled=true
 token=key||(op==='join'&&local('woodKey'+code))||randomKey()
 try{
   const start=performance.now()
   const r=await post({op,token,name,code,team:id,resume,look:costume})
   if(r.classroom){$('error').textContent='';school.open(code,token,false,r.classroom);return}
   if(!r.state){
     $('error').textContent=r.error||'잠시 후 다시 시도하세요'
     if(r.gone){clearSeat(code,token);resumeTeamButton();local('woodTeam'+code,'');local('woodKey'+code,r.kicked?token:'')}
     return $('error').textContent
   }
   beginGame(r.code,r.state.team||0)
   rtt=performance.now()-start
   local('woodKey'+room,token);local('woodName',name);local('woodTeam'+room,''+team)
   history.replaceState({},'',gameURL(room))
   $('error').textContent=''
   accept(r)
   if(team){local('woodName',me.name);$('name').value=me.name;rememberSeat()}
   toast(resume?team+'조로 복귀했어요':op==='create'?'방 생성 완료 · 코드를 눌러 초대하세요':(team?team+'조에':'모둠에')+' 합류했어요')
 }catch{$('error').textContent='서버에 연결하지 못했어요. 다시 시도하세요.';return $('error').textContent}
 finally{busy=false;$('resumeTeam').disabled=$('solo').disabled=$('teach').disabled=$('create').disabled=$('join').disabled=false}
}
function beginGame(code,id){
 raidTarget=0
 rtt=lastMeter=rejected=0;lastSend=0;lastUpdate=performance.now()
 nextStrike=0;localStrike=null;epoch++;room=code;team=id;lastVersion=0;lastStamp=-1;packet=0;flights=0;pending=[];seq=0;was=0;connected=true
 m=me=localHero=null;resetInput();needSync=false;point=cursor=remembered=null;buildMode='';focus=-1;rotation=0
 modal.close();modal.dataset.lock='';$('variants').hidden=$('construction').hidden=true
 document.body.className='';$('menu').hidden=true
 for(const el of ['hud','room','help'])$(el).hidden=false
 $('room').innerHTML=room?group+(team?team+'조':room):glyph('pause',17)+'연습'
 $('room').title=room?'방 정보와 초대 링크':'연습 일시정지'
}
function followTeam(r){
 const old=team
 beginGame(r.code,r.state.team)
 local('woodTeam'+room,String(team))
 packet=r.received||0
 accept(r);rememberSeat()
 toast('선생님이 '+old+'조에서 '+team+'조로 옮겼어요',3600)
}
function practice(){
 const name=$('name').value.trim()||'연습 대원'
 local('woodName',name);beginGame('',0);sound()
 m=newPractice(name,costume);me=m.players[0];seq=me.ack
 render();toast('혼자 연습 · '+m.left+'초 후 밤이 시작돼요',2600)
}
$('solo').onclick=practice
function practiceMenu(){
 panel('연습 일시정지','<p>'+m.day+'일차 · '+m.kills+'마리 처치</p><button class="gold wide" id="resumeSolo">계속하기</button><div class="actions"><button class="blue" id="restartSolo">처음부터</button><button class="plain" id="leaveSolo">연습 종료</button></div>')
 $('resumeSolo').onclick=()=>modal.close()
 $('restartSolo').onclick=practice
 $('leaveSolo').onclick=()=>leave()
}
function goShopping(){
 const shop=m&&nightShop(m)
 if(!shop||me.revive)return
 if(modal.open)modal.close()
 if(buildMode)setMode('')
 if(within(shop,me))return visitShop()
 remembered=null;goal={...shop,site:shopId};sync(true)
 toast('야간 상점으로 이동 중',1100)
}
function visitShop(){
 const shop=nightShop(m)
 if(!shop||!within(shop,me)||me.revive)return
 panel('야간 상점','<div id="nightStore"><div class="row"><b id="shopGold"></b><span>아침에 문을 닫아요</span></div>'+
  items.map((name,item)=>'<div class="shelf"><div>'+symbol(icons[item],32)+'<strong>'+name+'</strong><small id="shelf'+item+'"></small></div><div>'+
   [1,5,10].map(n=>'<button data-item="'+item+'" data-count="'+n+'">'+n+'개<span>'+symbol('coin',17)+values[item]*n+'</span></button>').join('')+
  '</div></div>').join('')+
  '<p>구매한 물자는 공용 창고로 바로 들어가요.'+(m.practice?'':' 구매 중에도 전투는 계속돼요.')+'</p><button class="plain wide" id="leaveShop">전장으로</button></div>')
 $('leaveShop').onclick=()=>modal.close()
 $('nightStore').onclick=e=>{
   const b=e.target.closest('[data-item]')
   if(!b||b.disabled||pending.some(a=>a.cmd==='purchase'))return
   act('purchase',{item:+b.dataset.item,n:+b.dataset.count,day:m.day})
   refreshShop()
 }
 refreshShop()
}
function refreshShop(){
 if(!modal.open||!$('nightStore'))return
 const shop=nightShop(m)
 if(!shop||me.revive||!within(shop,me)){modal.close();return}
 html('shopGold',symbol('coin',22)+m.bank.gold+' 금화')
 m.stock.forEach((n,i)=>html('shelf'+i,'보유 '+n))
 const busy=pending.some(a=>a.cmd==='purchase')
 for(const b of $('nightStore').querySelectorAll('[data-item]'))b.disabled=busy||m.bank.gold<values[+b.dataset.item]*+b.dataset.count
}
function openArena(){
 if(!m||(!team&&!m.practice))return
 showArena({game:m,modal,panel,randomKey,symbol,redraw:render,back:results,
   selected:raidTarget,onSelect:id=>{raidTarget=id},
   request:order=>post({op:'arena',code:room,team,token,order})})
}
$('market').onclick=()=>!team&&!m.practice?goShopping():openArena()
function leave(notify=true,kicked=false,takenOver=false){
 if(room&&team&&!takenOver)clearSeat(room,token)
 if(notify&&room)post({op:'leave',token,code:room,team}).catch(()=>{})
 if(room){local('woodKey'+room,kicked?token:'');local('woodTeam'+room,'')}
 epoch++;m=me=localHero=null;room='';team=0;flights=0;resetInput();pending=[];busy=false;buildMode='';point=cursor=remembered=null
 modal.close();$('variants').hidden=$('construction').hidden=true;history.replaceState({},'',gameURL());toast('')
 document.body.className='home';$('menu').hidden=false;showCode(false)
 $('hud').hidden=$('room').hidden=$('help').hidden=true
}
function invite(){
 if(m.practice)return practiceMenu()
 let str=gameURL(room)
 panel((team?team+'조 · ':'대원 초대 · ')+room,'<p>아래 링크를 보내거나 게임 주소와 방 코드를 알려 주세요.</p><input id="copyText" readonly value="'+safe(str)+'"><div class="actions"><button id="copy" class="blue">초대 링크 복사</button></div><h3>모둠원 '+m.players.length+' / 4</h3><div id="roster"></div><div class="actions"><button id="exit" class="plain">방 나가기</button><button id="return" class="gold">돌아가기</button></div>')
 roster()
 $('copy').onclick=async()=>{
   try{await navigator.clipboard.writeText(str);$('copy').textContent='복사 완료'}catch{$('copyText').select();$('copy').textContent='선택한 링크를 복사하세요'}
 }
 $('return').onclick=()=>modal.close()
 $('exit').onclick=()=>leave()
}
$('room').onclick=invite
function roster(){
 if(!$('roster')||!m)return
 $('roster').innerHTML=m.players.map(p=>'<div style="color:'+colors[p.id]+'">'+safe(p.name)+(p.id===m.host?' · 방장':'')+(p.online?'':' · 재연결 중')+'</div>').join('')
}
function results(){
 const won=m.phase==='won'
 const title=won?(team?team+'조 최후 생존!':'방어 성공!'):m.forfeit?'전원 퇴장':'기지 함락'
 const award=m.champion?'<div class="champion">'+symbol('crest',43)+'<strong>'+m.champion+'조 우승</strong></div>':''
 panel(title,award+'<p>'+m.day+'일차 · '+(team?'생존 '+duration(m.survived)+' · ':'')+'처치 '+m.kills+' · 남은 체력 '+m.build[0].hp+'</p>'+reportView(m.report||roundReport(m),team?team+'조 기록':'방어 기록')+'<div class="actions"><button class="plain" id="exit">나가기</button>'+(m.practice?'<button class="gold" id="retrySolo">다시 연습</button>':host()?'<button class="gold" id="again">다시 준비</button>':(team?'<button class="gold" id="rankings">조별 결과</button>':'방장의 재시작 대기 중'))+'</div>',true)
 $('exit').onclick=()=>leave();if($('again'))$('again').onclick=()=>act('again')
 if($('retrySolo'))$('retrySolo').onclick=practice
 if($('rankings'))$('rankings').onclick=openArena
}
function act(cmd,body={}){
 if(!me||pending.length>=6){toast('요청을 처리 중이에요');return}
 if(m.practice){
   const msg=me.msgId
   command(m,me,{cmd,...body,seq:++seq})
   if(me.msgId!==msg)toast(me.message,1000)
   if(cmd==='dusk'){sound(160,.45);toast(nightShop(m)?'야간 상점 개장 · M 지도의 금화를 누르세요':'밤이 시작됐습니다! 기지를 지키세요')}
   else if(cmd!=='attack')sound(640)
   render();return
 }
 pending.push({cmd,...body,seq:++seq});if(cmd!=='attack')sound(640)
 sync(true)
}
function axis(){
 const has=(a,b)=>keys.has(a)||keys.has(b)
 return {x: +has('KeyD','ArrowRight')-has('KeyA','ArrowLeft')+joy.x,y: +has('KeyS','ArrowDown')-has('KeyW','ArrowUp')+joy.y}
}
function facing(){
 if(!me||me.revive||buildMode)return
 if(dragAim)look(me,dragAim.x,dragAim.y)
 else if(pointerAim){
   const pos=coords(pointerAim.x,pointerAim.y)
   look(me,pos.x-me.x,pos.y-(me.y-14))
 }else{
   const {x,y}=axis()
   if(x||y)look(me,x,y)
   else if(goal)look(me,goal.x-me.x,goal.y-me.y)
 }
}
function strike(){
 if(!me||me.revive||buildMode||modal.open||!['day','night'].includes(m.phase))return
 const now=performance.now()
 if(now<nextStrike||pending.length>=6||m.practice&&me.cool>1e-6)return
 facing()
 const w=me.weapon,aimX=me.aimX??me.face,aimY=me.aimY??0
 nextStrike=now+attacks[w].cool*1000
 localStrike={seq:seq+1,w,lv:gearLevel(m,w),rank:me.skills?.[w]||0,dx:aimX,dy:aimY,x:me.x,y:me.y,start:now/1000}
 sound([285,760,415][w],[.16,.13,.27][w])
 act('attack',{aimX,aimY})
}
function movement(dt){
 if(me.revive||m.phase==='won'||m.phase==='lost')return
 const {x,y}=axis()
 if(x||y){goal=null;remembered=null}
 facing()
 const moving=!!(x||y||goal)
 if(moving){
   walk(me,x,y,dt,goal)
   if(goal?.rescue!=null){
     const q=m.players.find(p=>p.id===goal.rescue)
     if(!q?.revive)goal=null
     else if(dist(q,me)<=rescueRange-5){goal=null;act('rescue',{player:q.id})}
   }
   if(goal&&dist(me,goal)<(goal.site==null?2:15)){
     const i=goal.site;goal=null
     const s=i==null?null:siteAt(m,i)
     if(s&&m.phase!=='lobby'){
       if(i===shopId)visitShop()
       else if(s.kind==='node'||(i===0&&bagSize(me)))act(i===0?'store':'take',{site:i})
       else remembered=i
     }
     needSync=true
   }
   if(focus!==currentFocus())renderActions()
 }
 me.moving=moving
}
function input(){
 let {x,y}=axis()
 if(goal){
   const d=Math.max(1,dist(me,goal))
   x=(goal.x-me.x)/d;y=(goal.y-me.y)/d
 }
 return {x,y,track:{x:me.x,y:me.y,life:me.life||0},aimX:me.aimX??me.face,aimY:me.aimY??0}
}
function accept(r,sent,requestId){
 // A previous tab's last packet may arrive after a refresh. Continue past
 // its acknowledged sequence immediately instead of waiting hundreds of ticks.
 if(Number.isSafeInteger(r.received))packet=Math.max(packet,r.received)
 if(r.version<lastVersion||r.version===lastVersion&&r.stamp<=lastStamp)return
 let prev=m,old=me
 trackMotion(r.state,prev,performance.now()/1000)
 lastVersion=r.version;lastStamp=r.stamp;m=r.state;me=m.players.find(p=>p.id===r.you)
 const reset=old&&(prev.round!==m.round||old.revive||me.revive||me.life!==old.life||m.phase==='lobby'&&prev.phase!=='lobby')
 if(reset){stopAttack();goal=null;remembered=null;localHero=null;localStrike=null;nextStrike=0}
 if(localHero&&sent){
   // Keep newer local inputs even when an earlier packet comes back.
   if(r.received===requestId&&dist(me,sent.track)>14){
     localHero.x=cap(localHero.x+me.x-sent.track.x,-edgeX,edgeX)
     localHero.y=cap(localHero.y+me.y-sent.track.y,-edgeY,edgeY)
   }
   me.x=localHero.x;me.y=localHero.y
   me.face=localHero.face;me.aimX=localHero.aimX;me.aimY=localHero.aimY
 }
 localHero=me
 seq=Math.max(seq,me.ack);pending=pending.filter(a=>a.seq>me.ack)
 for(const a of pending)if(a.cmd==='weapon')me.weapon=a.weapon
 if(me.msgId&&me.msgId!==old?.msgId)toast(me.message,1150)
 if(prev&&!me.revive){
   const down=m.players.find(p=>p.revive&&prev.players.some(q=>q.id===p.id&&!q.revive))
   if(down)toast(down.name+' 쓰러짐 · 가까이 가서 E로 구조',1800)
 }
 if(team&&prev&&m.bank?.notice&&m.bank.notice!==prev.bank?.notice)toast(m.bank.notice)
 if(prev&&prev.round!==m.round){raidTarget=0;was=0;modal.close();modal.dataset.lock=''}
 if(prev?.phase!==m.phase){
   if(m.phase==='day')toast(m.day+'일차 · 낮이 밝았습니다')
   if(m.phase==='night'){sound(160,.45);toast(nightShop(m)?'야간 상점 개장 · M 지도의 금화를 누르세요':'밤이 시작됐습니다! 기지를 지키세요')}
   if(['won','lost'].includes(m.phase))results()
   else if(modal.dataset.lock){modal.dataset.lock='';modal.close()}
 }else if(['won','lost'].includes(m.phase)&&(prev.host!==m.host||prev.champion!==m.champion))results()
 if(prev&&prev.round===m.round){
   if(!modal.open){
     const enhanced=weapons.findIndex((_,i)=>gearLevel(m,i)>gearLevel(prev,i))
     if(enhanced>=0)toast('조 전체 · '+weapons[enhanced]+' Lv.'+gearLevel(m,enhanced))
   }
   const ping=m.pings?.find(s=>s.id!==me.id&&!prev.pings?.some(b=>b.id===s.id&&b.t===s.t))
   if(ping){sound(925,.18);toast((m.players.find(p=>p.id===ping.id)?.name||'대원')+' · 지원 요청!  전술 지도 확인',1800)}
 }
 playEffects()
 lastUpdate=performance.now();render()
}
let lastSend=0
async function sync(force=false){
 if(!m||m.practice)return
 const now=performance.now()
 if(force)needSync=true
 const active=m.phase==='night'||me.moving||goal||pending.length
 let [gap,limit]=cadence(rtt,active,m.phase,needSync,connected)
 if(inSeoul(room)&&!needSync)gap=Math.max(gap,active?155:300)
 if(flights>=limit||now-lastSend<gap)return
 if(now-lastUpdate>5000&&connected){connected=false;toast('서버에 다시 연결하는 중…')}
 let activeEpoch=epoch
 lastSend=now;flights++;needSync=false
 const sent=input(),requestId=++packet
 try{
   let r=await post({op:'sync',token,code:room,team,packet:requestId,actions:pending,input:sent})
   if(activeEpoch!==epoch)return
   const elapsed=performance.now()-now
   rtt=rtt ? .8*rtt+.2*elapsed : elapsed
   if(r.gone){leave(false,r.kicked);$('error').textContent=r.error;return}
   if(r.state?.team&&r.state.team!==team){followTeam(r);return}
   if(r.state){
     rejected=0
     if(!connected)toast(team?team+'조로 다시 연결됐어요':'다시 연결됐어요')
     connected=true;accept(r,sent,requestId)
     if(team&&Date.now()-lastSeatWrite>=3000)rememberSeat()
   }
 }catch{
   if(activeEpoch===epoch&&++rejected>=2&&connected&&performance.now()-lastUpdate>2300){
     connected=false;toast('서버에 다시 연결하는 중…')
   }
 }
 finally{if(activeEpoch===epoch)flights--}
}
function showConnection(now){
 if(!m||m.practice)return
 if(now-lastMeter<450)return
 lastMeter=now
 const warning=!connected||now-lastUpdate>3200
 const icon=$('connection')
 icon.className=warning?'offline':rtt>550?'late':''
 const text=warning?'재연결 중':rtt?(inSeoul(room)?'서울 ':'')+Math.round(rtt)+' ms':'연결 중'
 if(icon.textContent!==text)icon.textContent=text
}
function html(id,text){if($(id).cached!==text){$(id).innerHTML=text;$(id).cached=text}}
const numbers=arr=>'<div class="nums">'+arr.map((v,i)=>'<span title="'+items[i]+'">'+symbol(icons[i],25)+v+'</span>').join('')+'</div>'
const meter=(hp,max)=>'<div class="meter"><i style="width:'+hp/max*100+'%"></i></div>'
const remain=()=>m.total-m.count+m.enemies.length+(m.bank?.queue.length||0)

function render(){
 let core=m.build[0],lobby=m.phase==='lobby',day=m.phase==='day',night=m.phase==='night',party=m.players.length
 if(!lobby&&modal.open&&$('closet'))modal.close()
 const free=skillCap(m,me)-spent(me.skills)
 html('available',free>0&&!night?'+'+free:'')
 $('radar').hidden=!day&&!night
 $('connection').hidden=!!m.practice
 $('radar').classList.toggle('signal',!!m.pings?.length)
 $('stock').classList.toggle('danger',core.hp<core.max*.35)
 const warning=day&&m.left<=6
 if(warning&&!$('clock').classList.contains('lastSeconds'))sound(470,.25)
 $('market').hidden=!team&&!m.practice&&!nightShop(m)
 if(!$('market').hidden){
   $('market').disabled=lobby
   html('market',symbol('coin',24)+'<b>'+m.bank.gold+'</b> '+(m.practice?'상점 · 소환':!team?'야간 상점 이동':m.offers?'거래 요청 '+m.offers:'거래 · 파견')+(team||m.practice?'<kbd>G</kbd>':''))
 }
 html('stock','<div class="row"><strong>기지 Lv.'+core.lv+'</strong>'+core.hp+' / '+core.max+'</div>'+meter(core.hp,core.max)+numbers(m.stock))
 html('bag','<div class="row"><strong>배낭 '+bagSize(me)+'/18</strong><span class="cost">'+symbol('heart',16)+Math.ceil(me.hp)+'</span></div>'+numbers(me.bag))
 html('clock',lobby?group+(team?team+'조 대기실':'대기실')+' <b>'+party+' / 4</b>':'<b>'+m.day+'일차</b>'+(day?'낮 <em>'+Math.ceil(m.left)+'초</em>':night?'밤 <em>적 '+remain()+'</em>':'종료')+(team?' <small>'+duration(m.survived||0)+'</small>':''))
 $('clock').classList.toggle('lastSeconds',warning)
 html('crew',m.players.map(p=>'<div class="member" style="color:'+colors[p.id]+'"><i style="background:currentColor"></i>'+safe(p.name)+(p.id===m.host?' ♛':'')+(p.online?'':' · 접속 끊김')+'</div>').join(''))
 if(buildMode)html('mission',buildMode==='wall'?'방벽 · Q 종류 변경 · R 회전':'화살탑 · Q 종류 변경 · 점선은 사거리')
 else html('mission',lobby?(host()?'방 코드를 눌러 초대하고 준비되면 시작하세요':team?'B로 내 특성을 찍고 기다려 주세요':'방장이 게임을 시작하면 낮이 됩니다'):me.revive?'부활까지 '+Math.ceil(me.revive)+'초':day?((warning?'곧 밤! ':'밤 습격 · ')+nightly[Math.min(4,m.day-1)].map(s=>sides[s]).join(' / ')+'　'+(m.bank?.queue.length?'추가 적 '+m.bank.queue.length+'마리':bagSize(me)===18?'배낭 가득! 기지에 보관하세요':(m.day%10===0?'보스 드래곤':m.day%5===0?'보스 오크 왕':'주력 '+monsters[specialty(m.day)])+' · B 대장간')):night?(matchMedia('(pointer:coarse)').matches?'공격 버튼을 꾹 눌러 연속 공격':'조준 후 우클릭 또는 Space 꾹 누르기'):'')
 $('phase').hidden=!host()||!(lobby||day)
 $('phase').classList.toggle('skip',day);html('phase',lobby?symbol('swords',26)+'첫날 시작':'밤 시작')
 if((lobby||me.revive||!day&&!night)&&buildMode)setMode('')
 for(let i=0;i<3;i++){
   $('w'+i).classList.toggle('active',!buildMode&&me.weapon===i)
   const lv=gearLevel(m,i)
   const r=essenceOf(m.gearMods?.[i])
   html('level'+i,r?'<span style="color:'+r.color+'">◆5</span>':lv>1?'Lv.'+lv:'')
   $('w'+i).title=weapons[i]+' Lv.'+lv+(r?' · '+r.name+' · '+r.attack:'')
 }
 for(const id of ['wall','tower']){ $(id).disabled=lobby||!!me.revive;$(id).classList.toggle('active',id===buildMode) }
 renderActions()
 if(modal.open){roster();smith.refresh();refreshShop()}
}
function currentFocus(){
 if(buildMode||me.revive||m.phase==='lobby')return -1
 // Negative focus values below -1 identify incapacitated teammates.
 const casualty=m.players.filter(p=>p.id!==me.id&&p.revive>0&&dist(me,p)<=rescueRange).sort((a,b)=>dist(me,a)-dist(me,b))[0]
 if(casualty)return -2-casualty.id
 const s=siteAt(m,remembered)
 if(s&&within(s,me))return remembered
 return near(m,me,me,42)
}
function costIcons(arr,stock=m.stock){
 return arr.map((n,i)=>n?'<span class="cost '+(stock[i]<n?'lack':'')+'">'+symbol(icons[i],22)+n+'</span>':'').join('')
}
function renderActions(){
 $('homeBase').hidden=!!buildMode||dist(me)<85
 focus=currentFocus()
 const casualty=focus<-1?m.players.find(p=>p.id===-2-focus):null
 $('interact').classList.toggle('rescue',!!casualty)
 if(m.phase==='lobby'){
   selection=[{cmd:'dress'}]
   html('interact','<button data-slot="0"><kbd>E</kbd>캐릭터 꾸미기</button>')
   return
 }
 selection=casualty?[{cmd:'rescue',name:safe(casualty.name)+' 구조하기',player:casualty.id,cost:[]}]:options(m,me,focus)
 const b=m.build[focus]||siteAt(m,focus),r=essenceOf(b?.mod)
 const info=r?'<span class="boundInfo" style="color:'+r.color+'" title="'+(b.kind==='tower'?r.tower||r.attack:r.guard)+'">◆ '+r.name+' Lv.5</span>':''
 html('interact',info+selection.map((o,j)=>'<button data-slot="'+j+'"><kbd>'+['E','R','F'][j]+'</kbd>'+o.name+(o.cmd==='improve'&&b.lv<4?' Lv.'+(b.lv+1):'')+costIcons(o.cost)+'</button>').join(''))
}
function use(j){
 const a=selection[j],id=focus
 if(!a){if(j===0)toast(m.phase==='lobby'?'게임 시작 후 채집할 수 있어요':'물자나 시설 가까이 이동하세요');return}
 if(a.cmd==='dress')return customize()
 if(a.cmd==='rescue'){goal=null;act('rescue',{player:a.player});return}
 if(a.cmd==='visit')return visitShop()
 if(a.cmd==='improve'){
   const b=m.build[id]||siteAt(m,id)
   if(b?.lv===4)return smith.choose({site:id})
   if(b)act('improve',{site:id,level:b.lv})
   return
 }
 if(a.cmd==='remove'){
   const s=siteAt(m,id)
   panel(model(s).name+' 철거',(s.mod?'<p>'+essenceOf(s.mod).name+' 재료는 돌아오지 않아요.</p>':'')+'<p>현재 체력에 비례해 창고로 돌아오는 자재</p><div class="nums">'+(costIcons(refund(s),[999,999,999])||'없음')+'</div><div class="actions"><button id="keep" class="plain">취소</button><button id="remove" class="gold">철거</button></div>')
   $('keep').onclick=()=>modal.close();$('remove').onclick=()=>{modal.close();act('remove',{site:id})}
 }else act(a.cmd,{site:id})
}
$('interact').onclick=e=>{let b=e.target.closest('button');if(b)use(+b.dataset.slot)}
$('phase').onclick=()=>act(m.phase==='lobby'?'start':'dusk')
$('homeBase').onclick=()=>{goal={...sites[0],site:0};remembered=null;sync(true)}
$('arms').innerHTML=artwork.map((w,i)=>'<button class="arm" id="w'+i+'" title="'+weapons[i]+'"><small>'+(i+1)+'</small>'+symbol(w,34)+'<i id="level'+i+'"></i>'+['장검','활','지팡이'][i]+'</button>').join('')+
 '<div class="split"></div>'+['wall','tower'].map((kind,i)=>'<button class="arm build" id="'+kind+'" title="'+title[kind]+' 건설"><small>'+(i+4)+'</small>'+symbol(kind+'Build',34)+title[kind]+'</button>').join('')
$('arms').insertAdjacentHTML('beforeend','<button class="arm" id="workshop" title="내 특성 · 공용 무기 강화 · 습격 정보 (B)"><small>B</small>'+symbol('forge',34)+'<i id="available"></i>대장간</button>')
$('workshop').onclick=smith.open
function switchWeapon(i){
 if(buildMode)setMode('')
 if(me.weapon!==i||pending.some(a=>a.cmd==='weapon')){me.weapon=i;act('weapon',{weapon:i})}
 render()
}
artwork.forEach((w,i)=>$('w'+i).onclick=()=>switchWeapon(i))
$('strike').innerHTML=symbol('swords',42)
const blueprints={wall:0,tower:0}
function changeVariant(i){
 blueprints[buildMode]=i
 sound(450+i*65)
 blueprint()
}
$('variants').onclick=e=>{
 const button=e.target.closest('button')
 if(button&&buildMode)changeVariant(+button.dataset.variant)
}
function setMode(kind){
 if(!m||me.revive&&kind)return
 if(kind&&m.phase==='lobby'){toast('게임이 시작되면 건설할 수 있어요');return}
 stopAttack()
 buildMode=kind===buildMode?'':kind
 goal=remembered=point=cursor=pointerAim=dragAim=null
 $('variants').hidden=$('construction').hidden=!buildMode;$('rotate').hidden=buildMode!=='wall'
 document.body.classList.toggle('building',!!buildMode)
 render()
}
function blueprint(){
 const queued=pending.filter(a=>a.cmd==='place')
 if(!buildMode)return queued.length?{queued}:null
 const stock=[...m.stock]
 for(const s of queued)model(s).cost.forEach((n,k)=>stock[k]-=n)
 const world=queued.length?{...m,pieces:m.pieces.concat(queued)}:m
 if(cursor&&!touchBuild)point=coords(cursor.x,cursor.y)
 const variant=blueprints[buildMode],choice=defenses[buildMode][variant]
 const key=buildMode+stock
 if($('variants').dataset.key!==key){
   $('variants').dataset.key=key
   $('variants').innerHTML=defenses[buildMode].map((v,i)=>
     '<button data-variant="'+i+'"><strong>'+symbol(buildMode+i,30)+v.name+'</strong><span>'+v.tip+'</span><span class="buildNums">'+costIcons(v.cost,stock)+'</span></button>'
   ).join('')
 }
 if($('variants').dataset.selected!==key+variant){
   $('variants').dataset.selected=key+variant
   for(const [i,btn] of Array.from($('variants').children).entries())btn.setAttribute('aria-pressed',String(i===variant))
 }
 const candidate=point?placement(world,buildMode,rotation,point.x,point.y,variant):null
 const reason=candidate?buildError(world,candidate):'위치를 선택하세요'
 const error=enough(stock,choice.cost)?reason:'창고 물자 부족'
 const hint=error||(touchBuild?'설치를 누르세요':'클릭하여 설치')
 if($('buildCost').dataset.msg!==hint+choice.name+stock){
   $('buildCost').dataset.msg=hint+choice.name+stock
   $('buildCost').innerHTML='<b>'+choice.name+'</b><span class="hint '+(error&&candidate?'warn':'')+'">'+hint+'</span>'
 }
 $('install').hidden=!touchBuild
 $('install').disabled=!!error
 return {kind:buildMode,point:candidate,error,queued}
}
function install(){
 const plan=blueprint()
 if(!buildMode||!plan)return
 if(plan.error){toast(plan.error,900);return}
 act('place',plan.point)
 point=null;cursor=null
}
function rotate(){rotation=1-rotation;sound(480)}
$('wall').onclick=()=>setMode('wall');$('tower').onclick=()=>setMode('tower')
$('cancelBuild').onclick=()=>setMode('');$('rotate').onclick=rotate;$('install').onclick=install
window.addEventListener('keydown',e=>{
 if(!m||e.ctrlKey||e.metaKey||e.altKey)return
 if(e.code==='KeyB'&&!e.repeat){e.preventDefault();smith.open();return}
 if(e.code==='KeyM'&&!e.repeat&&(!modal.open||$('mapBoard'))){e.preventDefault();mapUI.open();return}
 if(modal.open)return
 const k=e.code
 if(k==='Space'||k.startsWith('Arrow'))e.preventDefault()
 if(e.repeat)return
 if(k==='Digit4'||k==='Digit5'){setMode(k==='Digit4'?'wall':'tower');return}
 if(buildMode){
   if(k==='Escape'){setMode('');return}
   if(k==='KeyQ'){changeVariant((blueprints[buildMode]+1)%3);return}
   if(k==='KeyR'){if(buildMode==='wall')rotate();return}
   if(k==='Space'||k==='KeyE'){install();return}
 }
 if(k==='Space'){if(!me.revive&&!buildMode&&['day','night'].includes(m.phase)){keys.add(k);strike()}return}
 keys.add(k)
 if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k)){pointerAim=null;facing()}
 let slot=['KeyE','KeyR','KeyF'].indexOf(k)
 if(slot>=0)use(slot)
 if(/^Digit[123]$/.test(k))switchWeapon(+k.at(-1)-1)
 if(k==='Escape')invite()
 if(k==='KeyH')guide()
 if(k==='KeyG'&&m.phase!=='lobby')$('market').click()
 if(!modal.open)sync(true)
})
window.addEventListener('keyup',e=>{keys.delete(e.code);if(m)sync(true)})
window.addEventListener('blur',resetInput)
const field=$('field')
field.oncontextmenu=e=>e.preventDefault()
field.onpointerdown=e=>{
 if(!me||modal.open)return
 if(buildMode){
   if(e.button===2){setMode('');return}
   touchBuild=e.pointerType!=='mouse'
   point=coords(e.clientX,e.clientY);cursor=null
   if(!touchBuild)install()
   return
 }
 remembered=null
 let loc=coords(e.clientX,e.clientY),idx=near(m,me,loc,24)
 if(e.button===0&&!me.revive){
   const q=m.players.find(p=>p.revive>0&&Math.hypot(p.x-loc.x,p.y-12-loc.y)<19)
   if(q){
     if(dist(me,q)<=rescueRange){goal=null;act('rescue',{player:q.id})}
     else{goal={x:q.x,y:q.y,rescue:q.id};sync(true)}
     return
   }
 }
 if(e.button===2||m.enemies.some(en=>Math.hypot((en.sx??en.x)-loc.x,(en.sy??en.y)-14-loc.y)<(en.type>=7?40:en.type>=2?24:16))){
   if(me.revive||m.phase==='lobby')return
   fieldAttack=e.pointerId;field.setPointerCapture(e.pointerId)
   pointerAim={x:e.clientX,y:e.clientY};goal=null;facing();strike();return
 }
 pointerAim=null
 if(idx===shopId)return goShopping()
 if(idx>=0){
   goal={...siteAt(m,idx),site:idx}
 }else goal={x:cap(loc.x,-edgeX,edgeX),y:cap(loc.y,-edgeY,edgeY)}
 sync(true)
}
field.onpointerup=field.onpointercancel=field.onlostpointercapture=e=>{
 if(e.pointerId===fieldAttack)fieldAttack=null
}
field.onpointermove=e=>{
 if(me&&!buildMode&&!modal.open&&(e.pointerType==='mouse'||fieldAttack===e.pointerId)){
   pointerAim={x:e.clientX,y:e.clientY};facing()
 }
 if(buildMode&&e.pointerType==='mouse'){cursor={x:e.clientX,y:e.clientY};touchBuild=false}
}
field.onpointerleave=()=>{if(!touchBuild&&cursor){point=null;cursor=null}}
const trigger=$('strike')
function setDragAim(e){
 if(!dragAim||e.pointerId!==dragAim.id)return
 const x=e.clientX-dragAim.startX,y=e.clientY-dragAim.startY
 if(Math.hypot(x,y)>10){dragAim.x=x;dragAim.y=y;facing()}
}
trigger.onpointerdown=e=>{
 if(!me||me.revive||buildMode||dragAim)return
 pointerAim=null;dragAim={start:performance.now(),id:e.pointerId,startX:e.clientX,startY:e.clientY,x:me.aimX??me.face,y:me.aimY??0}
 trigger.setPointerCapture(e.pointerId)
}
trigger.onpointermove=e=>{if(trigger.hasPointerCapture(e.pointerId))setDragAim(e)}
trigger.onpointerup=e=>{
 if(!dragAim||e.pointerId!==dragAim.id)return
 setDragAim(e);if(!dragAim.held)strike();dragAim=null
}
trigger.onpointercancel=trigger.onlostpointercapture=e=>{if(dragAim?.id===e.pointerId)dragAim=null}
trigger.oncontextmenu=e=>e.preventDefault()
function heldStrike(now){
 if(!m||!me||modal.open||document.hidden||buildMode||me.revive)return
 // Allow a short touch drag to set the initial direction before repeating.
 if(dragAim&&now-dragAim.start>=110)dragAim.held=true
 if(keys.has('Space')||fieldAttack!=null||dragAim?.held)strike()
}
let stick=$('stick')
function steer(e){
 pointerAim=null
 const rect=stick.getBoundingClientRect()
 let dx=e.clientX-rect.left-rect.width/2,dy=e.clientY-rect.top-rect.height/2,len=Math.max(28,Math.hypot(dx,dy))
 joy={x:dx/len,y:dy/len};stick.firstElementChild.style.transform='translate('+joy.x*26+'px,'+joy.y*26+'px)'
}
stick.onpointerdown=e=>{stick.setPointerCapture(e.pointerId);steer(e);sync(true)}
stick.onpointermove=e=>{if(stick.hasPointerCapture(e.pointerId))steer(e)}
stick.onlostpointercapture=()=>{joy={x:0,y:0};stick.firstElementChild.style.transform=''}
const query=new URLSearchParams(location.search)
const urlCode=query.get('room')
if(query.has('teacher')&&!school.resume(query.get('teacher')))toast('수업방을 만든 탭에서 관리할 수 있어요')
if(urlCode){$('code').value=urlCode.slice(0,6);showCode(true);if(local('woodKey'+urlCode))connect('join');else $('name').focus()}
// Inactive tabs do not receive animation frames. Keep their room membership until disconnected.
setInterval(()=>{if(document.hidden&&m)sync()},2300)
function catchUp(){
 if(!m||m.practice||document.hidden)return
 lastSend=0;lastMeter=0;sync(true)
}
window.addEventListener('online',catchUp)
window.addEventListener('pageshow',e=>{
 if(!e.persisted)return
 const seat=readSeat()
 if(team&&seat?.token===token&&seat.owner!==tabId)leave(false,false,true)
 else catchUp()
})
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetInput();else catchUp()})
window.addEventListener('offline',()=>{if(m&&!m.practice){connected=false;lastMeter=0;toast('인터넷 연결을 기다리고 있어요')}})
let last=0,hasDrawn=false,soloRedraw=0
function practiceFrame(dt,now){
 if(modal.open||document.hidden||m.phase==='lost')return
 movement(dt)
 const before=m.phase,wasDead=me.revive
 me.input={...input(),tracked:true}
 advance(m,dt)
 if(!wasDead&&me.revive){resetInput();remembered=null;localStrike=null}
 if(before!==m.phase){
   if(m.phase==='lost')results()
   else if(m.phase==='night'){sound(160,.45);toast(nightShop(m)?'야간 상점 개장 · M 지도의 금화를 누르세요':'밤이 시작됐습니다! 기지를 지키세요')}
   else toast(m.day+'일차 · 낮이 밝았습니다')
 }
 playEffects()
 if(before!==m.phase||now-soloRedraw>=90){soloRedraw=now;render()}
}
function loop(now){
 requestAnimationFrame(loop)
 let dt=Math.min(.1,(now-last)/1000)
 if(dt<(m?.phase==='lobby'||!m? .032 : .014))return
 last=now
 if(localStrike&&now/1000-localStrike.start>1.25)localStrike=null
 heldStrike(now)
 if(m?.practice)practiceFrame(dt,now)
 else if(m){
   movement(dt);sync();showConnection(now)
   if($('homeBase').hidden!== (!!buildMode||dist(me)<85))$('homeBase').hidden=!!buildMode||dist(me)<85
   if(m.sampleTime!==undefined)m.clock=m.sampleClock+cap(now/1000-m.sampleTime,0,.5)
 }else if(!$('classroom').hidden&&hasDrawn)return
 hasDrawn=true
 draw(m||demo,me,now/1000,dt,focus,goal,!m,1,m?blueprint():null,{localStrike,aim:!buildMode&&!modal.open})
 if(m){
   mapUI.refresh(now)
   const tags=$('tags')
   while(tags.children.length>m.players.length)tags.lastChild.remove()
   m.players.forEach((p,j)=>{
     let node=tags.children[j]||tags.appendChild(document.createElement('div'))
     let [x,y]=spot(p.sx,p.sy-39)
     let text=(p.id===me.id?'▼ ':'')+p.name+(p.revive?' · 구조 '+Math.ceil(p.revive)+'초':'')
     if(node.textContent!==text){node.className='tag';node.textContent=text}
     node.style.color=colors[p.id];node.style.left=x+'px';node.style.top=y+'px'
   })
 }
}
requestAnimationFrame(loop)
