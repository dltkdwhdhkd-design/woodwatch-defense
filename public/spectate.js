import {trackMotion} from './motion.js'
import {draw,spot,symbol} from './art.js'
import {duration,playing} from './economy.js'
import {essenceOf,essences,colors,weapons,cap,defenses,gearLevel,skills} from './world.js'

// The spectator never joins a team or runs its simulation. Frames between
// read-only snapshots interpolate positions and animate the last known events.
export function watchClass({post,code,token,groups,initial,safe,onClose}){
 const root=document.createElement('section')
 root.id='watch'
 root.setAttribute('aria-label','실시간 관전')
 const $=id=>root.querySelector('#'+id)
 root.innerHTML=`
  <header>
    <button class="mini" id="watchBack">‹ 수업 관리</button>
    <div class="watchPicker">
      <button class="mini" aria-label="이전 조" id="prevGroup">‹</button>
      <select id="watchGroup" aria-label="관전할 조">${groups.map(g=>'<option value="'+g.id+'">'+g.id+'조</option>').join('')}</select>
      <button class="mini" aria-label="다음 조" id="nextGroup">›</button>
    </div>
    <strong role="status" id="liveState"></strong>
  </header>
  <div id="watchStage"><div id="watchScene" hidden>
   <canvas id="watchMap" aria-label="모둠 기지와 전투"></canvas><div id="watchTags"></div>
  </div></div>
  <aside>
   <nav><button class="mini" id="watchAll">전체 지도</button><button class="mini" id="watchBase">기지 확대</button></nav>
   <div id="watchStats"></div>
   <div class="watchTeam"><b>대원 따라가기</b><div id="watchRoster"></div></div>
  </aside>`
 document.body.appendChild(root)
 document.body.classList.add('watching')
 const stage=$('watchStage'),scene=$('watchScene'),canvas=$('watchMap'),tags=$('watchTags')
 const picker=$('watchGroup'),live=$('liveState')
 let team,epoch=0,closed=false,timer,frame,last=0,version=-1,stamp=0,time=0,game,mode='all',follow=null
 const choose=(kind,id=null)=>{
   mode=kind;follow=id
   $('watchAll').setAttribute('aria-pressed',mode==='all')
   $('watchBase').setAttribute('aria-pressed',mode==='base')
   if(game)updatePanel()
 }
 function update(node,value){
   if(node.last!==value){node.last=value;node.innerHTML=value}
 }
 function updatePanel(){
   const m=game,base=m.build[0],walls=m.pieces.filter(s=>s.kind==='wall').length
   const census=['wall','tower'].map(kind=>defenses[kind].map((model,i)=>{
     const n=m.pieces.filter(s=>s.kind===kind&&(s.variant||0)===i).length
     return n?model.name+' '+n:''
   }).filter(Boolean).join(' · ')).filter(Boolean).join('<br>')
   const wave=m.phase==='day'?'낮 · '+Math.ceil(m.left)+'초':m.phase==='night'?'밤 · 남은 적 '+(m.total-m.count+m.enemies.length+m.extra):
     m.phase==='lobby'?'시작 대기':m.forfeit?'전원 퇴장':m.phase==='lost'?'기지 함락':m.team+'조 우승!'
   const goods=['wood','rock','gem','coin'].map((kind,i)=>
    '<span title="'+['목재','돌','수정','금화'][i]+'">'+symbol(kind,21)+(i===3?m.gold:m.stock[i])+'</span>').join('')
   const bound=id=>essenceOf(id)?' · '+essenceOf(id).name:''
   const rare=essences.map((r,i)=>m.essence?.[i]?'<span style="color:'+r.color+'">'+r.name+' '+m.essence[i]+'</span>':'').filter(Boolean).join(' · ')
   update($('watchStats'),`
     <div class="watchTime"><div class="row"><b>${m.day}일차</b><strong>${wave}</strong></div>
     <div class="row"><span>생존 ${duration(m.survived||0)}</span><span>처치 ${m.kills}</span></div></div>
     <div class="watchKeep"><div class="row"><b>기지 Lv.${base.lv}${bound(base.mod)}</b><span>${base.hp} / ${base.max}</span></div>
     <div class="meter"><i style="width:${base.hp/base.max*100}%"></i></div>
     <div class="row"><span>${symbol('wallBuild',28)}방벽 ${walls}</span><span>${symbol('towerBuild',28)}화살탑 ${m.pieces.length-walls}</span></div>
     ${census?'<div class="watchBuilds">'+census+'</div>':''}
     <div class="row">${goods}</div>${rare?'<div class="watchBuilds">'+rare+'</div>':''}</div>`)
   update($('watchRoster'),m.players.map(p=>`
     <button data-follow="${p.id}" aria-pressed="${follow===p.id}" title="${skills.map((s,i)=>s.name+' '+(p.skills?.[i]||0)).join(' / ')} · 건설/정비 ${p.builds}회 · 채집 ${p.gathered}개">
       ${symbol(['sword','bow','wand'][p.weapon],28)}
       <span><b style="color:${colors[p.id]}">${safe(p.name)}</b>
       <small>${weapons[p.weapon]} Lv.${gearLevel(m,p.weapon)}${bound(m.gearMods?.[p.weapon])}</small>
       <small>${!p.online?'재연결 중':p.revive?'부활 '+Math.ceil(p.revive)+'초':'체력 '+Math.ceil(p.hp)} · ${p.kills} 처치</small></span>
     </button>`).join('')||'<p>참가 대기 중</p>')
 }
 async function poll(s){
   if(closed||epoch!==s)return
   const start=performance.now()
   try{
     const r=await post({op:'watch',code,team,token})
     if(closed||epoch!==s)return
     if(r.busy)throw Error('busy')
     if(r.error){live.textContent=r.error;return}
     if(r.version>=version){
       if(r.version!==version||time!==r.state.clock){time=r.state.clock;stamp=performance.now()}
       trackMotion(r.state,game,performance.now()/1000)
       const previous=game?.players.find(p=>p.id===follow)
       game=r.state;version=r.version
       live.textContent='● 실시간 관전'
       scene.hidden=false
       if(follow!=null&&!game.players.some(p=>p.id===follow&&p.name===previous?.name))choose('all')
       else updatePanel()
     }
   }catch{
     if(closed||epoch!==s)return
     live.textContent='다시 연결 중…'
   }
   const gap=document.hidden?2000:playing(game)?170:650
   timer=setTimeout(()=>poll(s),Math.max(35,gap-(performance.now()-start)))
 }
 function switchTeam(id){
   clearTimeout(timer);team=id;picker.value=String(id)
   version=-1;game=null;scene.hidden=true
   live.textContent='연결 중…'
   update($('watchRoster'),'');update($('watchStats'),'');tags.replaceChildren()
   choose('all');poll(++epoch)
 }
 function cycle(d){
   switchTeam(groups[(picker.selectedIndex+d+groups.length)%groups.length].id)
 }
 function key(e){
   if(e.key==='Escape')stop()
   if(e.target===picker)return
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();cycle(e.key==='ArrowRight'?1:-1)}
 }
 function stop(){
   if(closed)return
   closed=true;clearTimeout(timer);cancelAnimationFrame(frame)
   window.removeEventListener('keydown',key)
   root.remove();document.body.classList.remove('watching')
   onClose()
 }
 function paint(now){
   frame=requestAnimationFrame(paint)
   if(!game||now-last<23)return
   const dt=Math.min(.1,(now-last)/1000);last=now
   const aw=stage.clientWidth,ah=stage.clientHeight
   if(!aw||!ah)return
   const scale=mode==='all'?Math.min(aw/1652,ah/1360):Math.min(aw/390,ah/340)
   const w=Math.floor(Math.min(aw,1920*scale)),h=Math.floor(Math.min(ah,1536*scale))
   scene.style.width=w+'px';scene.style.height=h+'px'
   const view={scene:'watch-'+team+'-'+game.round,canvas,w,h,scale}
   const target=game.players.find(p=>p.id===follow)
   game.clock=time+(playing(game)?cap((now-stamp)/1000,0,.5):0)
   draw(game,target,now/1000,dt,-1,null,false,1,null,{view})
   const labels=[]
   while(tags.children.length>game.players.length)tags.lastChild.remove()
   game.players.forEach((p,i)=>{
     const node=tags.children[i]||tags.appendChild(document.createElement('button'))
     node.className='tag';node.dataset.follow=p.id
     const label=(p===target?'▼ ':'')+p.name
     if(node.textContent!==label)node.textContent=label
     let [x,y]=spot(p.sx,p.sy-39,w,h)
     const width=Math.min(132,label.length*14+10)
     x=cap(x,width/2,w-width/2)
     while(labels.some(l=>Math.abs(l.x-x)<(width+l.width)/2&&Math.abs(l.y-y)<18))y-=18
     labels.push({x,y,width})
     node.style.color=colors[p.id];node.style.left=x+'px';node.style.top=y+'px'
   })
 }
 $('watchBack').onclick=stop
 $('watchAll').onclick=()=>choose('all')
 $('watchBase').onclick=()=>choose('base')
 $('prevGroup').onclick=()=>cycle(-1)
 $('nextGroup').onclick=()=>cycle(1)
 $('prevGroup').disabled=$('nextGroup').disabled=groups.length<2
 picker.onchange=()=>switchTeam(Number(picker.value))
 root.onclick=e=>{
   const b=e.target.closest('[data-follow]')
   if(b)choose('follow',Number(b.dataset.follow))
 }
 window.addEventListener('keydown',key)
 switchTeam(initial);$('watchBack').focus()
 frame=requestAnimationFrame(paint)
 return stop
}
