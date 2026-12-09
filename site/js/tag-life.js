import {drawBalloon,makeCloud} from './draw.js';
import {mapGround} from './tag-routes.js';
import {createSea} from './tag-sea.js';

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

export function cityLife(sky,nav,objects,request,landscape=null,bounds=null){
  const walkers=makeWalkers(nav.animals);
  const skyContext=sky.getContext('2d'),clouds=[makeCloud(1),makeCloud(2),makeCloud(3)];
  const shadows=document.createElement('canvas'),cg=shadows.getContext('2d');
  const sheet=new Image();sheet.onload=request;sheet.src='data/tag-atlas/mesh-shadows.webp';
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  let enabled=!media.matches,active=false,time=0,last=0,timer=0,prevLight=-1,view=null,shadowKey='',sunKey='';
  // Boats, sea animals, swells and the islet colonies sit under the clouds; birds in flight between clouds and balloon.
  const sea=landscape&&bounds?createSea(landscape,bounds,()=>skyPaint(),objects):null;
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
    }
    sea?.paint(g,view,time);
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

