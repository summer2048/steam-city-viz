import {drawBalloon,makeCloud} from './draw.js';
import {mapGround} from './tag-projection.js';
import {createSea} from './tag-sea.js?v=lantern-40';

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
// The years cross a single day. A slow drift keeps the light alive on a held year.
function sunAngle(time,day){
  // Already above the eastern horizon in 2018, overhead in 2021, low
  // in the west by 2023. Ease the remaining drift as night falls.
  const offset=day-.5;
  return offset*(offset<0?2.67:3.32)+.045*Math.sin(time*tau/95);
}
export function solarMatrix(time,day=0){
  const angle=sunAngle(time,day),dx=.86*Math.sin(angle),dy=-.34+.25*Math.cos(angle);
  const det=.86*(-.24)-(-.55)*.025;
  return [(-.2064-.025*dx)/det,(-.006-.025*dy)/det,(.473+.86*dx)/det,(.01375+.86*dy)/det];
}

// Decode shared sheets once. Drawing thousands of crops from their compressed
// images each frame can thrash the browser's image decode cache at city scale.
export function rasterSheet(image,scale=1){
  const layer=document.createElement('canvas');
  layer.width=image.naturalWidth*scale;layer.height=image.naturalHeight*scale;
  const ctx=layer.getContext('2d',{willReadFrequently:true});
  if(scale<1)ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,0,0,layer.width,layer.height);
  return layer;
}

// Reuse a fixed-scale layer while panning. Pad compact views enough to
// cover a typical drag. Keep the origin in world coordinates at all zooms.
export function panLayer(){
  const layer=document.createElement('canvas'),c=layer.getContext('2d',{willReadFrequently:true});
  let key='',ox=0,oy=0;
  return (ctx,map,s,w,h,compact,styleKey,paint)=>{
    const ratio=ctx.getTransform().a,pad=compact?112:0;
    const next=[w,h,s,ratio,pad,styleKey].join('/'),[x,y]=map([0,0]);
    if(key!==next||Math.abs(x-ox)>pad||Math.abs(y-oy)>pad){
      key=next;ox=x;oy=y;
      const width=Math.ceil((w+2*pad)*ratio),height=Math.ceil((h+2*pad)*ratio);
      if(layer.width!==width||layer.height!==height){layer.width=width;layer.height=height;}
      c.setTransform(ratio,0,0,ratio,pad*ratio,pad*ratio);
      c.clearRect(-pad,-pad,width/ratio,height/ratio);
      paint(c,pad);
    }
    ctx.drawImage(layer,x-ox-pad,y-oy-pad,layer.width/ratio,layer.height/ratio);
  };
}

export function cityLife(sky,nav,objects,request,landscape=null,bounds=null,lamps=[],groundPending=()=>false){
  const walkers=makeWalkers(nav.animals);
  const pavilions=objects.filter(o=>o.tag);
  let day=0,night=0,lightX=0,lightY=0;
  // Continuous colour stops: ground tint, direct light, intensity, lamp
  // strength. A broad neutral midday separates sunrise from golden hour.
  const palette=[
    [0,    [244,212,240], [255,203,113], .43, .08],
    [.18,  [253,235,231], [255,222,147], .31, 0],
    [.38,  [246,247,255], [255,250,219], .23, 0],
    [.50,  [250,253,255], [255,255,243], .26, 0],
    [.61,  [255,248,235], [255,245,185], .22, 0],
    [.76,  [255,211,161], [255,174, 63], .34, .04],
    [.835, [244,166,180], [255,144, 63], .41, .24],
    [.92,  [176,143,210], [238,147,180], .28, .66],
    [1,    [135,127,213], [173,175,255], .26, 1]
  ];
  let tint,beam,streetGlow;
  function setDay(value){
    day=value;
    const i=Math.max(1,palette.findIndex(stop=>stop[0]>=day));
    const [start,base,sun,alpha,lamps]=palette[i-1],[end,target,light,strength,dark]=palette[i];
    const t=(day-start)/(end-start),f=t*t*(3-2*t);
    const mix=(a,b)=>a+(b-a)*f;
    const rgb=(a,b)=>a.map((v,j)=>Math.round(mix(v,b[j]))).join(',');
    tint='rgb('+rgb(base,target)+')';
    beam='rgba('+rgb(sun,light)+','+mix(alpha,strength)+')';
    night=mix(lamps,dark);
    // Keep the lights off through golden hour, then switch them on at dusk.
    const fade=clamp((night-.40)/.42,0,1);
    streetGlow=fade*fade*(3-2*fade);
  }
  setDay(0);
  const lamp=document.createElement('canvas');lamp.width=lamp.height=128;
  const lc=lamp.getContext('2d',{willReadFrequently:true}),glow=lc.createRadialGradient(64,64,0,64,64,64);
  glow.addColorStop(0,'rgba(255,199,97,.9)');glow.addColorStop(.32,'rgba(255,164,79,.47)');glow.addColorStop(1,'rgba(255,115,64,0)');
  lc.fillStyle=glow;lc.fillRect(0,0,128,128);
  // Each pool sits on the pavement. The post and its bulbs are drawn
  // later in the same depth order as the other illustrated scenery.
  const litStreets=panLayer();
  function streetLights(ctx,map,s,w,h,compact){
    if(!streetGlow)return;
    ctx.globalAlpha=.69*streetGlow;
    function paint(c,pad){
      const r=Math.max(3,128*s);
      for(const fixture of lamps){
        const [x,y]=map(fixture.pos);
        if(x< -r-pad||x>w+r+pad||y< -r-pad||y>h+r+pad)continue;
        c.drawImage(lamp,x-r,y-.48*r,2*r,.96*r);
      }
    }
    if(s<=.105)litStreets(ctx,map,s,w,h,compact,'',paint);
    else paint(ctx,0);
  }
  // Bulb centres in the illustrated street, garden and wall lamp sprites.
  const bulbs={
    D009:[29,37],D010:[18,39],D011:[34,23],D012:[41,12],D013:[37,10],
    D176:[52,39],D177:[42,36],D178:[43,32],D179:[47,25],D180:[15,26],
    D181:[11,46,71,47],D182:[10,39,71,39],D183:[14,31,80,31],
    D184:[15,27,84,27],D185:[11,30,73,30],
    D246:[24,32],D247:[15,32],D248:[18,26],D249:[16,23],D250:[20,24],
    D301:[50,55],D302:[52,55],D303:[63,52],D304:[39,52],D305:[65,49]
  };
  function lightFixture(ctx,obj,[x,y,w,h],sprite){
    const heads=bulbs[obj.id];
    if(!heads||!streetGlow)return;
    const k=w/sprite.size[0],radius=Math.max(4,55*k);
    ctx.globalAlpha*=streetGlow*(obj.streetLamp?1:clamp((h-9)/6,0,1));
    for(let i=0;i<heads.length;i+=2){
      const cx=x+k*heads[i],cy=y+k*heads[i+1];
      ctx.drawImage(lamp,cx-radius,cy-radius,radius*2,radius*2);
      ctx.fillStyle='#fff7c3';ctx.beginPath();ctx.arc(cx,cy,Math.max(.75,5*k),0,tau);ctx.fill();
    }
  }
  function lightGround(ctx,map,s,w,h,style){
    ctx.save();
    ctx.globalCompositeOperation='multiply';
    // Preserve street contrast at city scale, where a road may be only one pixel.
    const far=clamp((.095-s)/.07,0,1);
    ctx.globalAlpha=1-.22*far*night;
    ctx.fillStyle=tint;ctx.fillRect(0,0,w,h);ctx.globalAlpha=1;
    ctx.globalCompositeOperation='source-over';
    const x=w*lightX,y=h*lightY,r=Math.max(w,h);
    const light=ctx.createRadialGradient(x,y,0,x,y,r);
    light.addColorStop(0,beam);
    light.addColorStop(.55,'rgba(113,117,202,'+(.018+night*.064)+')');
    light.addColorStop(1,'rgba(45,40,111,'+(.04+.17*night)+')');
    ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
    if(night>.01){
      streetLights(ctx,map,s,w,h,style.compact);
      ctx.globalCompositeOperation='lighter';
      for(const obj of pavilions){
        const [x,y]=map(obj.pos),radius=Math.max(7,s*obj.span*.98);
        if(x< -radius||x>w+radius||y< -radius||y>h+radius)continue;
        ctx.globalAlpha=.49*night*style.opacity(obj);
        ctx.drawImage(lamp,x-radius,y-radius*.58,radius*2,radius*1.03);
      }
    }
    ctx.restore();
  }
  function lightAir(ctx,w,h){
    ctx.save();
    const shade=ctx.createRadialGradient(.5*w,.47*h,0,.5*w,.47*h,Math.hypot(w,h)*.53);
    shade.addColorStop(0,'rgba(44,39,110,'+(.01+.018*night)+')');
    shade.addColorStop(.65,'rgba(46,34,99,'+(.02+.036*night)+')');
    shade.addColorStop(1,'rgba(22,20,65,'+(.10+.07*night)+')');
    ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);ctx.restore();
  }
  const skyContext=sky.getContext('2d',{willReadFrequently:true}),clouds=[makeCloud(1),makeCloud(2),makeCloud(3)];
  const shadows=document.createElement('canvas'),cg=shadows.getContext('2d',{willReadFrequently:true});
  let sheet=null;
  const source=new Image();
  source.onload=()=>{
    sheet=rasterSheet(source);
    const ctx=sheet.getContext('2d');
    ctx.globalCompositeOperation='source-in';ctx.fillStyle='#14102f';
    ctx.fillRect(0,0,sheet.width,sheet.height);
    request();
  };
  source.src='data/tag-atlas/mesh-shadows.webp';
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  let enabled=!media.matches,active=false,time=0,last=null,nextSky=0,skyFrame=0,skyDue=false,prevLight=-1,view=null,shadowKey='',sunKey='';
  // Boats, sea animals, swells and the islet colonies sit under the clouds; birds in flight between clouds and balloon.
  const sea=landscape&&bounds?createSea(landscape,bounds,()=>skyPaint(),objects):null;
  // Cloud shadows: a few soft patches drifting with the clouds over land and sea, under the clouds and the balloon.
  // One puffy blob, drawn once; each shadow is that blob at its own size, crossing the whole landscape in about 5 minutes.
  // Overlapping lobes take the deeper of the two, never the sum, so the blob has no dark core; a cool shade at a low
  // strength reads as shadow on the painting rather than a grey stain.
  const shade=document.createElement('canvas');shade.width=256;shade.height=128;
  {
    const c=shade.getContext('2d',{willReadFrequently:true}),image=c.createImageData(256,128),lobes=[[.30,.56,.30],[.50,.46,.36],[.70,.58,.28],[.42,.70,.24],[.62,.36,.22],[.20,.62,.18],[.82,.52,.16]];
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
  const dial=sky.parentElement.querySelector('.atlas-motion');
  function updateSun(){
    const angle=sunAngle(time,day);
    lightX=.5+.43*Math.sin(angle);lightY=.48-.38*Math.cos(angle);
    // The little horizon shares the shadow angle. Keep changing CSS
    // variables local to the dial so the whole map need not be restyled.
    const x=Math.round(17+12*Math.sin(angle)),y=Math.round(14-9*Math.cos(angle));
    const moon=day>=.92,key=[x,y,moon].join('/');
    if(sunKey!==key){
      sunKey=key;
      dial.style.setProperty('--sun-x',x+'px');
      dial.style.setProperty('--sun-y',y+'px');
      dial.classList.toggle('moon',moon);
    }
  }
  function skyPaint(){
    if(!view)return;
    const {w,h,ratio,focus,s,zoom}=view;
    if(sky.width!==Math.round(w*ratio)||sky.height!==Math.round(h*ratio)){sky.width=Math.round(w*ratio);sky.height=Math.round(h*ratio);}
    const g=skyContext;g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,w,h);
    updateSun();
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
    for(let i=0;i<3;i++){
      const size=Math.min(w*.27,183)*(1+i*.14),x=wrap(.13+i*.41+drift*(.55+i*.13)-parallax/(w+size))*(w+size)-size;
      const y=h*(.028+i*.052)+6*Math.sin(time*.05+i)-focus[1]*s*.007;
      g.globalAlpha=zoom<2?.45:.22;g.drawImage(clouds[i],x,y,size,size*.36);
    }
    g.globalAlpha=1;
    sea?.gulls(g,view,time);
    const x=wrap(.26+time*.0037-parallax/(w+100))*(w+100)-45;
    const y=h*.105+9*Math.sin(time*.30)+6*Math.cos(time*.12);
    const size=clamp(w/1150,.47,.80)*(zoom<2?1:.76);
    // The air layer stays transparent to mouse and touch picking.
    g.save();g.translate(x,y);g.scale(size,size);drawBalloon(g,0,0,.048*Math.sin(time*.47),time,.05);g.restore();
  }
  // Birds, boats, clouds and the balloon have their own canvas and clock.
  // Follow the display up to 60 Hz and never replay missed frames in a burst.
  function tick(now){
    if(!active||document.hidden||!enabled)return;
    skyFrame=requestAnimationFrame(tick);
    if(now<nextSky-1)return;
    nextSky=Math.max(nextSky+1000/60,now+1000/120);
    if(last!==null)time+=Math.min(.25,(now-last)/1000);
    last=now;
    if(!view)return;
    // A queued map draw will supply the new camera pose. During a pan
    // painting here too would draw the entire sky twice on every frame.
    if(view.paintedAt!==now){
      skyDue=groundPending();
      if(!skyDue)skyPaint();
    }
    const phase=Math.floor(time);
    if(view.s>.105||phase!==prevLight)request(true);
    prevLight=phase;
  }
  function stopClock(){
    cancelAnimationFrame(skyFrame);
    last=null;nextSky=0;skyDue=false;
  }
  function run(){
    stopClock();
    if(!active||document.hidden)return;
    if(enabled)skyFrame=requestAnimationFrame(tick);
    else{skyPaint();request();}
  }
  document.addEventListener('visibilitychange',run);
  function setMotion(value){enabled=value;run();}
  const streets=document.createElement('canvas'),sg=streets.getContext('2d',{willReadFrequently:true});
  let streetKey='',cameraKey='',decks;
  const buildings=[],decor=[];
  objects.forEach((obj,i)=>{
    const stamp=nav.shadows[obj.id];if(!stamp)return;
    (obj.tag?buildings:decor).push({obj,stamp,slope:obj.slope??nav.slopes[i]});
  });
  function shadowsLayer(g,screen,s,focus,w,h,ratio,style){
    if(!sheet)return;
    const instant=s>.105?Math.floor(time*4)/4:Math.floor(time);
    const camera=[w,h,ratio,...focus,s].join('/'),key=[camera,instant,style.key,day].join('/');
    if(shadowKey!==key){
      const width=Math.round(w*ratio),height=Math.round(h*ratio),sr=s*ratio;
      if(camera!==cameraKey){
        cameraKey=camera;
        decks=new Path2D();
        for(const p of nav.decks){
          const [x,y]=screen(p);if(x< -150*s||x>w+150*s||y< -110*s||y>h+110*s)continue;
          decks.moveTo(x,y);
          for(let i=2;i<8;i+=2)decks.lineTo(...screen([p[i],p[i+1]]));
          decks.closePath();
        }
      }
      function clear(ctx){
        const layer=ctx.canvas;
        if(layer.width!==width||layer.height!==height){layer.width=width;layer.height=height;}
        ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,width,height);
      }
      const [a,b,c,d]=solarMatrix(instant,day);
      function project(ctx,casters){
        for(const {obj,stamp,slope} of casters){
          const detail=obj.tag?1:clamp((stamp[5]*s*obj.scale-1.4)/.7,0,1);
          if(!detail)continue;
          const [x,y]=screen(obj.pos);
          if(x< -600*s||x>w+600*s||y< -400*s||y>h+400*s)continue;
          const alpha=style.opacity(obj);if(alpha<=0)continue;
          ctx.globalAlpha=alpha*detail;
          const scale=sr*obj.scale,inset=obj.shadowInset||0;
          const [left,top,sw,sh,ow,oh,ax,ay]=stamp;
          // The baked projection maps the inset to (.55,.24)*inset in the stamp.
          ctx.setTransform(scale*a,scale*(b-slope*a),scale*c,scale*(d-slope*c),x*ratio,y*ratio-scale*inset);
          ctx.drawImage(sheet,left,top,sw,sh,-ax-.55*inset,-ay-.24*inset,ow,oh);
        }
        ctx.globalAlpha=1;
      }
      clear(cg);
      // At phone overview scale the prop shadows are mostly subpixel.
      // Retain every pavilion shadow but skip the thousands of small casts.
      if(!style.compact&&s<=.18){
        // Reuse small scenery shadows until the sun moves by roughly a pixel.
        // Building shadows always follow the current scale and lighting.
        const next=[camera,style.key,Math.round(sunAngle(instant,day)*Math.max(22,300*s))].join('/');
        if(streetKey!==next){streetKey=next;clear(sg);project(sg,decor);}
        cg.drawImage(streets,0,0);
      }else if(!style.compact)project(cg,decor);
      project(cg,buildings);
      cg.setTransform(ratio,0,0,ratio,0,0);cg.globalCompositeOperation='destination-out';
      cg.fill(decks);cg.globalCompositeOperation='source-over';
      shadowKey=key;
    }
    g.globalAlpha=1-.25*night;
    g.drawImage(shadows,0,0,shadows.width/ratio,shadows.height/ratio);
    g.globalAlpha=1;
  }
  return {setDay,night:()=>night,lightGround,lightFixture,lightAir,elapsed:()=>time,enabled:()=>enabled,setMotion,start(){active=true;run();},stop(){active=false;stopClock();},
    view(w,h,ratio,focus,s,zoom,now){
      const fresh=!view||view.w!==w||view.h!==h||view.s!==s||view.focus!==focus||view.ratio!==ratio;
      const repaint=fresh||skyDue;
      view={w,h,ratio,focus,s,zoom,paintedAt:repaint?now:null};
      skyDue=false;
      if(repaint)skyPaint();else updateSun();
    },
    animals:()=>walkers.map(w=>w(time)).sort((a,b)=>a.depth-b.depth),shadowsLayer,
    onPreference(fn){media.addEventListener('change',event=>{setMotion(!event.matches);fn(enabled);});}};
}

