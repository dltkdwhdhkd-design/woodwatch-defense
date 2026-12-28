// All particles are local and repeatable. The same material can power a
// ranged attack or trigger a different reaction when a structure is hit.
export function elemental({box,oval,line,poly,star,place,cap,cached}){
 const light=['','#ffeb76','#e9ffff','#fffcd4','#daff99']
 const glow=['','#ff6b1a','#65eeff','#ffe13e','#88f369']
 const deep=['','#ce2921','#2996ef','#9856fc','#27ad6b']
 function leaf(x,y,d){
   poly([x,y,x+d*2,y-4,x+d*7,y-5,x+d*5,y-1],deep[4])
   line(x,y,x+d*5,y-4,light[4])
   box(x+d*3,y-2,2,2,glow[4])
 }
 function shard(x,y,d){
   poly([x-3,y,x+d,y-11,x+3,y,x,y+3],deep[2])
   poly([x-2,y,x+d,y-9,x+1,y],light[2])
   box(x,y-3,2,3,glow[2])
 }
 function spark(x,y,mod,j){
   if(mod===1){
     box(x-1,y-3,3,5,glow[1]);box(x,y-1,2,2,light[1])
   }else if(mod===2)shard(x,y,(j%3-1)*4)
   else if(mod===3){
     line(x,y-6,x-3,y,glow[3],2);line(x-2,y,x+2,y,light[3],2);line(x+2,y,x-1,y+5,glow[3],2)
   }else leaf(x,y,j%2?1:-1)
 }
 function bolt(x,y,u,v,phase){
   const n=Math.max(3,Math.min(10,Math.ceil(Math.hypot(u-x,v-y)/12)))
   let X=x,Y=y
   for(let j=1;j<=n;j++){
     const w=j===n?0:6,A=x+(u-x)*j/n+Math.sin(j*5+phase)*w,B=y+(v-y)*j/n+Math.cos(j*7+phase)*w
     line(X-1,Y-1,A-1,B-1,deep[3],3)
     line(X,Y,A,B,glow[3],2);line(X,Y,A,B,light[3])
     X=A;Y=B
   }
 }
 // Draw the tip aligned to the actual trajectory. Also used for player shots.
 function shot(mod,x,y,angle,t){
   place(x,y,()=>{
     if(mod===1){
       for(let j=5;j>=0;j--){
         const a=Math.sin(j*3+t*33)*j*.6
         oval(-j*4,a,7-j,Math.max(1,5-j),j>2?deep[1]:glow[1])
       }
       poly([-10,-1,2,-3,7,0,2,3,-13,1],light[1]);box(0,-1,4,3,'#fffde4')
       box(-14,-5,2,2,glow[1]);box(-21,4,2,2,light[1])
     }else if(mod===2){
       for(const d of [-1,1])line(-20,d*5,-6,d*2,glow[2])
       poly([-13,0,-6,-5,10,0,-6,5],deep[2])
       poly([-12,0,-6,-4,10,0],light[2])
       poly([-10,0,8,0,-6,3],glow[2])
       star(-13,-5,light[2],2)
     }else if(mod===3){
       bolt(-24,0,3,0,Math.floor(t*25))
       star(3,0,glow[3],5)
     }else{
       for(const d of [-1,1]){
         const v=d*Math.sin(t*24)*4
         line(-18,v,1,0,deep[4],2)
         line(-16,v,1,0,light[4])
         leaf(-9,d*2,d)
       }
       oval(0,0,5,4,deep[4]);oval(1,-1,3,3,light[4]);star(2,-2,'#fff9ce',2)
     }
   },1,angle)
 }
 function burst(mod,x,y,p){
   if(p<0||p>=1)return
   // Simultaneous explosions share ten short frames for each element.
   const pose=Math.floor(p*10)
   cached('burst-'+mod+'-'+pose,68,74,x-34,y-40,()=>impact(mod,34,40,pose/10))
 }
 function impact(mod,x,y,p){
   const r=4+Math.sqrt(p)*17
   for(let i=0;i<7;i++){
     const a=i*Math.PI*2/7+p*.33
     const u=x+Math.cos(a)*r,v=y+Math.sin(a)*r*.72
     if(mod===1){
       oval(u,v-9*p,4-p*3,6-5*p,p>.56?deep[1]:glow[1])
       box(u-1,v-9*p,2,3,light[1])
     }else if(mod===2){
       line(x+Math.cos(a)*r*.42,y+Math.sin(a)*r*.3,u,v,glow[2])
       if(p<.7)shard(u,v+2,Math.cos(a)*5)
       else star(u,v,light[2],2)
     }else if(mod===3){
       if(i%2===0&&p<.52)bolt(x,y,u,v,Math.floor(p*9)+i)
       else star(u,v,glow[3],p<.7?3:1)
     }else if(i%2)leaf(u,v-8*p,Math.sign(Math.cos(a)))
     else star(u,v-12*p,light[4],3)
   }
   if(p<.5)star(x,y,light[mod],7-p*10)
 }
 function guard(mod,x,y,u,v,elapsed,keep){
   const p=elapsed/.55
   if(p>=1)return
   const X=keep?0:u,Y=keep?-21:v-16,ey=y-12
   if(mod===4){
     // A protective leaf shield never sends a damaging shot back.
     const r=(keep?27:18)+8*Math.sin(p*Math.PI)
     for(const d of [-1,1]){
       line(X,Y+15,X+d*r,Y,deep[4],3)
       line(X+d*r,Y,X+d*r*.72,Y-17,glow[4],2)
       line(X+d*r*.72,Y-17,X,Y-22,light[4],2)
       leaf(X+d*r*.7,Y+3-9*p,d)
       leaf(X+d*r*.4,Y+10-12*p,d)
     }
     star(X,Y-6,light[4],5)
     return
   }
   const k=Math.min(1,p*3.5)
   if(mod===3&&p<.55)bolt(X,Y,x,ey,Math.floor(elapsed*26))
   if(mod!==3&&p<.35){
     const a=Math.atan2(ey-Y,x-X)
     shot(mod,X+(x-X)*k,Y+(ey-Y)*k,a,elapsed)
   }
   burst(mod,x,ey,(p-.2)/.8)
 }
 function volley(mod,x,y,u,v,elapsed){
   const d=cap(elapsed/.2,0,1),sx=x,sy=y-55,ex=u,ey=v-12
   if(mod===3&&elapsed<.26){
     bolt(sx,sy,ex,ey,Math.floor(elapsed*25));star(sx,sy,light[3],4)
   }else if(d<1){
     const X=sx+(ex-sx)*d,Y=sy+(ey-sy)*d-40*d*(1-d)
     shot(mod,X,Y,Math.atan2(ey-sy-40+80*d,ex-sx),elapsed)
   }
   burst(mod,ex,ey,(elapsed-(mod===3?.06:.18))/.35)
 }
 function aura(mod,x,y,t){
   const d=Math.sin(t*3+x*.5+y)
   if(mod===1){
     box(x+2*d,y-11-t*12%6,2,3,light[1])
     box(x-5,y-6+d*4,2,2,glow[1])
   }else if(mod===2)star(x+6*d,y-6,light[2],d>0?3:1)
   else if(mod===3){
     if(d>.48)star(x+5,y-9,light[3],3)
     else box(x-4,y-3,2,2,glow[3])
   }else{
     star(x-5*d,y-6+2*d,'#ff9dd2',2)
     box(x+5,y-d*4,2,2,light[4])
   }
 }
 return {shot,burst,guard,volley,aura,spark,light,glow}
}
