// Pixel art in world coordinates. These painters share the battlefield's
// palette and canvas primitives, including when painting the upgrade previews.
export function fortifications({box,line,poly,oval,frame,place,roof,roofPals,flag,banner,star,flame,ink}){
 // Masonry, lit edge, accent, emissive highlight, roof palette.
 const stone=['#454d69','#818ca2','#c2c9cf','#e3e7e0','#fff9d9',0]
 const bronze=['#37283c','#815035','#ba753c','#e5a045','#ffdb8b',0]
 const royal=['#282041','#484074','#766da5','#efaa37','#fff095',2]
 const styles=[royal,
   ['#39152c','#61223a','#a33531','#ff6221','#ffdb55',4],
   ['#1c3c65','#296a99','#65b8de','#8afaff','#efffff',3],
   ['#261846','#48207b','#8552cc','#ffbb26','#fff98f',2],
   ['#113a3a','#23643e','#49a94f','#9ae738','#eeff92',1]]
 const palette=(lv,mod)=>lv===5?styles[mod]||royal:lv===4?royal:lv===1?bronze:stone
 function band(x,y,w,c){
   frame(x,y,w,5,c[3]);box(x+1,y+1,w-2,1,c[4]);box(x+2,y+3,w-4,1,c[1])
   for(let i=3;i<w-2;i+=6)box(x+i,y+2,1,1,c[0])
 }
 function blocks(x,y,w,h,c,wood=false){
   frame(x-1,y-1,w+2,h+2,c[0])
   for(let i=0;i<h;i+=wood?h:6){
     for(let j=wood||i%12===0?0:-5;j<w;j+=wood?5:10){
       const a=Math.max(0,j),n=Math.min(w,j+(wood?4:9))-a
       if(n<=0)continue
       const dy=Math.min(h-i,wood?h:5),shade=j>w*.55||((j+i*5)%7===0)
       box(x+a,y+i,n,dy,c[shade?1:2])
       if(wood)box(x+a,y+i,1,dy,c[3])
       else box(x+a,y+i,n,1,c[shade?2:3])
       if(dy>3&&n>4)box(x+a+2,y+i+3,2,1,c[1])
     }
   }
   box(x,y,1,h,c[4]);box(x+w-2,y,2,h,c[0]+'80')
 }
 function merlons(x,y,w,c){
   band(x-1,y,w+2,c)
   const count=Math.max(2,Math.round(w/8))
   for(let i=0;i<count;i++){
     const X=x+(w-6)*i/(count-1)
     frame(X,y-5,6,7,c[2]);box(X+1,y-4,4,2,c[4])
   }
 }
 function slit(x,y,c){
   frame(x-3,y,7,11,c[0]);box(x-1,y-1,3,10,ink)
   box(x-1,y+2,3,6,c[3]);box(x,y+3,1,4,c[4])
 }
 function leaf(x,y,d,c){
   poly([x,y,x+d*2,y-6,x+d*10,y-8,x+d*7,y-2],ink)
   poly([x,y,x+d*3,y-5,x+d*9,y-7,x+d*6,y-2],c[2])
   line(x+d,y-1,x+d*6,y-5,c[4])
 }
 // Each crest has a distinct outline, also legible without its color.
 function crest(x,y,mod){
   const c=styles[mod]||royal
   place(x,y,()=>{
     if(mod===1){
       poly([-8,-1,-8,-11,-5,-8,-3,-14,-5,-19,2,-16,6,-9,8,-12,9,-3,5,1,-4,2],ink)
       poly([-7,-2,-7,-9,-4,-5,-1,-12,-3,-17,3,-12,5,-5,7,-9,7,-3,3,1,-4,1],c[3])
       poly([-4,0,-4,-5,-2,-3,1,-11,4,-4,3,0],c[4])
       poly([-2,0,1,-5,2,0],'#fff9ce')
     }else if(mod===2){
       for(const d of [-1,1,0]){
         const x=d*4,y=d?-3:-1,u=d*10,v=d?-13:-21
         poly([x-3,y,x-4,y-8,u,v,x+4,y-8,x+3,y],ink)
         poly([x-2,y,x-3,y-7,u,v+2,x+3,y-7,x+2,y],c[2])
         poly([x-2,y,x-3,y-7,u,v+2,x,y-5],c[4])
         line(x,y-4,u,v+4,c[3])
       }
     }else if(mod===3){
       poly([-3,-18,9,-18,3,-12,9,-12,-5,3,-3,-6,-9,-6],ink)
       poly([-2,-17,6,-17,0,-11,6,-11,-3,0,-1,-7,-7,-7],c[3])
       poly([-2,-16,4,-16,-5,-8],c[4]);line(-1,-9,3,-10,'#fffedf',2)
     }else if(mod===4){
       for(const d of [-1,1]){leaf(0,0,d,c);leaf(0,-5,d,c)}
       poly([0,-18,-5,-11,0,-4,5,-11],ink)
       poly([0,-16,-4,-11,0,-6,4,-11],'#ff6d9e')
       star(0,-11,'#ffdfa4',2)
     }else{
       poly([-8,-12,-3,-8,0,-16,4,-8,8,-12,6,-2,-6,-2],ink)
       poly([-6,-10,-2,-6,0,-13,3,-6,6,-9,5,-3,-5,-3],c[3])
       star(0,-6,c[4],2)
     }
   })
 }
 function fin(x,y,d,mod){
   const c=styles[mod]||royal
   if(mod===4){
     leaf(x,y,d,c);leaf(x,y-4,-d,c)
     star(x,y-6,'#ff92bc',2)
   }else if(mod===2){
     poly([x-5,y,x+d*4,y-17,x+5,y],ink)
     poly([x-4,y,x+d*4,y-14,x+4,y],c[2])
     line(x,y-1,x+d*3,y-12,c[4],2)
   }else if(mod===3){
     line(x,y,x+d*5,y-6,ink,4);line(x+d*5,y-6,x+d*5,y-14,ink,4)
     line(x+1,y,x+d*5+1,y-6,c[3],2);line(x+d*5+1,y-6,x+d*5+1,y-13,c[4],2)
     star(x+d*5+2,y-14,'#fff798',3)
   }else{
     poly([x-5,y,x+d*3,y-6,x+d*8,y-15,x+d*7,y-4,x+d*4,y+1],ink)
     poly([x-3,y-1,x+d*5,y-7,x+d*7,y-12,x+d*5,y-3,x+d*3,y],c[3])
     line(x,y-2,x+d*4,y-6,c[4])
   }
 }
 function pinnacle(x,y,w,h,c,mod,pointed){
   blocks(x-w/2,y,w,h,c)
   band(x-w/2-2,y+h-4,w+4,c)
   slit(x,y+7,c)
   if(pointed){
     band(x-w/2-2,y+1,w+4,c)
     roof(x,y,w+10,Math.round(w*1.12),c[5])
     if(mod===4)for(const d of [-1,1])leaf(x+d*4,y-3,d,c)
   }else merlons(x-w/2-1,y-3,w+2,c)
 }
 function hall(l,t,mod=0){
   mod=l===5?mod:0
   const c=palette(l,mod),wood=l===1
   oval(1,11,39,13,'#49383460')
   if(!l){
     for(let i=0;i<4;i++)blocks(-24+i*12,-i%3*4,10,12+i%3*4,stone)
     return
   }
   // A timber lodge, a gatehouse, a three-spire keep, then a royal palace.
   if(l>=4)for(const d of [-1,1]){
     pinnacle(19*d,-43,12,43,c,mod,true)
     if(mod===1)flame(d*19,-59,t+d)
     if(mod===2)fin(d*19,-55,d,mod)
     if(mod===3)fin(d*18,-56,d,mod)
     if(!mod)flag(d*19,-58,t+d,2)
   }
   const top=[0,-16,-19,-22,-25,-26][l]
   blocks(-26,top,53,17-top,c,wood)
   band(-28,13,57,c)
   if(wood){
     for(let x of [-22,22]){
       frame(x-3,-21,7,39,'#854126')
       box(x-2,-19,2,35,'#eeab53')
       band(x-4,-6,9,stone)
     }
     roof(0,-17,58,23,0);flag(0,-40,t)
   }else{
     const ridge=top-18
     for(let i=0;i<5;i++){
       const w=17+i*3,y=ridge+i*4
       frame(-w,y,w*2+1,7,roofPals[c[5]][2])
       box(-w+1,y+1,2*w-1,2,roofPals[c[5]][3])
       for(let j=-w+4;j<w-3;j+=6)box(j,y+2,1,3,roofPals[c[5]][0])
     }
     const y=l===2?-31:l===3?-39:-47
     pinnacle(0,y,l<4?18:22,40,c,mod,true)
     if(mod)crest(0,y-26,mod)
     else flag(0,y-(l<4?21:25),t,c[5])
     for(const d of [-1,1]){
       const X=d*26,Y=l===2?-14:l===3?-22:-27
       pinnacle(X,Y,16,17-Y,c,mod,l>=3)
       if(l===3)flag(X,Y-19,t+d,0)
       if(l>=4){
         for(const sign of [-1,1])fin(X+sign*6,Y-1,sign,mod)
         if(mod===1)flame(X,Y-20,t+d)
         if(mod===4)crest(X,Y-16,4)
         if(mod===2||mod===3)crest(X,Y-16,mod)
       }
       if(l>=3)banner(X,-7,c[5])
     }
   }
   blocks(-13,-6,26,24,c,wood)
   if(!wood)merlons(-14,-9,28,c)
   else band(-15,-8,31,bronze)
   oval(0,6,10,10,ink);box(-10,6,21,14,ink)
   for(let i=-2;i<=2;i++){
     const y=Math.abs(i)*2+1
     box(i*3-1,y,3,19-y,l>=4?c[0]:'#71351e')
     box(i*3-1,y,2,19-y,l>=4?c[1]:'#c37a41')
   }
   for(let y of [9,15]){
     box(-7,y,15,2,l>=4?c[3]:ink)
     for(const d of [-1,1])box(d*5,y,1,1,'#ffe99a')
   }
   frame(-3,-8,7,6,l>=4?c[3]:'#eb9329');box(-2,-7,5,2,'#fff4a0')
   box(-10,20,21,2,'#645c63');box(-12,22,25,2,'#b5a491')
   for(let d of [-1,1]){
     if(!mod||mod===1)flame(15*d,12,t+d)
     else fin(14*d,11,d,mod)
   }
   if(l>=4){
     crest(0,-15,mod)
     for(const d of [-1,1])fin(d*9,-10,d,mod)
   }
 }
 function rampart(s,b){
   const {lv,variant=0}=b,mod=lv===5?b.mod:0,vertical=!!s.side
   const c=lv>=4?palette(lv,mod):variant===1?stone:bronze
   const h=10+lv*3+(variant===1?2:0)
   // Draw a side face and the full walkable parapet for north-south runs.
   const post=(i,draw)=>place(s.x+(vertical?0:i),s.y+(vertical?i:0),draw)
   for(let i=-25;i<=25;i+=10)post(i,()=>{
     oval(1,1,8,4,'#24193466')
     blocks(-5,-h,11,h+3,c,variant!==1)
     if(lv>=2)band(-6,-5,13,lv===2?stone:c)
   })
   if(vertical){
     frame(s.x-6,s.y-h-30,13,62,c[1])
     for(let i=-25;i<=25;i+=10)post(i,()=>{
       frame(-5,-h-4,11,10,c[2],c[0])
       box(-4,-h-3,9,2,c[3])
       if(lv>=2)box(-3,-h,7,2,c[1])
     })
   }else{
     band(s.x-31,s.y-h,63,c)
     if(lv>=2)band(s.x-31,s.y-5,63,lv===2?stone:c)
     if(lv>=3)for(let i=-20;i<=20;i+=20)post(i,()=>{
       for(const d of [-1,1]){
         line(-8*d,-h+5,7*d,-5,ink,3)
         line(-8*d+1,-h+5,7*d+1,-5,c[3])
       }
     })
   }
   for(let i=-25;i<=25;i+=10)post(i,()=>{
     const end=Math.abs(i)===25
     if(variant===1){
       if(lv>=2||end||i===-5){
         frame(-5,-h-6,11,8,c[2]);box(-4,-h-5,9,2,c[4])
         if(lv>=3)box(-2,-h-3,5,3,c[0])
       }
     }else{
       oval(0,-h,5,3,ink);oval(0,-h,4,2,c[3]);box(-2,-h,4,1,c[1])
       if(variant===2){
         const d=i%20===5||i%20===-15?1:-1
         poly([-4,-h,d*6,-h-12,5,-h+1],ink)
         poly([-2,-h,d*5,-h-9,3,-h],lv>=4?c[4]:'#ffebc6')
         line(-3,-h+2,3,-h+9,'#245035',3)
         poly([2,-h+9,10,-h+2,5,-h+10],'#a1d74c')
       }else if(lv>=2){
         poly([-5,-h,0,-h-8,5,-h],ink);poly([-3,-h,0,-h-6,3,-h],c[4])
       }
     }
     if((lv>=2&&end)||(lv>=3&&i===-5)){
       const high=h+(lv>=4?5:2)
       frame(-5,-high,11,vertical?11:high+2,c[1],ink,2)
       band(-6,-high,13,lv===2?stone:lv===3?bronze:c)
       if(!vertical)box(-2,-high+5,4,high-7,c[2])
       if(lv>=3){
         const cap=lv===3?'#ffbe3c':c[3]
         frame(-3,-high+5,7,7,cap);box(-1,-high+6,3,3,'#fffbd1')
       }
       if(lv>=4&&end)fin(0,-high,i<0?-1:1,mod)
     }
   })
   // Keep the original wall type visible beneath the enchantment.
   if(lv>=4&&variant===2)for(const i of [-15,15])post(i,()=>{
     const d=i<0?-1:1,y=-h+1
     poly([-5,y+1,8*d,y-16,5,y+2],ink)
     poly([-3,y,7*d,y-13,3,y+1],'#fff2bb')
     line(0,y,6*d,y-9,'#fc9d41')
     poly([0,y+7,d*11,y+2,d*5,y+10],'#86c438')
   })
   if(lv>=4&&variant===1)for(const i of [-15,15])post(i,()=>{
     frame(-5,-h-8,11,10,c[1]);box(-4,-h-7,9,3,c[4])
     box(-2,-h-3,5,3,c[2])
   })
   if(lv>=4)post(0,()=>{
     const y=-h+(vertical?2:6)
     poly([-9,y-3,0,y-6,9,y-3,7,y+8,0,y+13,-7,y+8],ink)
     poly([-7,y-2,0,y-4,7,y-2,5,y+7,0,y+11,-5,y+7],c[3])
     poly([-5,y-1,0,y-2,5,y-1,4,y+5,0,y+8,-4,y+5],c[0])
     crest(0,y+3,mod)
   })
 }
 function turret(s,b,t){
   const {lv,variant=0}=b,mod=lv===5?b.mod:0,c=palette(lv,mod)
   const y=-16-4*lv,w=lv===1?13:lv===2?15:17
   const color=['#ffce65','#79ecff','#ff8335'][variant]
   place(s.x,s.y,()=>{
     oval(2,1,14,5,'#36233f65')
     if(lv===1){
       for(const d of [-1,1]){
         line(-6*d,y,6*d,0,ink,4);line(-6*d+1,y,6*d+1,0,'#b96330',2)
         frame(d*7-2,y,5,-y+1,'#ed9c4f')
       }
     }else{
       blocks(-Math.floor(w/2),y,w,-y,c)
       band(-11,-4,23,c);slit(0,y+8,c)
       if(lv>=3)for(const d of [-1,1]){
         frame(d*9-2,y+3,5,-y-4,c[1])
         box(d*9-1,y+4,1,-y-6,c[3])
         if(lv>=4)fin(9*d,-8,d,mod)
       }
     }
     const top=y-12
     frame(-10,top,21,14,c[1],ink,2)
     for(const d of [-1,1])box(d*7-1,top+1,2,11,c[3])
     frame(-5,top+1,11,11,ink)
     if(variant===2)flame(0,y-1,t)
     else if(variant===1){
       poly([0,top+1,4,y-6,0,y-1,-4,y-6],color)
       box(-1,top+3,2,5,'white')
     }else{
       line(-3,top+3,0,y-3,color,2);line(0,y-3,3,top+3,color,2)
       line(0,y-9,0,y-2,'#fff3ad')
     }
     if(lv>=3)merlons(-13,y-1,26,c)
     else band(-11,y-1,23,c)
     box(-7,y,15,2,color);box(-5,y,7,1,'#fff9dc')
     if(lv===1)roof(0,top,23,9,variant?2+variant:0)
     else if(lv===2)roof(0,top,27,15,variant?2+variant:0)
     else{
       roof(0,top,30,lv===3?14:18,mod?c[5]:variant?2+variant:2)
       if(lv>=4){
         for(const d of [-1,1])fin(d*11,top,d,mod)
         crest(0,top-16,mod)
       }
     }
     if(lv===3){
       if(variant===2)flame(0,top-15,t)
       else if(variant===1)crest(0,top-9,2)
       else flag(0,top-16,t,0)
     }
     if(lv>=4){
       // The roof signals the essence, the shield still identifies the tower.
       const badge=y+15
       poly([-8,badge-7,0,badge-10,8,badge-7,7,badge+4,0,badge+10,-7,badge+4],ink)
       poly([-6,badge-6,0,badge-8,6,badge-6,5,badge+3,0,badge+8,-5,badge+3],color)
       poly([-5,badge-5,0,badge-6,5,badge-5,4,badge+2,0,badge+6,-4,badge+2],ink)
       if(variant===0){
         poly([0,badge-5,4,badge,1,badge,1,badge+4,-1,badge+4,-1,badge,-4,badge],color)
       }else if(variant===1){
         poly([0,badge-5,4,badge,0,badge+5,-4,badge],color)
         line(0,badge-4,-2,badge,'#fff')
       }else flame(0,badge+4,t)
       for(const d of [-1,1]){
         frame(d*11-3,y+2,7,8,ink)
         box(d*11-2,y+3,5,5,color)
         box(d*11-1,y+3,2,3,'#fffeda')
       }
     }
   })
 }
 return {hall,rampart,turret,crest}
}
