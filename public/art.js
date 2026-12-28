import {screenPoint} from './motion.js'
import {attacks,weaponStats} from './sim.js'
import {nightShop,sites,colors,dist,cap,size,siteAt,towerRange,gearLevel,terrainWidth as W,terrainHeight as H} from './world.js'
const ink='#171830'
const paper=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
const mainScreen=document.querySelector('#field')
let g=mainScreen.getContext('2d'), seed=33
const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const rand=(lo,hi)=>lo+Math.floor(rnd()*(hi-lo+1))
const pick=a=>a[rand(0,a.length-1)]
const round=Math.round
function box(x,y,w,h,c){
  g.fillStyle=c;g.fillRect(round(x),round(y),round(w),round(h))
}
function line(x,y,X,Y,c,w=1){
  let n=Math.max(1,Math.abs(X-x),Math.abs(Y-y))
  for(let i=0;i<=n;i++)box(x+(X-x)*i/n,y+(Y-y)*i/n,w,w,c)
}
function oval(x,y,a,b,c){
  b=Math.max(1,round(b))
  for(let j=-b;j<=b;j++){
    let l=round(a*Math.sqrt(1-j*j/(b*b)))
    box(x-l,y+j,2*l+1,1,c)
  }
}
function poly(p,c){
  const yy=p.filter((_,i)=>i%2)
  for(let y=Math.floor(Math.min(...yy));y<Math.max(...yy);y++){
    let cuts=[]
    for(let i=0;i<p.length;i+=2){
      let j=(i+2)%p.length
      if((p[i+1]<=y)!=(p[j+1]<=y))cuts.push(p[i]+(p[j]-p[i])*(y-p[i+1])/(p[j+1]-p[i+1]))
    }
    cuts.sort((a,b)=>a-b)
    for(let k=0;k<cuts.length-1;k+=2)box(round(cuts[k]),y,round(cuts[k+1])-round(cuts[k])+1,1,c)
  }
}
function frame(x,y,w,h,c,b=ink,d=1){
  box(x,y,w,h,b);box(x+d,y+d,w-d*2,h-d*2,c)
}
function paint(w,h,draw){
  const prev=g, s=paper(w,h);g=s.getContext('2d');g.imageSmoothingEnabled=false
  draw();g=prev;return s
}
function place(x,y,draw,scale=1){
  g.save();g.translate(round(x),round(y));g.scale(scale,scale);draw();g.restore()
}
function sprite(x,y,rows,palette){
  rows.forEach((row,j)=>[...row].forEach((ch,i)=>{if(palette[ch])box(x+i,y+j,1,1,palette[ch])}))
}
function pine(x,y,h,pal){
  box(x-1,y-h,2,h,pal[0])
  for(let j=0;j<6;j++){
    let t=y-h+j*h*.11,a=h*(.06+.024*j)
    for(let k=0;k<3;k++){
      let l=a*(1-.14*k),b=t+h*(.30-.05*k)
      poly([x,t-2,x-l*.55,b-h*.08,x-l,b,x-l*.35,b-1,x,b+2,x+l*.6,b-2,x+l,b,x+l*.4,b-h*.12],pal[k+1])
      if(k===2)for(let m=0;m<4;m++)box(x+rand(-l*.9,l*.9),b-rand(0,3),1,2,pal[2])
    }
  }
}
const foliage=[
 ['#124954','#116056','#208057','#45a845','#7bca4e'],
 ['#113246','#12474a','#166050','#218257','#40aa50'],
 ['#194252','#206459','#299053','#57b545','#a4d94a'],
 ['#11283e','#103a46','#124c47','#20694a','#349449']
]
function bush(x,y,r,p=0){
  const pal=foliage[p]
  for(let j=0;j<4;j++){
    let a=r*(1-j*.12),b=y-r*.13*j
    oval(x-j*r*.07,b,a,a*.72,pal[j])
    for(let m=0;m<r*1.5;m++){
      let t=rnd()*Math.PI, X=x-j*r*.07+a*Math.cos(t),Y=b-a*.68*Math.sin(t)
      let q=rand(1,Math.max(2,round(r/5)))
      oval(X,Y,q,q*.8,pal[j])
      if(j===3&&rnd()<.7)box(X-1,Y-q,rand(1,3),rand(1,2),pal[4])
    }
  }
}
function tree(x,y,h){
  oval(x+5,y,round(h*.46),round(h*.14),"#18462d66");line(x-2,y,x-3,y-h*.75,'#2b2938',6)
  line(x-1,y,x-2,y-h*.75,'#654038',3)
  for(let i of [-1,1]){
    line(x,y-h*.35,x+h*.26*i,y-h*.7,'#302339',4)
    line(x,y-h*.35,x+h*.26*i,y-h*.7,'#895038',2)
  }
  for(let j=0;j<3;j++)for(let i=j-2;i<=2-j;i++)bush(x+i*h*.18,y-h*(.51+j*.19)+rand(-3,4),h*rand(19,24)/100,j===0?1:0)
}
function rock(x,y,r){
  oval(x,y,r+1,2,'#357042')
  poly([x-r,y,x-r*.8,y-r*.6,x-r*.25,y-r,x+r*.5,y-r*.95,x+r,y-r*.26,x+r,y+1,x-r*.5,y+2], '#314050')
  poly([x-r+1,y-1,x-r*.8,y-r*.55,x-r*.25,y-r+1,x+r*.46,y-r*.85,x+r-1,y-1,x,y], '#607084')
  poly([x-r+1,y-1,x-r*.8,y-r*.55,x-r*.25,y-r+1,x+r*.46,y-r*.85,x+r*.08,y-r*.5,x-r*.4,y-r*.43], '#b4bdab')
}
function fence(x,y,n){
  for(let j of [2,8]){
    frame(x,y+j,n*18,5,'#8e5134','#4f3532')
    box(x,y+j+1,n*18,1,'#df9753')
  }
  for(let i=0;i<=n;i++){
    let X=x+18*i
    frame(X-2,y-2,6,18,'#a96638','#4e3130')
    box(X-1,y-1,1,15,'#efac5d');box(X-1,y-2,4,2,'#e8a95d')
    box(X+1,y+4,1,1,ink);box(X+1,y+10,1,1,ink)
  }
}
function flower(x,y){
  const c=pick(['#ffe641','#ffe641','#ff8986','#f7ffee','#fffcee','#97cfff'])
  line(x,y,x-1,y-4,'#2d773c')
  box(x,y-2,2,1,'#91ca38')
  box(x-2,y-4,3,2,c);box(x-1,y-5,1,4,c);box(x-1,y-4,1,1,'#ff982c')
}
const roofPals=[
  ['#18235a','#203c97','#2860d2','#3783f6','#79d9ff'],
  ['#0f353e','#126049','#188b59','#53bd56','#c2e867'],
  ['#322262','#5030a0','#7843de','#a470ff','#f3b4ff'],
  ['#154365','#0c7cad','#30bcdd','#79f3ff','#edffff'],
  ['#5f2133','#b42c2b','#e84e20','#ff8d25','#ffdb6c']
]
function roof(x,y,w,h,index=0){
  let p=roofPals[index],r=w/2
  poly([x,y-h-3,x+r-4,y-6,x+r+1,y-2,x+r+1,y+3,x-r-1,y+3,x-r-1,y-2,x-r+4,y-6],ink)
  box(x-r,y,2*r+1,2,p[0])
  for(let i=0;i<h;i++){
    let a=round((r-2)*Math.pow((i+1)/h,1.16)),Y=y-h+i
    let layer=(h-i)%6
    box(x-a,Y,2*a+1,1,p[layer===1?0:1])
    box(x-a,Y,a+round(a*.23),1,p[layer===1?1:2])
    box(x-a,Y,Math.max(1,a*.56),1,p[layer===1?1:3])
    if(layer===2){
      box(x-a,Y,a,1,p[3]);box(x-a,Y,Math.max(1,a*.43),1,p[4])
    }
    if(layer!==1&&i%8<4)box(x-a,Y,1,1,p[4])
    if(layer===4&&a>5)for(let j=0;j<3;j++)box(x-a+3+j*6,Y,1,2,p[j<1?2:1])
  }
  box(x-r,y-1,2*r+1,1,p[2]);box(x-r,y-1,r,1,p[4])
  frame(x-2,y-h-4,5,6,'#feae26');box(x-1,y-h-4,2,3,'#ffed72')
}
function stone(x,y,w,h,shade=0){
  let p=['#596080','#808aa1','#a9b3bd','#ced2cd','#f6eacb']
  box(x-2,y-1,w+4,h+3,'#202238');box(x,y,w,h,p[0])
  for(let j=0;j<h;j+=6){
    for(let i=j%12?-5:0;i<w;i+=10){
      let X=Math.max(0,i),l=Math.min(i+9,w)-X,H=Math.min(5,h-j)
      let tone=Math.min(3,Math.max(0,(i<w*.65?2:1)-shade+(rnd()<.25?1:0)))
      box(x+X,y+j,l,H,p[tone])
      box(x+X,y+j,l,1,p[tone+1])
      if(rnd()<.4)box(x+X+1,y+j+2,2,1,p[Math.max(0,tone-1)])
    }
  }
  box(x,y,1,h,p[4]);box(x+w-3,y,3,h,'#32355755')
}
function trim(x,y,w){
  frame(x-2,y,w+4,6,'#758098')
  box(x-1,y+1,w+1,2,'#c8cfd0');box(x-1,y+1,w*.62,1,'#fff5dc')
}
function battlement(x,y,w){
  trim(x,y+5,w)
  let n=round(w/10),step=(w-5)/n
  for(let i=0;i<=n;i++){
    let X=x+i*step
    frame(X-1,y-2,8,9,'#737b98')
    box(X,y-1,4,6,'#c0cad0');box(X,y-1,6,2,'#faf1d6')
  }
}
function windowSlit(x,y){
  box(x-3,y,7,11,'#e1deca');box(x-3,y,7,10,'#535472')
  box(x-2,y,5,9,ink);box(x-1,y-2,3,11,ink)
  box(x-1,y+1,2,6,'#f89b36');box(x-1,y+3,1,4,'#fff59b')
  box(x-4,y+10,9,2,'#5a6178')
}
function tower(x,y,w,h,robins=true){
  stone(x-w/2,y,w,h);trim(x-w/2-1,y+h-5,w+2)
  windowSlit(x-2,y+11)
  if(h>65){trim(x-w/2,y+31,w);windowSlit(x-2,y+44)}
  trim(x-w/2,y+1,w);box(x-w/2,y+6,w,3,'#34325399')
  if(robins)roof(x,y,w+13,round(w*1.23))
  else battlement(x-w/2-1,y-6,w+2)
}
function banner(x,y,p=0){
  const c=roofPals[p]
  for(let [w,h,color] of [[7,21,ink],[6,20,'#f6bf4f'],[5,18,c[2]]]){
    poly([x-w,y,x+w,y,x+w,y+h-4,x,y+h,x-w,y+h-4],color)
  }
  box(x-4,y+1,2,13,c[3]);box(x+3,y+1,2,13,c[1])
  poly([x,y+3,x+3,y+8,x,y+12,x-3,y+8],'#fff397')
  box(x-8,y-2,17,3,ink);box(x-7,y-1,15,1,'#ffbc4c')
}
function flag(x,y,t,p=0){
  const a=roofPals[p]
  frame(x-1,y-17,3,18,'#926039')
  frame(x-2,y-19,5,5,'#ffbc24');box(x-1,y-18,2,2,'#fffc90')
  for(let i=0;i<24;i++){
    let Y=y-15+round(Math.sin(i*.32-t*3)*1.3+i*.08),h=12-(i>16?round((i-16)*1.4):0)
    if(i>16)Y+=round((i-16)*.7)
    box(x+i+1,Y,1,h,ink)
    box(x+i+1,Y+1,1,h-2,Math.sin(i*.32-t*3)>.5?a[1]:a[2])
    box(x+i+1,Y+1,1,1,a[4]);box(x+i+1,Y+h-2,1,1,a[1])
    if(i>3&&i<10)box(x+i+1,Y+3+Math.abs(i-7),1,Math.max(1,7-Math.abs(i-7)*2),'#ffde5b')
  }
}
function flame(x,y,t){
  let h=6+round(Math.cos(t*14)*2)
  poly([x-3,y,x-4,y-5,x-2,y-4,x,y-h-4,x+3,y-4,x+3,y],'#ec4f14')
  oval(x,y-3,2,3,'#ffb414');box(x-1,y-h+1,2,h,'#ffed62')
  box(x+1,y-h-5,1,2,'#ffba00');frame(x-3,y,7,3,'#99613e')
}
function jewel(x,y,r){
  const diamond=(a,b,c)=>poly([x,y-b,x+a,y,x,y+b,x-a,y],c)
  diamond(r+2,r*1.7+2,'#342060');diamond(r,r*1.7,'#793ae2')
  poly([x,y-1.7*r,x+r,y,x,y+r*.48,x-r,y],'#db78ff')
  poly([x,y-1.7*r,x-r,y,x,y+r*.48],'#fdc2ff')
  poly([x,y+r*.48,x+r,y,x,y+1.7*r],'#5024c8')
  poly([x,y+r*.48,x-r,y,x,y+1.7*r],'#ae4fff')
  box(x-2,y-r,2,r,'#fff')
}
function knight(x,y,t,id=0,w=0,moving=false,face=1,armed=false){
  place(x,y,()=>{
    oval(0,0,10,3,'#3e392c72');g.scale(face,1)
    place(0,moving?Math.abs(Math.sin(t*11))*-3:Math.sin(t*3),()=>{
      sprite(-12,-28,[
        '....kkkkkk........','...kddrrrrokk.....','..krrrkkkrrrok....','..krkk...krrrk....',
        '..kk...kkkkkkk....','.....kkwwlwwhlkk..','....kwwllwlllhlk..','...kwlllhlwllhhhk.',
        '...kwlhhhlwllhhhkk','..kwwwwwwwwwlllllk','..khhhhhhhkkkkkkk.','...khhhhlhkkwkkwk.',
        '...khlhhhlkkkkkkk.','...khllhlhhhhlllk.','....khhhhlhkhkhkk.','...kkkbhhhhhhhhhk.',
        '...kbbbkkkkkkkkk..','..kbbllbbhlllhk...','..kbkhhkkhhhlhkkk.',
        '.kbbkhhhkhllhhklk.', '.kdbklllkhyhhhkck.', '.kdbkhhhkccccckk..',
        'kddbkllkbbbbbbk...', 'kddkkhhlkkkhlhk...', 'kkk.khhlk.khhhk...',
        '....kkkkk.kkkkk...'
      ],{k:ink,w:'#fafff2',l:'#afcbe7',h:'#657498',b:colors[id],d:['#2547a4','#c53636','#298144','#783fbd'][id],r:['#2685ed','#f83b37','#40bf5c','#ad61fe'][id],o:colors[id],y:'#ffc247',c:'#7e4129'})
      if(armed&&w!==0)return
      if(w===1){
        line(9,-25,16,-17,ink,3);line(16,-17,10,-6,ink,3)
        line(10,-24,17,-16,'#ffdc69');line(17,-16,11,-5,'#ffad41')
        box(10,-23,1,17,'#fffddd');line(8,-15,19,-15,'#7b421d',2);box(18,-16,3,3,'#fdf9e2')
        return
      }
      if(w===2){
        line(7,-3,13,-21,ink,3);line(8,-4,14,-22,'#ffad37')
        jewel(15,-24,3);return
      }
      if(!armed){
      line(7,-8,15,-23,ink,3);line(8,-8,16,-22,'#fefcdb')
      line(5,-14,12,-10,ink,2);line(6,-14,12,-11,'#ffd348')
      }
      poly([-11,-12,-3,-15,2,-12,1,-4,-4,0,-11,-4],ink)
      poly([-10,-11,-4,-13,0,-11,0,-5,-4,-2,-10,-5],'#ffb438')
      poly([-9,-10,-4,-12,-1,-10,-1,-6,-4,-3,-9,-6],'#2464c3')
      box(-6,-10,2,6,'#fff696');box(-8,-9,6,2,'#fff696')
    })
  })
}
// Each weapon has its own wind-up, release and recovery. Never steer the
// animation at an enemy. The direction is the one saved on the button press.
function weaponPose(w,age,angle,lv=1){
 const spec=weaponStats(w,lv),wind=spec.wind
 const load=cap(age/wind,0,1),release=cap((age-wind)/.11,0,1)
 const fade=1-cap((age-wind-.10)/(spec.cool-wind-.10),0,1)
 const power=load*fade
 g.save();g.rotate(angle)
 if(Math.cos(angle)<-.01)g.scale(1,-1)
 if(w===0){
   const swing=cap((age-wind+.055)/.155,0,1)
   const turn=(-.54+(-.82+2.62*swing)*power)
   if(age>wind-.05&&age<wind+.23){
     const front=-1.19+2.38*swing
     const tail=Math.max(-1.2,front-1.45*cap((wind+.23-age)/.09,0,1))
     for(let j=0;j<36;j++){
       const a=tail+(front-tail)*j/36
       const r=spec.range-7+3*Math.sin(j/36*Math.PI)
       const c=j<12?'#ff993775':j<25?'#ffc95ac9':'#fffaae'
       line(Math.cos(a)*r,Math.sin(a)*r,Math.cos(a)*(r-j/5),Math.sin(a)*(r-j/5),c,2)
       box((spec.range-1)*Math.cos(a),(spec.range-1)*Math.sin(a),2,2,'#fffdf8')
     }
     star(Math.cos(front)*(spec.range-5),Math.sin(front)*(spec.range-5),'#fff877',3)
   }
   g.rotate(turn)
   const h=9+5*power
   line(3,1,h,0,ink,5);line(3,1,h,0,'#7086a3',3)
   frame(h-2,-3,7,7,'#95afcc')
   const len=18+5*power+(lv-1)*5
   poly([h+3,-3,h+len,-3,h+len+6,0,h+len,3,h+3,3],ink)
   poly([h+3,-2,h+len,-2,h+len+4,0,h+len,2,h+3,2],['#9dceeb','#51efff','#ffc854'][lv-1])
   box(h+4,-2,len-4,2,'#fffef2')
   frame(h+2,-6,4,13,'#ffb43e');box(h+3,-5,2,4,'#fff07c')
 }else if(w===1){
   const pull=load*(1-release),limb=15+power*2,nock=10-10*pull,tip=11-3*pull
   line(3,2,limb,1,ink,5);line(3,2,limb,1,'#6b7391',3)
   for(const sign of [-1,1]){
     line(tip,sign*11,nock,0,'#fffce4')
     line(tip,sign*11,limb,sign*5,ink,3);line(limb,sign*5,limb+1,0,ink,3)
     line(tip+1,sign*11,limb+1,sign*5,'#ffce4c');line(limb+1,sign*5,limb+2,0,'#eca939')
   }
   frame(limb-2,-2,5,6,'#bdc9da')
   if(lv>1)for(const d of [-1,1])star(limb,d*7,lv===3?'#ffd367':'#62e9ff',3)
   if(age<wind||fade<.3){
     line(nock,0,nock+16,0,ink,2);line(nock,-1,nock+16,-1,'#ffe8a2')
     poly([nock+16,-3,nock+21,0,nock+16,3],'#fffcee')
     frame(nock-2,-2,5,6,'#bbc7da')
   }else if(release<.7)star(22,0,'#fff4ab',3)
 }else{
   const flare=load*(1-release),thrust=release*fade
   g.rotate(-.7-.38*power+1.08*thrust)
   g.translate(8+thrust*6,0)
   line(-7,0,16,0,ink,4);line(-7,0,16,0,'#ffb443',2)
   frame(-2,-3,6,7,'#b4c7e1');jewel(15,0,lv+2);if(lv>1)star(15,-2,lv===3?'#ffe77a':'#73faff',3)
   if(flare>0){
     glow(15,0,9+17*flare,'#ff7127de')
     for(let j=0;j<5;j++){
       const a=j*1.256+age*17,r=13-8*load
       box(15+r*Math.cos(a),r*Math.sin(a),2,2,'#ffd676')
     }
     oval(15,0,2+4*flare,2+4*flare,'#ff7621');oval(15,0,3*flare,3*flare,'#fff995')
   }
 }
 g.restore()
}
function missile(s,age){
 const spec=weaponStats(s.w,s.lv,s.rank)
 if(!s.w||age<spec.wind)return
 const limit=s.done?s.distance:spec.range
 const d=(age-spec.wind)*spec.speed,elapsed=(d-limit)/spec.speed
 if(elapsed>.24)return
 const x=s.x+s.dx*Math.min(d,limit),y=s.y-14+s.dy*Math.min(d,limit)
 place(x,y,()=>{
   g.rotate(Math.atan2(s.dy,s.dx))
   if(d<limit){
     if(s.w===1){
       line(-26,0,0,0,'#fff7a89d',2);line(-14,0,0,0,ink,3);line(-14,0,0,0,'#ffd35c')
       poly([-3,-3,4,0,-3,3],'#ffffef')
       for(let f of [-1,1])line(-10,0,-15,f*3,'#faf7df',2)
     }else{
       glow(0,0,26,'#fc5e18')
       for(let j=0;j<6;j++)oval(-j*3,Math.sin(j*2+age*30)*2,6-j,6-j,j>2?'#ffac39':'#ff5626')
       oval(0,0,4,4,'#fff9a0')
     }
   }else if(s.w===2){
     const a=cap(elapsed/.24,0,1),r=spec.blast*Math.sqrt(a)
     g.globalAlpha=1-a
     glow(0,0,42,'#ff792bed')
     for(let j=0;j<40;j++){
       const v=j*.157
       oval(Math.cos(v)*r,Math.sin(v)*r,4-a*3,4-a*3,j%2?'#ff8b28':'#ffea62')
     }
     star(0,0,'#fff491',(1-a)*10)
   }else if(limit<spec.range&&elapsed<.1)star(0,0,'#fff8b2',4)
 })
}
const visibleAttacks=new Map()
function drawPlayer(p,t,clock,isLocal,options,m){
 const x=p.sx,y=p.sy
 let s=p.strike,age=Infinity
 const local=isLocal&&options.localStrike
 if(local){
   age=t-local.start
   if(s?.seq!==local.seq){
     s=local
     if(age<attacks[s.w].wind){s.x=p.x;s.y=p.y}
   }
 }else if(s&&clock-s.t<1.2){
   let old=visibleAttacks.get(p.id)
   if(!old||old.seq!==s.seq||old.stamp!==s.t){
     old={seq:s.seq,stamp:s.t,at:t-Math.min(.055,Math.max(0,clock-s.t))}
     visibleAttacks.set(p.id,old)
   }
   age=t-old.at
 }
 const striking=s&&age>=0&&age<attacks[s.w].cool
 const w=striking?s.w:p.weapon,dx=striking?s.dx:p.aimX??p.face,dy=striking?s.dy:p.aimY??0
 const angle=Math.atan2(dy,dx)
 const elapsed=striking?age:-1
 const recoil=striking?Math.sin(Math.PI*cap((age-attacks[w].wind+.04)/.19,0,1))*[4,-2,-3][w]:0
 const u=x+dx*recoil,v=y+dy*recoil
 const gear=()=>place(u,v-14,()=>weaponPose(w,elapsed,angle,striking?s.lv:gearLevel(m,w)))
 if(dy<-.45)gear()
 knight(u,v,t+p.id,p.id,w,p.moving,dx<-.01?-1:dx>.01?1:p.face,true)
 if(dy>=-.45)gear()
 if(s&&age<1.1)missile(s,age)
 if(isLocal&&options.aim){
   if(striking){
     box(x-10,y+5,20,2,ink);box(x-10,y+5,20*age/attacks[w].cool,1,'#ffdb6d')
   }
   const a=Math.atan2(p.aimY||0,p.aimX??p.face)
   place(x,y-14,()=>{
     g.rotate(a)
     const r=36
     poly([r,-5,r+8,0,r,5,r+2,0],ink)
     poly([r+2,-3,r+7,0,r+2,3,r+4,0],striking?'#ffcb58':'#85ffed')
     const reach=weaponStats(p.weapon,gearLevel(m,p.weapon)).range
     if(p.weapon===0){
       for(let j=-4;j<=4;j++)box((reach-1)*Math.cos(j*Math.PI/12),(reach-1)*Math.sin(j*Math.PI/12),1.5,1.5,'#dcfffcad')
     }else for(let i=48;i<=reach;i+=13)box(i,-.5,2,1.5,'#e0fff9b5')
   })
 }
}

function specialMonster(type,t,bob,walk,wind){
 if(type===7||type===8){
   const boss=type===8,beat=Math.sin(t*Math.PI*2*(boss?1:2)),tip=round(beat*10)
   const hide=boss?'#bd343b':'#208885',wing=boss?'#7d2042':'#245976'
   const lit=boss?'#ff8c36':'#67ffe1',horn=boss?'#ffe771':'#cafff4'
   g.translate(0,-31-round(beat*3))
   if(!boss)g.scale(.78,.78)
   for(const d of [-1,1]){
     g.save();g.scale(d,1)
     poly([5,-6,16,-28,25,-34+tip,48,-24+tip,51,6+tip,40,-2+tip,35,9+tip,26,1+tip,16,14,5,6],ink)
     poly([7,-4,18,-26,25,-31+tip,46,-22+tip,48,1+tip,39,-5+tip,34,5+tip,25,-3+tip,15,10,6,4],wing)
     for(const [u,v] of [[7,1],[25,-3+tip],[39,-6+tip],[47,-21+tip]]){
       line(24,-28+tip,u,v,hide,3);line(24,-28+tip,u,v,lit)
     }
     poly([18,-25+tip,24,-39+tip,26,-27+tip],horn)
     frame(6,8,9,12,hide,ink,2)
     for(const x of [7,12])box(x,17,3,5,horn)
     g.restore()
   }
   oval(0,0,15,21,ink);oval(0,0,13,19,hide)
   for(let j=0;j<4;j++)box(-7+j,4+4*j,15-2*j,3,lit)
   for(const d of [-1,1]){
     poly([d*5,-15,d*21,-38,d*18,-16,d*13,-6],ink)
     poly([d*9,-16,d*18,-31,d*15,-14],horn)
   }
   if(boss)for(let i=-1;i<=1;i++)poly([i*7-5,-21,i*8,-33+(i?4:0),i*7+5,-21],lit)
   frame(-15,-23,31,21,hide,ink,2);box(-12,-21,24,3,lit)
   for(const x of [-11,4]){box(x,-14,8,6,ink);box(x+2,-13,4,4,'#ffffa8')}
   frame(-10,-7,21,13,wind?ink:hide,ink,2)
   if(wind)oval(0,1,7,5,boss?'#ff731d':'#2acfcd')
   for(const x of [-8,6])box(x,-5,3,5,horn)
   if(boss&&wind)flame(0,7,t)
   return
 }
 if(type===6){
   // The wing tips move above and below the hinge while the body hovers.
   const beat=Math.sin(t*Math.PI*4),tip=round(beat*10)
   g.translate(0,-20-round(beat*2))
   for(const dir of [-1,1]){
     g.save();g.scale(dir,1)
     poly([5,-1,13,-12+tip,27,-15+tip,22,-5+tip,24,3+tip,15,1+tip/2,12,6,5,2],ink)
     poly([6,-1,14,-10+tip,24,-13+tip,20,-5+tip,21,0+tip,15,-2+tip/2,12,3,6,1],'#9a47c3')
     line(7,-2,15,-10+tip,'#e982f9',2);line(14,-9+tip,20,-1+tip,'#57348e',2)
     poly([3,-4,9,-15,10,-2],ink);poly([6,-6,8,-11,9,-5],'#ff70aa')
     g.restore()
   }
   oval(0,0,10,9,ink);oval(0,-1,8,6,'#594092')
   box(-7,-2,5,3,'#ff594b');box(3,-2,5,3,'#ff594b')
   box(-4,-1,2,2,'#fff792');box(3,-1,2,2,'#fff792')
   for(const x of [-4,3])box(x,4,2,4,'#fff8cc')
   return
 }
 for(const d of [-1,1])frame(d*(5+walk)-3,-9,7,9,'#493345')
 g.translate(0,bob)
 if(type===4){
   frame(-14,-24,27,19,'#894138',ink,2)
   frame(-13,-11,25,5,'#d87726');frame(-4,-13,8,7,'#ffd453')
   for(const d of [-1,1]){
     frame(d*12-6,-25,12,11,'#94513d')
     box(d*12-5,-24,10,3,'#ffb132')
     poly([d*12-3,-26,d*15,-32,d*12+3,-26],'#ffe4ae')
   }
   oval(-1,-32,13,13,ink);oval(-1,-32,11,11,'#b0582f')
   frame(-15,-34,29,6,'#ffa32d');frame(-12,-29,22,6,'#352436')
   box(-9,-28,6,2,'#ff5a25');box(1,-28,6,2,'#ff5a25')
   frame(-4,-46,6,24,'#ffb22d');box(-3,-44,2,20,'#fff5a6')
   place(12,-15,()=>{
     g.rotate(wind?1.05:.2)
     frame(-2,-24,5,32,'#a96736')
     frame(-12,-30,25,14,'#626070',ink,2)
     box(-10,-28,21,3,'#d4d8c9');frame(-5,-31,9,16,'#ca7231')
     box(-2,-23,4,3,'#ffdb56')
   })
 }else{
   poly([-8,-25,8,-25,14,-4,-1,-7,-12,-3],ink)
   frame(-7,-21,14,13,'#215668');box(-4,-19,8,2,'#74e7d1')
   oval(-2,-29,13,13,ink);oval(-2,-29,11,11,'#298a94')
   oval(-2,-27,9,8,'#ece4bb');frame(-8,-25,13,8,'#fff6d3')
   for(const x of [-9,0]){box(x,-29,6,6,ink);box(x+2,-27,3,3,'#ff502a')}
   for(const x of [-6,-2,2])box(x,-21,2,3,'#67525b')
   const hand=wind?8:13
   for(const d of [-1,1]){
     line(12,-16+d*15,20,-16+d*6,ink,4)
     line(12,-16+d*15,20,-16+d*6,'#f7b555',2)
     line(12,-16+d*15,hand,-16,'#ecf6dd')
   }
   frame(19,-22,4,14,'#aa6631');line(hand,-16,26,-16,'#fff8c2',2)
   poly([23,-20,31,-16,23,-12],'#ff6333')
 }
}
function monster(type,x,y,t=0,isRunning=false,wind=0){
  const bob=round(Math.sin(t*(isRunning?10:3))*1.1)
  const walk=isRunning?Math.sin(t*13)*3:0, slime=type===0
  place(x,y,()=>{
    if(type>=4)return specialMonster(type,t,bob,walk,wind)
    if(slime){
      place(0,bob-(isRunning?Math.abs(walk*1.5):0),()=>{
        sprite(-13,-21,[
          '..........kkkkkk..........','........kkppppppkk........','......kkpllllpppppkk......',
          '.....kplllllllppppppk.....','....kplwwwllpppppppppk....','...kplwwwllppppppppppvk...',
          '...kplwwllppppppplpppvk...','..kpllllppppppppppplpvvk..','..kppppppppppppppppppvvk..',
          '.kvppkkppppppppkkppppvvvk.','.kvppkwkkppppkkwkppppvvvk.','.kvppkwwkppppkwwkppppvvvk.',
          'kvvppkwwkppppkwwkppppvvvvk','kvvpppkkppppppkkpppvvvvvvk','kvvvppppppkkppppppvvvvvddk',
          'kvvvvvppppppppppvvvvvvvddk','kddvvvvvvvvvvvvvvvvvvvdddk','.kddddvvvvvvvvvvvvddddddk.',
          '..kkddddddddddddddddddkk..','....kkkkkkkkkkkkkkkkkk....'
        ],{k:ink,p:'#a14cf2',l:'#d77aff',v:'#7934c9',w:'#fff6fa',d:'#522699'})
      })
      return
    }
    const big=type>1,boss=type===3
    for(let i of [-1,1]){
      let X=i*5-2+i*walk
      frame(X-3,-8,6,7,'#935438')
      frame(X-5,-4,8,4,'#563134')
    }
    place(wind*2,bob,()=>{
      if(big){
        frame(-11,-19,23,13,'#566280',ink,2)
        frame(-9,-12,18,5,'#864229');frame(-3,-13,6,6,'#ffd43b')
        frame(6,-19,9,10,'#444764')
        box(7,-18,7,2,'#c4d4da')
      }else{
        frame(-8,-17,17,11,'#693730');box(-6,-14,12,3,'#b26930')
        frame(-4,-11,5,4,'#f8a426');frame(5,-16,5,8,'#78b52a')
      }
      if(!big){
        poly([7,-24,17,-26,15,-22,20,-20,11,-19],ink)
        box(9,-23,6,2,'#ff4731')
      }
      const palette={k:ink,a:boss?'#fa5a48':big?'#439c64':'#77c634',b:boss?'#bb3346':big?'#20715b':'#379447',c:boss?'#ffab58':big?'#81cd70':'#c3ed56',e:'#fff5ab',w:'#fffce6',d:'#264242',r:'#d22929',o:'#ff743a'}
      sprite(-16,-33,[
        '.........kkkkkkkkkk..........','.......kkccccccaaaakk........','......kcccaaaaaaaaaabk.......',
        '.....kcaaaaaaaaaaaaaabk......','....krrrrrrrrrrrrrrrrrrk.....','....koooooooooooorrrrrrk.....',
        '....krrrrrrrrrrrrrrrrrrk.....','kkk.kcaaaaaaaaaaaaaaaabk..kkk','kcckkcaaaaaaaaaaaaaaaabkkkack',
        '.kackkkkkkaaaaakkkkkkaaaacbk.','..kbkaeekkkaakkkeekaabbabbk..','...kkaewkkaaaakkwekaaabbbk...',
        '....kaekkaaacaaakkeaaabkk....','....kbaaaacacaaaaaaaabk......','...kaaaaabbbaaaaaaaabbk......',
        '...kbaakkkkkkkkkkaaabbk......','....kbakwkkkkkkwkaaabk.......','.....kbawaaaaaawabbbk........',
        '......kkbbbbbbbbbbkk.........','........kkkkkkkkkk...........'
      ],palette)
      if(big){
        oval(-2,-31,12,7,ink);oval(-2,-31,10,5,boss?'#9c2345':'#636681')
        frame(-15,-31,26,5,boss?'#f59628':'#8da1b8')
        box(-14,-30,22,1,'#fdfbb3');frame(-5,-38,5,12,boss?'#ffdc3a':'#bcd4cc')
        for(let i of [-1,1]){
          poly([i*7-2,-32,i*15-2,-41,i*16-2,-34,i*12-2,-28],ink)
          poly([i*8-2,-32,i*14-2,-38,i*14-2,-34,i*12-2,-30],'#ffe48c')
        }
      }
      const X=-10-wind*5
      if(big){
        line(X+1,-6,X-5,-26,ink,4);line(X+2,-6,X-4,-26,'#913e28',2)
        frame(X-11,-26,14,10,'#99aec3',ink,2);box(X-9,-24,2,6,'#faffeb')
        frame(X-6,-26,5,10,'#eea032')
      }else{
        line(X,-9,X-8,-19,ink,4);line(X,-9,X-7,-18,'#d0e5de',2)
        line(X,-14,X-5,-9,ink,2);line(X,-14,X-4,-10,'#fbb836')
      }
      frame(X-1,-11,6,6,palette.a)
    })
  },[1,1,1.25,1.85][type])
}
function star(x,y,c,r=2){
  box(x-r,y,r*2+1,1,c);box(x,y-r,1,r*2+1,c);box(x,y,1,1,'white')
}
function chest(x,y){
  place(x,y,()=>{
    oval(0,1,14,3,'#23382b88')
    frame(-10,-13,21,15,'#8c4928',ink,2)
    frame(-10,-11,21,6,'#ed9a28')
    for(let i of [-8,6]){box(i,-12,3,12,'#f9b324');box(i,-12,1,12,'#ffee83')}
    box(-8,-12,16,1,'#ffdf69');frame(-2,-7,5,6,'#ffdb42');box(0,-5,1,2,ink)
  })
}
function logs(x,y){
  oval(x,y,15,4,'#33452b66')
  for(let [a,b] of [[0,-6],[7,0],[-3,0]]){
    let X=x+a,Y=y+b
    line(X-9,Y-11,X-4,Y-8,ink,8);line(X-8,Y-10,X-3,Y-7,'#8e482b',6)
    line(X-6,Y-10,X-2,Y-8,'#db8640',2)
    oval(X,Y-4,5,5,'#4f2720');oval(X,Y-4,4,4,'#ffd17a');oval(X,Y-4,2,2,'#a86330')
    box(X,Y-4,1,1,'#ffcd73')
  }
}
function stonePile(x,y){
  rock(x-2,y-2,11);rock(x+7,y+1,6);rock(x-9,y+1,5)
  line(x-7,y-9,x-4,y-12,'#f0f7f7',2);box(x+6,y-4,4,1,'white')
}
function crystals(x,y){
  oval(x,y,13,4,'#36454199');jewel(x-6,y-6,3);jewel(x+5,y-5,4);jewel(x,y-11,6)
}
function terrain(){
 seed=821
 g.translate(W/2,H/2)
 box(-W/2,-H/2,W,H,'#77bb41')
 for(let i=0;i<2980;i++){
  let x=rand(-W/2,W/2),y=rand(-H/2,H/2),r=rand(6,44)
  const c=pick(['#91c745','#85c243','#69af3a','#68ad40','#84c63f','#99cd48','#71b638'])
  oval(x,y,r,r*.57,c)
  for(let j=0;j<9;j++)oval(x+rand(-r,r),y+rand(-r/2,r/2),rand(3,14),rand(3,9),c)
 }
 for(let i=0;i<66800;i++){
  let x=rand(-860,860),y=rand(-650,650),c=pick(['#bbe24e','#6fa734','#a4da4a','#d0e857','#579e38','#86c833','#a4d637'])
  box(x,y,rand(1,4),1,c)
  if(i%3===0){box(x-1,y-1,1,1,c);box(x+1,y-2,1,2,c)}
 }
 for(let i=0;i<820;i++){
   let x=rand(-760,760),y=rand(-570,570)
   for(let j=0;j<rand(2,6);j++)flower(x+rand(-10,10),y+rand(-6,6))
 }
 // Cart tracks through the clearing.
 for(let j=0;j<2;j++)for(let n=0;n<4;n++){
   const r=[20,17,15,11][n],c=['#a8bc40','#cd9b45','#e7b655','#f4c76d'][n]
   for(let i=-800;i<=800;i++){
     let a=Math.sign(i)*Math.max(0,Math.abs(i)-100)
     let off=Math.sin(a/41)*10+Math.sin(a/17)*3
     if(j===1)box(i,off-r+rand(-2,2),1,r*2+rand(-2,2),c)
     else box(off-r+rand(-2,2),i,r*2+rand(-2,2),1,c)
     if(n===3){
       let b=off+pick([-1,1])*rand(4,15)
       box(j===1?i:b,j===1?b:i,rand(1,4),rand(1,2),pick(['#efb658','#ffe18a','#e9aa51']))
     }
   }
 }
 for(let i=0;i<1300;i++){
  let x=rand(-88,88),y=rand(-88,88)
  if(Math.hypot(x,y)<44||Math.abs(x)>74||Math.abs(y)>74){
   let c=pick(['#ddac4f','#e4ad51','#f2bc60','#ecb75b'])
   oval(x,y,rand(1,7),rand(1,4),c)
  }
 }
 for(let [x,y] of [[224,-94],[-240,96],[233,171],[-310,-118],[409,-416],[-591,295],[-412,394],[612,227],[246,-402],[-312,-447],[-633,-337]]){
   for(let k=0;k<4;k++)for(let j=-32;j<33;j++){
     let h=Math.sqrt(1-(j/33)**2)*(27-2*k)
     let X=x+j,Y=y+Math.sin(j/11)*4
     box(X,Y-h,1,2*h,['#d1bc5c','#366262','#7cf0de','#38b9d6'][k])
   }
   for(let j=0;j<45;j++){
    let X=x+rand(-25,25),Y=y+rand(-10,10)
    box(X,Y,rand(2,7),1,pick(['#96f4ea','#56dcf4','#38abcf']))
    if(j%9===0){oval(X,Y,5,3,'#247869');oval(X,Y-1,4,2,'#78c83d');box(X,Y-3,2,2,'#ffbbdc')}
   }
 }
 // Rings of varied tree silhouettes and small undergrowth.
 let forest=[]
 for(let i=0;i<1350;i++){
   let x=rand(-945,945),y=rand(-756,756)
   if(Math.abs(x)>780||Math.abs(y)>594)forest.push([x,y,rand(48,82)])
 }
 for(let i=0;i<820;i++){
   let x=rand(-759,759),y=rand(-570,570)
   if(Math.abs(x)<52||Math.abs(y)<45||Math.hypot(x,y)<144)continue
   if(sites.some(s=>Math.abs(x-s.x)<32&&y-s.y>-5&&y-s.y<62))continue
   forest.push([x,y,rand(26,54)])
 }
 for(let [x,y] of [[-123,-89],[-146,-104],[-174,-101],[-114,119],[-145,128],[-77,159],[135,-81],[160,-89],[159,88],[118,150],[140,154],[180,144],[85,-110],[110,-114],[-87,-137],[70,181],[-182,76],[213,-12]]){
   forest.push([x,y,rand(35,54)])
 }
 const cache=new Map()
 for(let [x,y,h] of forest.sort((a,b)=>a[1]-b[1])){
   let full=Math.abs(x)>750||Math.abs(y)>552||rnd()<.38
   let key=round(h/5)+(full?30:0)
   if(!cache.has(key))cache.set(key,paint(140,128,()=>{
   let x=70,y=111
   for(let i=0;i<3;i++)bush(x+rand(-18,18),y+rand(-4,3),rand(6,14),pick([0,1,2]))
   if(full)tree(x,y,h)
   else pine(x,y,h+9,pick([['#513931','#084846','#126054','#238457'],['#513931','#13513e','#17764d','#40a240']]))
   }))
   g.drawImage(cache.get(key),x-70,y-111)
 }
 for(let [x,y,k] of [[-128,-57,0],[124,36,0],[114,-105,2],[78,125,1],[-112,136,1],[-59,-134,2],[105,116,0],[-91,112,2],[203,12,2],[-205,23,1],[-108,38,0],[52,116,2]]){
   bush(x,y,9,k);bush(x+10,y,5,1);flower(x-4,y+3);flower(x+2,y+1)
 }
 for(let [x,y] of [[-127,32],[146,68],[-50,109],[45,-113],[101,133],[-185,-43],[-177,-26],[82,124],[-113,-50]]){
  for(let i of [0,6]){box(x+i,y+i/2-4,2,5,'#fff5bc');oval(x+i,y+i/2-5,3,2,'#df3623');box(x+i,y+i/2-6,1,1,'#fff')}
 }
 for(let [x,y] of [[-114,103],[104,-117],[-100,-122],[145,93],[-172,48]])fence(x,y,2)
 for(let [x,y] of [[-45,-41],[39,34],[55,-36],[-65,59],[29,64],[-112,54],[111,-51]]){
  rock(x,y,5);flower(x+7,y+1)
 }
}
function hall(l,t){
 const old=seed;seed=12
 oval(1,11,41,13,'#49383460')
 stone(-26,-18,52,35)
 trim(-26,13,52)
 for(let i=0;i<5;i++){
   let y=-36+i*4,w=19+i*3
   frame(-w,y,w*2,7,'#2c71c9',ink)
   box(-w+1,y+1,2*w-2,2,'#63baff')
   for(let j=-w+2;j<w-4;j+=6)box(j,y+2,1,3,'#234280')
 }
 tower(-25,-19,15,37);tower(25,-19,15,37)
 tower(0,-37,20,33);flag(0,-62,t)
 stone(-13,-6,26,25);battlement(-13,-11,26)
 oval(0,6,9,9,ink);box(-9,6,19,14,ink)
 for(let i=-2;i<3;i++){
   let Y=1+Math.abs(i)
   box(i*3-1,Y,2,19-Y,'#915031');box(i*3-1,Y,1,19-Y,'#c57a44')
 }
 for(let y of [9,15]){box(-7,y,15,2,'#392932');box(-5,y,1,1,'#ffcea0');box(5,y,1,1,'#ffcea0')}
 frame(-3,-9,7,6,'#f1a429');box(-2,-8,5,2,'#ffec8a')
 box(-10,20,21,2,'#645c63');box(-12,22,25,2,'#b5a491')
 for(let x of [-16,16])flame(x,12,t+x)
 if(l>1)for(let x of [-25,25])flag(x,-38,t,0)
 if(l>=3){banner(-25,-9);banner(25,-9)}
 if(l>=4)jewel(0,-22,5)
 seed=old
}
function rampart(s,b){
 if(!b.lv){rock(s.x,s.y,5);return}
 const vertical=s.side%2,lv=b.lv
 const pos=(i)=>[s.x+(vertical?0:i),s.y+(vertical?i:0)]
 if(b.variant===1){
   const h=13+lv*3
   for(let i=0;i<6;i++){
     let [x,y]=pos(i*10-25)
     oval(x+2,y+2,8,4,'#2e314a72')
     frame(x-6,y-h,13,h+3,'#52566f',ink)
     for(let j=0;j<lv+1;j++){
       const Y=y-4-j*5
       frame(x-5,Y,11,6,(i+j)%2?'#818da6':'#a4adbf','#3a435f')
       box(x-4,Y+1,8,1,'#d2dbe0')
     }
     frame(x-6,y-h-3,13,6,'#aab6c7',ink)
     box(x-5,y-h-2,10,2,'#edf2ee')
     if(i%2===0||i===5){
       frame(x-5,y-h-8,10,7,'#8995ac',ink)
       box(x-4,y-h-7,8,2,lv===3?'#fff398':'#d4dde9')
     }
   }
   return
 }
 for(let k=-26;k<=26;k+=vertical?5:8){
   let [x,y]=pos(k),h=13+lv*3+(Math.abs(k)>20?3:0)
   const pal=b.variant===2?['#321e29','#724032','#ab6132','#eeb562']:lv===1?['#462633','#91522a','#d48439','#f6b858']:lv===2?['#352643','#606581','#8896a7','#d0d7de']:['#2a1b40','#4c4a7b','#577ac4','#85d5fc']
   oval(x+3,y+1,7,4,'#4d332951')
   frame(x-4,y-h,9,h+3,pal[1],pal[0])
   box(x-3,y-h,3,h,pal[2]);box(x+3,y-h+2,1,h-1,'#2b1e315e')
   oval(x,y-h,4,3,pal[0]);oval(x,y-h,3,2,pal[3]);box(x-1,y-h,3,1,pal[2])
   if(b.variant===2){
     const dir=(k+26)%(vertical?10:16)?-1:1
     poly([x-4,y-h,x+dir*6,y-h-10,x+4,y-h+2],ink)
     poly([x-2,y-h,x+dir*5,y-h-8,x+2,y-h+1],'#fee9bb')
     line(x-4,y-6,x+5,y-h+3,'#385028',4)
     box(x-3,y-8,4,3,'#95c93f')
     poly([x+dir*3,y-9,x+dir*11,y-14,x+dir*4,y-5],'#ffe3a5')
   }
   if(!vertical)for(let off of [4,11]){
     box(x-4,y-off,9,3,lv===3?'#eda729':pal[0]);box(x-4,y-off,9,1,lv===3?'#ffe985':pal[2])
     box(x,y-off+1,1,1,'#f5da99')
   }
 }
}
function turret(s,b,t){
 place(s.x,s.y,()=>{
  if(!b.lv){
   oval(0,1,13,8,'#574b3488');oval(0,0,12,7,'#756459')
   oval(0,-1,11,6,'#c0b483');oval(0,-1,9,5,'#68573a')
   box(-1,-5,3,8,'#fff5ac');box(-4,-2,9,2,'#fff5ac')
   return
  }
  let old=seed;seed=72;oval(3,1,14,5,'#41353562')
  stone(-8,-22,16,22);trim(-10,-4,20);trim(-10,-23,20)
  windowSlit(0,-18);frame(-7,-36,15,13,'#573737')
  box(-3,-32,7,7,'#83ce4b');box(-2,-30,5,3,'#ffd792')
  roof(0,-34,24,15,b.variant?2+b.variant:b.lv>1?2:0)
  if(b.variant){
    const ice=b.variant===1,accent=ice?'#7ff6ff':'#ff9730'
    frame(-9,-24,19,5,accent)
    for(let i=0;i<b.lv;i++)box(-6+i*5,-23,3,3,'#fffbd5')
    if(ice){
      poly([0,-64,7,-54,0,-44,-7,-54],ink)
      poly([0,-62,5,-54,0,-46,-5,-54],'#51e7fc')
      poly([0,-62,0,-48,-5,-54],'white')
      star(-9,-48,'#e6ffff',3)
    }else{frame(-5,-52,11,5,'#66453c');flame(0,-52,t)}
  }else if(b.lv>2)jewel(0,-53+Math.sin(t),4)
  seed=old
 })
}
function torch(x,y,t){
 frame(x-2,y-14,5,15,'#a36237');frame(x-4,y-15,9,5,'#564150');flame(x,y-14,t)
}
function blade(){
 line(4,24,24,4,ink,5);line(6,24,24,6,'#dbeaf3',3)
 poly([11,15,21,4,30,1,27,10,16,21],ink)
 poly([12,16,22,5,28,3,26,9,16,19],'#a9d6ea')
 line(13,16,26,4,'white',2)
 line(6,14,16,24,ink,5);line(7,15,17,25,'#ffc446',3)
 frame(2,24,7,7,'#fd9929')
}
// Small pixel emblems used on the deck and in dialogs.
function swordBadge(){
  for(let i of [-1,1]){
    line(15,19,15+i*11,4,ink,4)
    line(16,19,16+i*11,5,'#d7edff',2)
    line(16+i*3,18,16+i*11,27,ink,4)
    line(16+i*3,18,16+i*11,27,'#ca7a32',2)
    line(16+i*6,25,16+i*11,20,ink,4)
    line(16+i*6,25,16+i*11,20,'#ffe051',2)
  }
  for(let [r,y,c] of [[13,29,ink],[11,27,'#d38122'],[10,25,'#ffed7a'],[8,23,'#164396'],[7,22,'#2c74db']]){
    poly([16,30-y,16+r,33-y,16+r,17,16+r*.65,y-3,16,y+1,16-r*.65,y-3,16-r,17,16-r,33-y],c)
  }
  poly([16,8,23,10,23,17,20,19,16,23],'#1d54aa')
  poly([16,9,18,13,21,15,18,16,16,21,14,16,11,15,14,13],'#fff7b9')
}
function coin(){
  oval(8,8,8,8,'#3a1e28');oval(8,8,7,7,'#d27913');oval(8,7,7,6,'#ffbd1c')
  oval(8,7,5,5,'#ec8b10');oval(8,8,4,4,'#ffb414')
  line(2,5,6,1,'#fffa83',2);box(6,1,5,2,'#ffeb5d')
  box(6,5,4,6,'#e17d11');box(7,5,2,5,'#fff069')
  box(11,12,2,1,'#fff287');box(12,10,2,2,'#fff287')
}
function bow(){
  line(7,3,27,23,'#e7f6ff')
  for(let [c,w] of [[ink,5],['#92411f',3],['#f49f31',2]]){
    line(6,3,3,15,c,w);line(3,15,14,26,c,w)
    line(14,26,26,23,c,w)
  }
  line(7,3,4,13,'#ffe365');line(16,26,26,23,'#ffd150')
  line(3,15,10,23,ink,5);line(3,15,10,23,'#22824c',3)
  line(6,22,25,3,ink,4);line(7,23,26,4,'#ffffca',2)
  for(let [i,c] of [[0,ink],[2,'#cce5e9']])poly([16+i,7,31-i,1+i,26,16-i,23,10],c)
  poly([19,7,29,3,23,8],'#fff')
  poly([1,23,8,17,9,24,15,25,8,31,2,30],ink)
  poly([3,24,7,20,7,25,12,26,8,29,3,29],'#76ef4b')
  line(3,28,10,21,'#239946')
}
function wand(){
  line(3,26,18,11,ink,5);line(4,27,19,12,'#9c5534',3)
  line(4,27,19,12,'#f5974a')
  for(let i of [4,11,15])line(i,29-i,i+3,32-i,'#ffe169',2)
  for(let [r,c] of [[11,ink],[9,'#f68b1f'],[8,'#ffda42'],[6,'#7534c2']])oval(20,12,r,r,c)
  box(20,0,12,13,'rgba(0,0,0,0)')
  jewel(21,10,5);star(7,8,'#f6baff',3);star(25,24,'#ffe7fa')
}
function wall(){
  for(let [x,y] of [[8,3],[2,9],[17,11]]){
    frame(x,y,14,19,'#55668b',ink,2)
    for(let j=0;j<4;j++){box(x+2,y+3+j*3,9,2,'#9ca9be');box(x+2+j%2*3,y+3+j*3,4,2,'#d1dddf')}
    frame(x-1,y,16,6,'#b7c7d5')
    for(let i=0;i<3;i++)frame(x-1+i*6,y-2,4,5,'#e6f8ff')
  }
  poly([15,13,23,15,22,25,15,31,8,25,7,15],ink)
  poly([15,15,21,16,20,24,15,29,10,24,9,16],'#ffc22a')
  poly([15,16,20,17,19,23,15,27,11,23,10,17],'#3676fa')
  box(14,18,2,6,'#fffbc2');box(12,20,6,2,'#fffbc2')
}
const iconFns={
 crest:[32,swordBadge],gold:[17,coin],wall:[32,wall],bow:[32,bow],wand:[32,wand],
 heart:[17,()=>sprite(0,1,[
   '..kkkkk...kkkkk..','.krrrwrkkkrrrrrk.','krwwwprrkrppprrdk','krwwprrrprrrrrrdk',
   'krwprrrrrrrrrrrdk','krrrrrrrrrrrrrddk','krrrrrrrrrrrrdddk','.krrrrrrrrrrdddk.',
   '..krrrrrrrrdddk..','...krrrrrrdddk...','....krrrrdddk....','.....krrdddk.....',
   '......kdddk......','.......kdk.......','........k........'
 ],{k:'#431a33',r:'#ff434f',p:'#ff7770',w:'#fff2dd',d:'#b31937'})],
 cup:[20,()=>{
   for(let i of [1,12]){frame(i,4,7,6,'#ef9c13');box(i+2,6,3,2,'#39415d')}
   frame(7,11,6,5,'#e39324');frame(4,15,12,4,'#ffcb43')
   poly([3,1,16,1,15,10,12,13,7,13,4,10],ink)
   poly([4,2,15,2,14,10,11,12,8,12,5,10],'#e89310')
   box(5,3,8,6,'#ffc022');box(4,2,12,1,'#fff477');box(6,4,2,4,'#ffef71')
   box(8,9,4,2,'#ffc603')
 }],
 flag:[18,()=>{frame(2,1,3,16,'#ffda74');poly([5,2,16,2,13,6,16,10,5,10],'#71beff');box(5,3,2,7,'#3984ea')}],
 hammer:[20,()=>{
   line(2,16,12,6,ink,4);line(3,16,13,6,'#dc8744',2)
   line(7,2,14,9,ink,5);line(8,2,14,8,'#a0b1d0',4)
   line(8,2,14,8,'#e4f5ff',2);line(13,12,17,8,'#879ab7',2)
 }],
 bolt:[18,()=>{poly([9,0,15,0,11,6,16,6,4,18,7,10,2,10],'#ffd145');line(8,4,4,9,'#fff492')}],
 swords:[23,()=>{
   for(let i=0;i<=1;i++){
     g.save();if(i){g.translate(23,0);g.scale(-1,1)}
     poly([1,1,7,2,17,13,13,17,2,7],'#1a2033')
     line(4,4,14,14,'#eefbff',2);line(3,3,14,14,'#96b1c6')
     line(14,14,19,19,ink,4);line(15,15,20,20,'#ab5930',2)
     line(11,17,17,11,ink,4);line(12,18,18,12,'#ffe65e',2)
     g.restore()
   }
 }]
}
const icons={}
for(let [key,[sz,fn]] of Object.entries(iconFns))icons[key]=paint(sz,sz,fn).toDataURL()
for(let i=0;i<9;i++)icons['unit'+i]=paint(60,60,()=>place(i===5?24:i===4?27:i>=6?30:34,i>=7?45:i===0?49:57,()=>monster(i,0,0),[1.7,1.5,1.02,.70,1.04,1.12,1.02,.71,.56][i])).toDataURL()
const symbol=(id,size=20)=>'<img draggable="false" width="'+size+'" height="'+size+'" src="'+icons[id]+'" alt="">'
icons.forge=paint(36,36,()=>{
 frame(6,29,24,6,'#925331');frame(11,23,14,8,'#546382')
 poly([0,15,35,15,33,22,24,26,8,26,1,20],ink)
 poly([2,17,33,17,31,21,22,24,10,24,4,20],'#7a94b4')
 box(3,17,30,2,'#d3f5ff');box(13,24,7,6,'#99afc2')
 line(30,2,16,15,ink,5);line(30,3,16,16,'#b86731',3)
 place(23,9,()=>{g.rotate(.74);frame(-8,-5,16,9,'#a7bed8');box(-7,-4,14,2,'white')})
 star(9,9,'#ffde52',5)
}).toDataURL()
icons.coin=paint(24,24,()=>{
 oval(12,12,10,10,'#402339');oval(12,12,9,9,'#d27318')
 oval(12,10,8,8,'#fff77a');oval(12,11,7,7,'#ffc329')
 box(10,7,4,9,'#c07515');box(10,7,3,7,'#fff196');box(6,6,3,2,'#fffdf0')
}).toDataURL()
const shapes={
 shuffle:'M3 6h3q3 0 6 6t6 6h3m-4-4 4 4-4 4M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-4-4 4 4-4 4',
 sound:'M2 9h4l5-5v16l-5-5H2z M15 8q4 4 0 8 M18 5q7 7 0 14',
 mute:'M2 9h4l5-5v16l-5-5H2z M16 9l6 6m0-6-6 6',
 guide:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 undo:'M4 10h11a5 5 0 010 10H9 M9 5l-5 5 5 5',
 redo:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
 down:'M6 9l6 6 6-6',
 up:'M5 12l7-6 7 6M5 19l7-6 7 6',
 cross:'M5 5l14 14M19 5L5 19',
 pause:'M8 5v14M16 5v14',
 plus:'M12 5v14M5 12h14',
 fast:'M3 6l7 6-7 6z M13 6l7 6-7 6z',
 play:'M5 3v18l15-9Z',
 check:'M4 12l5 5L20 6'
}
function glyph(key,size=20){
  return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="'+(['fast','play'].includes(key)?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(key==='pause'?5:2.3)+'" stroke-linecap="square" stroke-linejoin="round"><path d="'+shapes[key]+'"/></svg>'
}
for(let [name,fn] of Object.entries({wood:()=>logs(16,25),rock:()=>stonePile(16,23),gem:()=>crystals(16,26),sword:blade,chest:()=>chest(16,24),player:()=>knight(15,31,0)}))icons[name]=paint(32,32,fn).toDataURL()
for(let variant=0;variant<3;variant++){
 icons['wall'+variant]=paint(36,32,()=>place(18,24,()=>rampart({x:0,y:0,side:0},{lv:1,variant}),.54)).toDataURL()
 icons['tower'+variant]=paint(36,36,()=>place(18,34,()=>turret({x:0,y:0},{lv:1,variant},0),.51)).toDataURL()
}
icons.wallBuild=paint(36,32,()=>place(18,24,()=>rampart({x:0,y:0,side:0},{lv:1}),.54)).toDataURL()
icons.towerBuild=paint(36,36,()=>place(18,33,()=>turret({x:0,y:0},{lv:1},0),.6)).toDataURL()
export {symbol,glyph}
// Static scenery is rendered once from terrain() for all clients.
const map=new Image()
map.src='terrain.webp?v=11'
let fallback
map.onerror=()=>{fallback=paint(W,H,terrain)}
const cacheArt=new Map()
function cached(key,w,h,x,y,draw){
 let pic=cacheArt.get(key)
 if(!pic){pic=paint(w,h,draw);cacheArt.set(key,pic)}
 g.drawImage(pic,round(x),round(y))
}
function drawPiece(s,t){
 if(s.kind==='wall')cached('wall'+(s.variant||0)+'-'+s.side+'-'+s.lv,78,94,s.x-39,s.y-60,()=>rampart({x:39,y:60,side:s.side},s))
 else cached('tower'+(s.variant||0)+'-'+s.lv,42,78,s.x-21,s.y-68,()=>turret({x:21,y:68},s,t))
}
function outline(s,c){
 let [w,h]=size(s)
 box(s.x-w,s.y-h,2*w,2*h,c+'55')
 box(s.x-w,s.y-h,2*w,1,c);box(s.x-w,s.y+h,2*w,1,c)
 box(s.x-w,s.y-h,1,2*h,c);box(s.x+w,s.y-h,1,2*h+1,c)
}
function ghost(s,valid,t){
 let color=valid?'#6effad':'#ff6556'
 if(s.kind==='tower'){
   g.save();g.strokeStyle=color;g.lineWidth=1;g.setLineDash([3,3])
   g.beginPath();g.arc(s.x,s.y,towerRange(s),0,Math.PI*2);g.stroke();g.restore()
 }
 g.save();g.globalAlpha=.74;drawPiece({...s,lv:1},t);g.restore()
 outline(s,color)
 let y=s.y-(s.kind==='tower'?62:32)
 oval(s.x,y,7,7,ink);oval(s.x,y,6,6,color)
 if(valid){line(s.x-4,y,s.x-2,y+2,ink,2);line(s.x-2,y+2,s.x+3,y-3,ink,2)}
 else {line(s.x-3,y-3,s.x+2,y+2,ink,2);line(s.x+2,y-3,s.x-3,y+2,ink,2)}
}

let scale=2,cx=0,cy=0,camX=0,camY=0
export function coords(x,y){return {x:(x-innerWidth/2)/scale+camX,y:(y-innerHeight/2)/scale+camY}}
export function spot(x,y,w=innerWidth,h=innerHeight){return [(x-camX)*scale+w/2,(y-camY)*scale+h/2]}
function textBar(x,y,w,hp,max,c){
 frame(x-w/2,y,w,5,'#431630')
 box(x-w/2+1,y+1,(w-2)*hp/max,3,c)
}
function glow(x,y,r,color){
 const gradient=g.createRadialGradient(x,y,0,x,y,r)
 gradient.addColorStop(0,color);gradient.addColorStop(1,'transparent')
 box(x-r,y-r,r*2,r*2,gradient)
}
// Lanterns, striped awning and an animated coin above the night market.
function marketStall(s,t,focused){
 place(s.x,s.y,()=>{
   oval(0,1,29,8,'#14182988')
   glow(0,-18,54,'#ffd46972')
   frame(-20,-31,40,32,'#5c3431')
   frame(-15,-25,30,20,'#30233c')
   for(const x of [-18,16])box(x,-25,3,23,'#ce894b')
   for(let i=0;i<7;i++){
     const x=i*7-24
     poly([x,-23,x+6,-23,(x+6)*.76,-37,x*.76,-37],i%2?'#ffdc91':'#b6404b')
     frame(x-1,-24,9,6,i%2?'#fff3b4':'#f96358')
     box(x,-19,7,2,i%2?'#eba254':'#9d3348')
   }
   frame(-19,-38,39,4,'#ec9949')
   frame(-22,-8,45,10,'#935239')
   box(-20,-7,41,2,'#ffd471')
   for(const x of [-21,21]){
     frame(x-3,-17,7,9,'#ff9b45')
     box(x-1,-15,3,4,'#fff2a5')
   }
   for(const x of [-11,-6,6,11])oval(x,-10,3,2,x<0?'#96acc5':'#aa74ef')
   oval(0,-13,5,5,'#e8ab78');box(-5,-17,11,3,'#5ec0b4')
   box(-2,-13,1,2,ink);box(2,-13,1,2,ink)
   const h=-50+Math.sin(t*3)*2
   oval(0,h,9,9,ink);oval(0,h,7,7,'#f49825');oval(0,h-1,6,6,'#ffdf51')
   box(-1,h-4,3,7,'#bf6819');star(6,h-6,'#fff4aa',2)
   if(focused)box(-21,5,43,2,'#fff18c')
 })
}
const iconsByNode=[logs,stonePile,crystals,chest]
const oldPositions=new Map()
let lastScene=null
export function draw(m,me,t,dt,highlight,goal,home=false,zoom=1,blueprint=null,options={}){
 const view=options.view,screen=view?.canvas||mainScreen
 const scene=view?.scene??(home?'home':'play')
 if(lastScene!==scene){lastScene=scene;oldPositions.clear();visibleAttacks.clear()}
 g=screen.getContext('2d')
 const ratio=innerWidth/innerHeight,short=innerWidth<720
 scale=home?(short?Math.min(innerWidth/310,innerHeight/290):Math.min(innerWidth/532,innerHeight/304)):cap(Math.min(innerWidth/479,innerHeight/333),1.35,3.4)*zoom
 scale=Math.max(scale,innerWidth/(home?1060:1000),innerHeight/900)
 if(view)scale=view.scale
 let width=round((view?.w||innerWidth)/scale),height=round((view?.h||innerHeight)/scale)
 if(screen.width!==width||screen.height!==height){
   screen.width=width;screen.height=height;g.imageSmoothingEnabled=false
 }
 let a=1-Math.exp(-dt*(view?12:19))
 const age=m.sampleTime==null?0:t-m.sampleTime+.045
 for(let p of [...m.players,...m.enemies]){
   let key=(p.weapon==null?'e':'p')+p.id
   const here=p===me&&!view
   const point=here||!age?p:screenPoint(p,age)
   let prev=oldPositions.get(key)||point
   if(here||dist(prev,point)>88)prev=point
   p.sx=prev.x+(point.x-prev.x)*a;p.sy=prev.y+(point.y-prev.y)*a
   oldPositions.set(key,{x:p.sx,y:p.sy})
 }
 if(oldPositions.size>400)oldPositions.clear()
 camX=home?(short?0:-width*.166):cap(me?.sx||0,-W/2+width/2,W/2-width/2)
 camY=home?(short?height*.24:-3):cap(me?.sy||0,-H/2+height/2,H/2-height/2)
 cx=round(width/2-camX);cy=round(height/2-camY)
 g.save();g.translate(cx,cy)
 if(fallback||map.naturalWidth){
   const sx=W/2-cx,sy=H/2-cy
   g.drawImage(fallback||map,sx,sy,width,height,-cx,-cy,width,height)
 }
 else box(-cx,-cy,width,height,'#53894b')
 let sky=home?0:m.phase==='night'||m.phase==='lost'?1:m.phase==='day'?cap((9-m.left)/9,0,1):0
 const lamps=home?[[-23,92],[23,92],[-89,-88],[89,-88],[-89,88],[89,88]]:[[-31,23],[31,23]]
 // Resources, structures and their placement guides
 for(let i=0;i<sites.length;i++){
   const s=sites[i],b=m.build[i]
   if(Math.abs(s.x-camX)>width/2+60||Math.abs(s.y-camY)>height/2+85)continue
   if(s.kind==='node'){
     if(b.ready>m.clock)continue
     cached('node'+s.item,40,40,s.x-20,s.y-30,()=>iconsByNode[s.item](20,30))
     if(Math.sin(t*3+i)>.32)star(s.x+7,s.y-18+Math.sin(t*3),s.item===2?'#ffe0ff':'#fff795',2)
   }else{
     cached('hall'+b.lv+'-'+(Math.floor(t*6)%12),104,124,-52,-95,()=>place(52,95,()=>hall(b.lv,t)))
     if(b.hp<b.max)textBar(0,-92,56,b.hp,b.max,'#ff7d45')
   }
 }
 for(const s of m.pieces){
   if(Math.abs(s.x-camX)>width/2+44||Math.abs(s.y-camY)>height/2+72)continue
   drawPiece(s,t)
   if(s.hp<s.max)textBar(s.x,s.y-(s.kind==='wall'?(s.side?56:31):60),28,s.hp,s.max,'#ff7d45')
   if(blueprint||highlight===s.id)outline(s,highlight===s.id?'#ffe375':'#baf0fc')
   if(s.kind==='tower')lamps.push([s.x,s.y-8])
 }
 for(let [x,y] of lamps)if(home||Math.abs(x)===31&&y===23)torch(x,y,t)
 if(home){
   for(let x of [-88,88]){frame(x-1,-114,3,27,'#844b35');flag(x,-114,t)}
   chest(-46,23);logs(42,19)
   for(let [x,y,n] of [[117,-19,0],[145,-7,1],[156,11,0],[125,124,1],[-46,-147,0]]){oval(x,y,12,3,'#312b324f');monster(n,x,y,t+x)}
 }
 if(sky>0){
   g.save();g.globalAlpha=sky
   box(-cx,-cy,width,height,'#071449a3')
   g.globalCompositeOperation='lighter'
   for(let [x,y] of lamps)glow(x,y-16,47,'#ed8b275e')
   glow(0,-18,97,'#ffc47344')
   for(let p of m.players)glow(p.x,p.y-10,68,'#c6d8ff66')
   g.restore()
 }
 if(nightShop(m))marketStall(m.shop,t,highlight===m.shop.id)
 if(home||sky<.3){
   g.save();g.globalAlpha=.065
   for(let i=0;i<11;i++){
     let x=-494+i*97+Math.sin(t*.18+i)*14,w=[44,12,33,28][i%4]
     g.fillStyle='#ffe39a';g.beginPath();g.moveTo(x,-400);g.lineTo(x+w,-400)
     g.lineTo(x-247+w,395);g.lineTo(x-247,395);g.fill()
   }
   g.restore()
 }
 for(let j=0;j<62;j++){
    let x=Math.sin(j*91.25)*303+Math.sin(t*.5+j)*10,y=Math.cos(j*17.2)*201+Math.cos(t*.56+j)*5
    if(Math.sin(j+t*2)>.26){if(sky>.4)glow(x,y,6,'#d5ff753f');star(x,y,'#fff594',j%2)}
 }
 if(blueprint?.point?.kind==='tower'||blueprint?.kind==='tower'){
   g.save();g.setLineDash([4,4]);g.strokeStyle='#8edfffab';g.lineWidth=1
   for(const s of m.pieces)if(s.kind==='tower'){
     g.strokeStyle=['#ffe48abf','#7cffffc7','#ff9d67cc'][s.variant||0];g.beginPath();g.arc(s.x,s.y,towerRange(s),0,Math.PI*2);g.stroke()
   }
   g.restore()
 }
 if(goal){star(goal.x,goal.y,'#fffd99',6);oval(goal.x,goal.y,6,2,'#ffffff7d')}
 if(highlight>=0&&m.phase!=='lobby'){
   let s=siteAt(m,highlight),Y=s.y-(s.kind==='core'?91:s.kind==='tower'?64:s.side?58:34)+Math.sin(t*6)*1.5
   poly([s.x-6,Y,s.x+6,Y,s.x,Y+8],ink);poly([s.x-4,Y+1,s.x+4,Y+1,s.x,Y+6],'#ffdc54')
 }
 for(let e of m.enemies){
   let x=e.sx,y=e.sy
   if(Math.abs(x-camX)>width/2+50||Math.abs(y-camY)>height/2+90)continue
   if(e.aim){
     const a=e.aim,shot=cap(1-a.left/.22,0,1)
     g.save();g.strokeStyle='#ff9c64';g.lineWidth=1.5;g.setLineDash([4,4])
     g.beginPath();g.moveTo(x,y-16);g.lineTo(a.x,a.y);g.stroke()
     g.setLineDash([]);g.strokeStyle='#ff533b';g.beginPath();g.arc(a.x,a.y,e.type===8?46:15,0,Math.PI*2)
     if(e.type===8){g.fillStyle='#ff48194a';g.fill();g.lineWidth=3}
     g.stroke()
     g.restore()
     if(shot)star(x+(a.x-x)*shot,y-16+(a.y-y+16)*shot,'#ffdf65',5)
   }
   oval(x,y,[13,15,17,19,17,12,9,17,24][e.type],3,'#1b172977')
   let pose=Math.floor((t+e.id)*12)%12,wind=e.aim||e.cd>.98?1:0
   cached('enemy'+e.type+'-'+pose+'-'+wind,106,100,x-53,y-86,()=>monster(e.type,53,86,pose/12,true,wind))
   textBar(x,y-[27,40,57,81,54,48,52,67,84][e.type],22+Math.min(3,e.type)*5,e.hp,e.max,'#ff6753')
   if(e.raid!=null)star(x-17,y-[25,38,55,79,52,46,50,65,82][e.type],'#ffcf3f',4)
   if(e.frost>0){
     oval(x,y+1,12+e.type*2,3,'#79f3ff9a')
     star(x-9,y-5,'#cdfeff',4);star(x+6,y,'#82fcff',3)
   }
   if(e.burnTicks)flame(x+9,y-9,t+e.id)
   if(e.flash>0)star(x,y-13,'#fff893',5)
 }
 for(let p of m.players){
   if(p.revive){
     const x=p.x,y=p.y-12+Math.sin(t*5)*2
     oval(x,p.y,13,4,'#181932aa');glow(x,y,23,'#69f39a8c')
     frame(x-9,y-9,19,19,'#154236');box(x-2,y-6,5,13,'#82ffac');box(x-6,y-2,13,5,'#82ffac')
     textBar(x,y-15,24,p.revive,12,'#91ffc0');continue
   }
   let x=p.sx,y=p.sy
   if(!home&&me?.id===p.id)oval(x,y,14,4,'#5ffffcb5')
   if(home)knight(x,y,t+p.id,p.id,p.weapon,p.moving,p.face)
   else drawPlayer(p,t,m.clock,p===me,options,m)
   if(!home){
     textBar(x,y-37,24,p.hp,100,colors[p.id])
     if(p.hit)star(x,y-12,'#ff5435',6)
   }
 }
 for(let f of m.effects){
   let elapsed=m.clock-f.t
   if(elapsed<0)continue
   const {type,x,y,u,v}=f
   if(type==='rescue'){
     for(const i of [-1,0,1]){
       const u=x+i*12,v=y-8-(i?0:9)-elapsed*41
       box(u-1,v-4,3,9,'#80ffbb');box(u-4,v-1,9,3,'#80ffbb')
     }
   }else if(type==='supply'){
     for(let i=0;i<5;i++)star(u+12*(i-2),v-50-elapsed*50,'#99ff93',4)
   }else if(type==='smash'||type==='forge'){
     const radius=6+elapsed*36
     for(let j=0;j<9;j++)star(u+Math.cos(j*.698)*radius,v-9+Math.sin(j*.698)*radius,type==='forge'?'#7bf6ff':'#ff8935',3)
   }else if(type==='breath'&&elapsed<.55){
     const k=cap(elapsed*3,0,1)
     line(x,y-28,u,v,'#ff562d',5);line(x,y-28,u,v,'#ffefa2',2)
     for(let j=0;j<18;j++)flame(u+Math.cos(j*.349)*45*k,v+Math.sin(j*.349)*45*k,t+j)
   }else if(type==='bolt'){
     const d=cap(elapsed*8,0,1)
     line(x+(u-x)*d,y-16+(v-y+16)*d,u,v,'#ffc462',2)
     star(u,v,'#ff6746',4)
   }else if(type==='thorn'){
     for(const d of [-1,1])line(u+2*d,v-8,u+12*d,v-16-elapsed*8,'#defa73',2)
   }else if(['tower','ice','fire'].includes(type)){
     const color=type==='ice'?'#6bfaff':type==='fire'?'#ff8b39':'#ffdf78'
     const d=cap(elapsed*5,0,1),X=x+(u-x)*d,Y=y+(v-y)*d-12
     if(elapsed<.24){
       line(X,Y,X+(x-u)*.14,Y+(y-v)*.14,color,3)
       star(X,Y,'#fff',3)
     }else if(type!=='tower'){
       const r=(elapsed-.24)*118
       for(let j=0;j<12;j++)star(u+r*Math.cos(j*.524),v-6+r*Math.sin(j*.524),color,2)
     }
   }else if(['build','loot','hit','die'].includes(type)&&elapsed<.55){
     for(let j=0;j<9;j++)box(u+30*Math.sin(j*53)*elapsed,v-10+28*Math.cos(j*17)*elapsed-4,2,2,type==='hit'?'#ff7151':type==='die'?'#d8a0ff':'#ffe450')
   }
 }
 for(const sig of m.pings||[]){
   const color=colors[sig.id]
   place(sig.x,sig.y,()=>{
     const dy=3*Math.sin(t*7)-21
     g.strokeStyle=color;g.lineWidth=2
     g.beginPath();g.ellipse(0,0,18+dy/5,7,0,0,Math.PI*2);g.stroke()
     poly([-9,dy-12,9,dy-12,9,dy+4,0,dy+13,-9,dy+4],ink)
     poly([-7,dy-10,7,dy-10,7,dy+3,0,dy+10,-7,dy+3],color)
     box(-1,dy-7,3,8,ink);box(-1,dy+3,3,2,ink)
   })
 }
 if(blueprint){
   for(const b of blueprint.queued)ghost(b,true,t)
   if(blueprint.point)ghost(blueprint.point,!blueprint.error,t)
 }
 g.restore()
}
