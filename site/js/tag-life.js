import {drawBalloon,makeCloud,INK} from './draw.js';
import {mapGround} from './tag-routes.js';
import {createSea} from './tag-sea.js?v=studio-31';

const tau=2*Math.PI;
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const wrap=n=>n-Math.floor(n);

export function makeWalkers(animals){
  return animals.map((data,index)=>{
    const {kind,patch}=data,keys=new Map(patch.map(([u,v],k)=>[[u,v].join(','),k]));
    const neighbours=patch.map(([u,v])=>[[u+1,v],[u,v+1],[u-1,v],[u,v-1]].map(p=>keys.get(p.join(','))).filter(Number.isInteger));
    let seed=data.seed;
    function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
    let current=Math.floor(random()*patch.length),next=current,start=0,end=random()*2,heading=1;
    return function position(time){
      if(time>=end){
        const last=current;current=next;
        const choices=neighbours[current],forward=choices.filter(k=>k!==last);
        const pool=forward.length?forward:choices;
        next=pool[Math.floor(random()*pool.length)];
        start=time+random()*(kind==='pigeon'?1.4:.9);
        end=start+.85+random()*.8;
        const p=patch[current],q=patch[next];heading=Math.sign(q[0]-p[0]-q[1]+p[1])||heading;
      }
      const f=clamp((time-start)/(end-start),0,1),p=patch[current],q=patch[next];
      const u=p[0]+(q[0]-p[0])*f,v=p[1]+(q[1]-p[1])*f,z=p[2]+(q[2]-p[2])*f;
      const pos=mapGround([u,v,z]);return {kind,depth:pos[1]+z,pos,heading,stride:f===0||f===1?0:Math.sin(f*tau*2.5),index};
    };
  });
}
export function paintAnimal(g,animal,screen,s){
  const [x,y]=screen(animal.pos),dir=animal.heading,step=animal.stride;
  g.save();g.translate(x,y);g.scale(s*dir,s);
  const ellipse=(x,y,rx,ry,fill,stroke)=>{
    g.beginPath();g.ellipse(x,y,rx,ry,0,0,tau);g.fillStyle=fill;g.fill();
    if(stroke){g.strokeStyle=stroke;g.lineWidth=1.65;g.stroke();}
  };
  const line=(pts,col,w)=>{g.beginPath();g.moveTo(...pts[0]);for(const p of pts.slice(1))g.lineTo(...p);g.strokeStyle=col;g.lineWidth=w;g.stroke();};
  g.lineCap='round';g.lineJoin='round';
  ellipse(1,0,animal.kind==='pigeon'?10:18,3.2,'rgba(54,56,48,.22)');
  if(animal.kind==='pigeon'){
    const ink='#444e51';line([[-4,-6],[-4+step*2,0]],'#966c50',2);line([[2,-6],[2-step*2,0]],'#966c50',2);
    line([[-5,-7],[-13,-12]],ink,4);ellipse(0,-8,8.2,5.7,'#96a19e',ink);
    ellipse(-2,-8,5,2.8,'#687e82');ellipse(6+step,-13,4.1,4.5,'#637879',ink);
    line([[9+step,-13],[12+step,-12]],'#84674d',1.8);ellipse(7.3+step,-14,1,1,'#f1e4be');
  }else{
    const dog=animal.kind==='dog',coat=dog?'#be946a':animal.index%2?'#cf9865':'#7e8181',ink='#54463c';
    for(const [x,sign] of [[-10,1],[-6,-1],[6,-1],[10,1]])line([[x,-8],[x+sign*step*2.2,-3],[x+sign*step*4,0]],ink,2.9);
    g.beginPath();g.moveTo(-10,-11);g.quadraticCurveTo(-23,-14+step*2,-20,dog?-20:-25);g.strokeStyle=ink;g.lineWidth=4.2;g.stroke();
    ellipse(0,-11,13,6,dog?coat:'#b39176',ink);ellipse(11,-17,6.5,6.2,coat,ink);
    if(dog){ellipse(7,-18,3.1,5.4,'#6c5645',ink);ellipse(16,-15,4.2,2.6,coat,ink);}
    else{line([[6,-19],[6,-24],[10,-21]],ink,2.8);line([[13,-22],[16,-25],[16,-18]],ink,2.4);}
    ellipse(dog?19:17,-15,1.4,1.2,ink);ellipse(13,-19,1,1,ink);
  }
  g.restore();
}

// The artist's fixed shadow projection is inverted, then reprojected to the current light.
// Every deformation is relative to the sprite's ground anchor.
function sunAngle(time){return time*tau/165-.5;}
export function solarMatrix(time){
  const angle=sunAngle(time),dx=-.55+.45*Math.sin(angle),dy=-.24+.065*Math.cos(angle);
  const det=.86*(-.24)-(-.55)*.025;
  return [(-.2064-.025*dx)/det,(-.006-.025*dy)/det,(.473+.86*dx)/det,(.01375+.86*dy)/det];
}

// A small steam dirigible in the balloon's colours, nose to the right: cream envelope with red bands, a cabin with a
// pusher screw, and a funnel whose puffs stream back along the hull. Drawn about its centre, 1 unit = 1 px at k=1.
function airship(g,x,y,k,time){
  g.save();g.translate(x,y);g.scale(k,k);g.lineJoin='round';g.lineCap='round';
  const hull=()=>{g.beginPath();g.ellipse(0,0,46,14,0,0,tau);};
  // Fins first, so the hull overlaps their roots.
  g.fillStyle='#c8553d';g.strokeStyle=INK;g.lineWidth=1.4;
  for(const d of [-1,1]){g.beginPath();g.moveTo(-34,d*6);g.lineTo(-55,d*18);g.lineTo(-50,d*3);g.closePath();g.fill();g.stroke();}
  hull();g.fillStyle='#e9dfc8';g.fill();
  g.save();hull();g.clip();
  g.fillStyle='#c8553d';for(const b of [-26,-2,22])g.fillRect(b,-16,7,32);
  g.fillStyle='rgba(255,255,255,.28)';g.beginPath();g.ellipse(-4,-7,30,3.6,0,0,tau);g.fill();
  g.fillStyle='rgba(23,26,46,.17)';g.beginPath();g.ellipse(3,9,46,8,0,0,tau);g.fill();
  g.restore();
  hull();g.strokeStyle=INK;g.lineWidth=1.6;g.stroke();
  // Cabin, hung on two struts, with lit windows and a funnel.
  g.lineWidth=1.1;g.beginPath();g.moveTo(-10,13);g.lineTo(-8,19);g.moveTo(10,13);g.lineTo(8,19);g.stroke();
  g.fillStyle='#7a553c';g.beginPath();g.rect(-12,19,24,7);g.fill();g.lineWidth=1.3;g.stroke();
  g.fillStyle='#ffd27a';for(const wx of [-7,-1,5])g.fillRect(wx,21,3,2.6);
  g.fillStyle='#4b3a33';g.fillRect(6,15,3,4.5);
  // The screw spins behind the cabin.
  const blade=6*Math.abs(Math.sin(time*14));
  g.fillStyle='rgba(23,26,46,.55)';g.beginPath();g.ellipse(-15,22.5,1.6,Math.max(.8,blade),0,0,tau);g.fill();
  g.lineWidth=1;g.beginPath();g.moveTo(-12,22.5);g.lineTo(-15,22.5);g.stroke();
  for(let i=0;i<4;i++){
    const p=(time*.55+i/4)%1,r=1.6+p*4.2,a=(1-p)*Math.min(1,p*6);
    g.strokeStyle='rgba(23,26,46,'+(.45*a).toFixed(3)+')';g.fillStyle='rgba(252,249,243,'+(.9*a).toFixed(3)+')';
    g.beginPath();g.arc(7.5-p*30,14-p*7-Math.sin(p*6+time)*1.2,r,0,tau);g.fill();g.lineWidth=1;g.stroke();
  }
  g.restore();
}

export function cityLife(sky,nav,objects,request,landscape=null,bounds=null){
  const walkers=makeWalkers(nav.animals);
  const skyContext=sky.getContext('2d'),clouds=[makeCloud(1),makeCloud(2),makeCloud(3)];
  const shadows=document.createElement('canvas'),cg=shadows.getContext('2d');
  const sheet=new Image();sheet.onload=request;sheet.src='data/tag-atlas/mesh-shadows.webp';
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  let enabled=!media.matches,active=false,time=0,last=0,timer=0,prevLight=-1,view=null,shadowKey='',sunKey='';
  // Boats, sea animals, swells and the islet colonies sit under the clouds; birds in flight between clouds and balloon.
  const sea=landscape&&bounds?createSea(landscape,bounds,()=>skyPaint(),objects):null;
  // Cloud shadows: a few soft patches drifting with the clouds over land and sea, under the clouds and the balloon.
  // One puffy blob, drawn once; each shadow is that blob at its own size, crossing the whole landscape in about 5 minutes.
  // Overlapping lobes take the deeper of the two, never the sum, so the blob has no dark core; a cool shade at a low
  // strength reads as shadow on the painting rather than a grey stain.
  const shade=document.createElement('canvas');shade.width=256;shade.height=128;
  {
    const c=shade.getContext('2d'),image=c.createImageData(256,128),lobes=[[.30,.56,.30],[.50,.46,.36],[.70,.58,.28],[.42,.70,.24],[.62,.36,.22],[.20,.62,.18],[.82,.52,.16]];
    for(let y=0;y<128;y++)for(let x=0;x<256;x++){
      let m=0;
      for(const [u,v,r] of lobes){const q=((x+.5-u*256)/(r*256))**2+((y+.5-v*128)/(r*256*.62))**2;if(q<1)m=Math.max(m,(1-q)**2);}
      const k=4*(y*256+x);image.data[k]=40;image.data[k+1]=70;image.data[k+2]=94;image.data[k+3]=Math.round(255*m);
    }
    c.putImageData(image,0,0);
  }
  const area=landscape?.bounds||bounds,shades=area?[[.05,.18,.20],[.38,.55,.26],[.71,.30,.17],[.22,.82,.22],[.58,.08,.15],[.88,.70,.24]]:[];
  function cloudShadows(g,{w,h,focus,s}){
    const [ax,ay,aw,ah]=area;
    g.globalAlpha=.13;
    for(const [u,v,size] of shades){
      const sw=aw*size*s,sh=sw*.5,x=ax-.15*aw+wrap(u+time*.0034)*aw*1.3,y=ay+(v+.04*Math.sin(time*.01+u*9))*ah;
      const sx=(x-focus[0])*s+w/2-sw/2,sy=(y-focus[1])*s+h/2-sh/2;
      if(sx>w||sy>h||sx+sw<0||sy+sh<0)continue;
      g.drawImage(shade,sx,sy,sw,sh);
    }
    g.globalAlpha=1;
  }
  function skyPaint(){
    if(!view)return;
    const {w,h,ratio,focus,s,zoom}=view;
    if(sky.width!==Math.round(w*ratio)||sky.height!==Math.round(h*ratio)){sky.width=Math.round(w*ratio);sky.height=Math.round(h*ratio);}
    const g=skyContext;g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,w,h);
    const angle=sunAngle(time),sunX=(50+33*Math.sin(angle)).toFixed(2),sunY=(48-24*Math.cos(angle)).toFixed(2);
    // The sky repaints on every camera frame; restyle the viewport only when the sun has moved.
    if(sunKey!==sunX+'/'+sunY){
      sunKey=sunX+'/'+sunY;
      sky.parentElement.style.setProperty('--sun-x',sunX+'%');
      sky.parentElement.style.setProperty('--sun-y',sunY+'%');
      sky.parentElement.style.setProperty('--sun-warm',((1-Math.cos(angle))/2).toFixed(2));   // 0 at noon, 1 with the sun low: the grade warms
    }
    sea?.paint(g,view,time);
    if(area)cloudShadows(g,view);
    // Close views: blossom from the pink trees drifts down-wind, tumbling, a few at a time; they fade in on zooming.
    const near=clamp((zoom-1.8)/1.2,0,1);
    if(near>0){
      for(let i=0;i<20;i++){
        const u=wrap(i*.618+.13),v=wrap(i*.371+.57),speed=.7+wrap(i*.233)*.6,spin=time*(1.4+wrap(i*.41)*1.6)+i;
        const x=wrap(u+time*.011*speed)*(w+40)-20+Math.sin(time*.7+i)*14,y=wrap(v+time*.018*speed)*(h+40)-20;
        const r=(3+wrap(i*.53)*1.8)*clamp(w/1150,.75,1.1),flat=.25+.75*Math.abs(Math.cos(spin));
        g.globalAlpha=near*.92;g.fillStyle=['#f2c4cc','#f8e2d8','#e7a6b2'][i%3];g.strokeStyle='rgba(150,72,84,.45)';g.lineWidth=.7;
        g.beginPath();g.ellipse(x,y,r,r*.6*flat,spin*.35,0,tau);g.fill();g.stroke();
      }
      g.globalAlpha=1;
    }
    const parallax=focus[0]*s*.09,drift=time*.006;
    // Where the balloon and the dirigible fly: the dirigible crosses high and slow, smaller than the balloon so it reads
    // as farther off (a full pass takes ~7 minutes).
    const span=w+260,ax=wrap(.62+time*.0024-parallax*.6/span)*span-130,ay=h*(zoom<2?.2:.15)+5*Math.sin(time*.21)-focus[1]*s*.004;
    const ak=clamp(w/1150,.47,.8)*(zoom<2?.56:.46);
    const x=wrap(.26+time*.0037-parallax/(w+100))*(w+100)-45;
    const y=h*.105+9*Math.sin(time*.30)+6*Math.cos(time*.12);
    const size=clamp(w/1150,.47,.80)*(zoom<2?1:.76);
    for(let i=0;i<3;i++){
      const size=Math.min(w*.27,183)*(1+i*.14),x=wrap(.13+i*.41+drift*(.55+i*.13)-parallax/(w+size))*(w+size)-size;
      const y=h*(.028+i*.052)+6*Math.sin(time*.05+i)-focus[1]*s*.007;
      g.globalAlpha=zoom<2?.45:.22;g.drawImage(clouds[i],x,y,size,size*.36);
    }
    g.globalAlpha=1;
    airship(g,ax,ay,ak,time);
    sea?.gulls(g,view,time);
    // The air layer stays transparent to mouse and touch picking.
    g.save();g.translate(x,y);g.scale(size,size);drawBalloon(g,0,0,.048*Math.sin(time*.47),time,.05);g.restore();
  }
  function tick(){
    if(!active||document.hidden||!enabled)return;
    const now=performance.now();time+=last?Math.min(.25,(now-last)/1000):0;last=now;skyPaint();
    const phase=Math.floor(time);
    if(view&&(view.s>.105||phase!==prevLight))request();
    prevLight=phase;timer=setTimeout(tick,85);
  }
  function run(){
    clearTimeout(timer);last=0;
    if(active&&enabled&&!document.hidden)tick();else{skyPaint();request();}
  }
  document.addEventListener('visibilitychange',run);
  function setMotion(value){enabled=value;run();}
  function shadowsLayer(g,screen,s,focus,w,h,ratio){
    if(!sheet.complete||!sheet.naturalWidth)return;
    const instant=s>.105?Math.floor(time*4)/4:Math.floor(time),key=[w,h,ratio,...focus,s,instant].join('/');
    if(shadowKey!==key){
      shadowKey=key;
      const width=Math.round(w*ratio),height=Math.round(h*ratio);
      if(shadows.width!==width||shadows.height!==height){shadows.width=width;shadows.height=height;}
      cg.setTransform(1,0,0,1,0,0);cg.clearRect(0,0,width,height);
      const [a,b,c,d]=solarMatrix(instant),sr=s*ratio;
      objects.forEach((obj,i)=>{
        const stamp=nav.shadows[obj.id];if(!stamp)return;
        const [x,y]=screen(obj.pos),scale=sr*obj.scale;
        if(x< -600*s||x>w+600*s||y< -400*s||y>h+400*s)return;
        const [left,top,sw,sh,ow,oh,ax,ay]=stamp,k=nav.slopes[i];
        cg.setTransform(scale*a,scale*(b-k*a),scale*c,scale*(d-k*c),x*ratio,y*ratio);
        cg.drawImage(sheet,left,top,sw,sh,-ax,-ay,ow,oh);
      });
      cg.setTransform(ratio,0,0,ratio,0,0);cg.globalCompositeOperation='destination-out';
      cg.beginPath();
      for(const p of nav.decks){
        const [x,y]=screen(p);if(x< -150*s||x>w+150*s||y< -110*s||y>h+110*s)continue;
        cg.moveTo(x,y);for(let i=2;i<8;i+=2)cg.lineTo(...screen([p[i],p[i+1]]));cg.closePath();
      }
      cg.fill();cg.globalCompositeOperation='source-over';
    }
    g.drawImage(shadows,0,0,w,h);
  }
  return {elapsed:()=>time,enabled:()=>enabled,setMotion,start(){active=true;run();},stop(){active=false;clearTimeout(timer);last=0;},
    view(w,h,ratio,focus,s,zoom,travelling=false){const fresh=!view||view.w!==w||view.h!==h||view.s!==s||view.focus!==focus;view={w,h,ratio,focus,s,zoom};if(fresh)skyPaint();},
    animals:()=>walkers.map(w=>w(time)).sort((a,b)=>a.depth-b.depth),shadowsLayer,
    onPreference(fn){media.addEventListener('change',event=>{setMotion(!event.matches);fn(enabled);});}};
}

