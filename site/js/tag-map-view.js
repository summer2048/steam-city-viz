// One orthographic camera serves every zoom level. Survey pins and buildings have separate positions.
import {cityLife,paintAnimal} from './tag-life.js';
import {routePainter} from './tag-routes.js';
import {createTerrain} from './tag-terrain.js';
const BASE = 'data/tag-atlas/';
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
import {mapGround as project} from './tag-projection.js';

export function createMapView(canvas, atlas, nav, callbacks) {
  const g = canvas.getContext('2d');
  const {tags, sprites, terrain, axes} = atlas;
  const liveTerrain=createTerrain(atlas,request);
  const bounds = terrain.bounds;
  const center = [bounds[0] + bounds[2]/2, bounds[1] + bounds[3]/2];
  const cache = new Map(), masks = new Map(), contacts = new Map();
  const tagById = new Map(tags.map(t => [t.id,t]));
  const blockById=new Map(terrain.blocks.map(b=>[b.id,b]));
  function site(id,cell,z=0,tag=null,scale=1,block=tag?.block){
    const [x,y]=project(cell);return {id,tag,scale,block,depth:y,pos:[x,y-z]};
  }
  const buildings = tags.map(tag => site(tag.id,tag.cell,tag.z,tag));
  const buildingsByDepth=[...buildings].sort((a,b)=>a.depth-b.depth||a.pos[0]-b.pos[0]);
  const props = terrain.decor.map(([id,u,v,z,block]) => site(id,[u,v],z,null,blockById.get(block)?.decorScale||1,block));
  const decals = props.filter(p => !sprites[p.id].cells.length);
  const sorted = [...buildings,...props.filter(p => sprites[p.id].cells.length)].sort((a,b) => a.depth-b.depth || a.pos[0]-b.pos[0]);
  const roads=routePainter(nav,tags);
  const life=cityLife(canvas.parentElement.querySelector('.atlas-sky'),nav,[...buildings,...props],request);
  life.onPreference(callbacks.onMotion);
  let traceTarget=null,showRouteNames=false;
  const feature = new Map(buildings.map(b => [b.id,b]));
  const streetMembers=new Map(terrain.blocks.map(b=>[b.id,buildings.filter(o=>o.block===b.id).sort((a,b)=>a.depth-b.depth||a.pos[0]-b.pos[0])]));
  const extrema = [buildings.reduce((a,b) => a.tag.rate<b.tag.rate?a:b), buildings.reduce((a,b) => a.tag.rate>b.tag.rate?a:b)];
  // Cluster nearby survey sites at overview scale, independent of the camera's pan.
  const ranked=[...buildings].sort((a,b)=>b.tag.count-a.tag.count);
  const major=atlas.majorTags.map(id=>feature.get(id));
  const bySize=ranked.filter(b=>!extrema.includes(b)&&!major.includes(b));
  function clusters(rx,ry){
    const leaders=new Map(), grouped=new Set();
    for(const lead of bySize){
      if(grouped.has(lead.id))continue;
      const members=bySize.filter(b=>!grouped.has(b.id) && Math.hypot((b.pos[0]-lead.pos[0])/rx,(b.pos[1]-lead.pos[1])/ry)<=1);
      if(members.length<4)continue;
      leaders.set(lead.id,members);for(const b of members)grouped.add(b.id);
    }
    return {leaders,grouped};
  }
  const wideGroups=clusters(480,300),smallGroups=clusters(1300,810);
  let {leaders,grouped}=wideGroups;
  let width=1, height=1, ratio=1, fit=1, frame=0, selected=null, hover=null, zoom=1;
  let focus=[...center], active=false, start=null, moved=false, pinch=null, visible=[], labels=[];
  let reportedHover, hoveredSign=null, flight=null, painted=false;
  const emphasis=new Map(), motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
  const load = file => {
    if (!cache.has(file)) {
      const img=new Image();
      img.onload=request;
      img.onerror=() => { img.onerror=null; request(); };
      img.src=BASE+file;
      cache.set(file,img);
    }
    const img=cache.get(file);
    return img.complete && img.naturalWidth ? img : null;
  };
  const screen = ([x,y]) => [(x-focus[0])*fit*zoom+width/2,(y-focus[1])*fit*zoom+height/2];
  const world = ([x,y]) => [(x-width/2)/(fit*zoom)+focus[0],(y-height/2)/(fit*zoom)+focus[1]];
  const fromEvent = e => {const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];};
  const local = (zh,en) => callbacks.isZh()?zh:en;
  let highlightedBlock=null, pointedBlock=null;
  const rings=terrain.blocks.map(block=>{
    const xs=block.ring.map(p=>p[0]),ys=block.ring.map(p=>p[1]);
    return {block,left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)};
  });
  function pointBlock(id,departing=false){
    if(pointedBlock===id)return;
    pointedBlock=id;callbacks.onBlockHover(id,departing);request();
  }
  function blockPath(b){
    const path=new Path2D();
    b.ring.forEach((p,i)=>{const [x,y]=screen(p);if(i)path.lineTo(x,y);else path.moveTo(x,y);});
    path.closePath();return path;
  }
  function atBlock(point){
    const [x,y]=world(point);
    for(const {block,left,right,top,bottom} of rings){
      if(x<left||x>right||y<top||y>bottom)continue;
      let inside=false;
      for(let i=0,j=block.ring.length-1;i<block.ring.length;j=i++){
        const [ax,ay]=block.ring[i],[bx,by]=block.ring[j];
        if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;
      }
      if(inside)return block;
    }
    return null;
  }
  function request(){if(active && !frame)frame=requestAnimationFrame(draw);}
  function size() {
    const r=canvas.getBoundingClientRect();
    const nextRatio=Math.min(devicePixelRatio||1,2);
    if(!r.width||!r.height||(width===r.width&&height===r.height&&ratio===nextRatio))return;
    interruptCamera();hoveredSign=null;width=r.width;height=r.height;ratio=nextRatio;
    ({leaders,grouped}=width<550?smallGroups:wideGroups);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    fit=Math.min((width-Math.min(56,width*.15))/bounds[2],(height-Math.min(92,height*.17))/bounds[3]);request();
  }
  const observer=new ResizeObserver(size);observer.observe(canvas);
  function boundedFocus(point,level) {
    const dx=Math.min(bounds[2]*.4,width/(fit*level)*.18),dy=Math.min(bounds[3]*.4,height/(fit*level)*.18);
    return [clamp(point[0],bounds[0]-dx,bounds[0]+bounds[2]+dx),clamp(point[1],bounds[1]-dy,bounds[1]+dy+bounds[3])];
  }
  function constrain() {
    hoveredSign=null;
    focus=boundedFocus(focus,zoom);
  }
  function moveCamera(point,level){
    interruptCamera();
    const target=boundedFocus(point,level),dx=target[0]-focus[0],dy=target[1]-focus[1];
    const distance=Math.hypot(dx,dy),zoomRatio=level/zoom;
    pointBlock(null);hover=null;hoveredSign=null;
    if(!painted||motionPreference.matches||!life.enabled()||(distance*fit*zoom<.5&&Math.abs(zoomRatio-1)<.001)){
      focus=target;zoom=level;request();return;
    }
    // Interpolate the visible world width together with the centre. A long lateral journey
    // pulls back slightly, while a nearby doorway stays in view as the camera moves closer.
    const span=Math.max(width,height)/(fit*zoom),d=distance/span,endWidth=1/zoomRatio;
    let sample=t=>[t,zoomRatio**t],length=Math.abs(Math.log(zoomRatio));
    if(d>.0001){
      const diff=endWidth*endWidth-1;
      const r0=-Math.asinh((diff+4*d*d)/(4*d)),r1=-Math.asinh((diff-4*d*d)/(4*endWidth*d));
      const cosh0=Math.cosh(r0);length=r1-r0;
      sample=t=>{
        const r=r0+length*t;
        return [Math.sinh(length*t)/(2*d*Math.cosh(r)),Math.cosh(r)/cosh0];
      };
    }
    flight={from:focus,fromZoom:zoom,dx,dy,target,level,sample,start:null,duration:clamp(380+195*length,420,1100)};
    request();
  }
  function advanceCamera(now){
    if(!flight)return;
    const f=flight;
    f.start??=now;
    const elapsed=f.animation ? Number(f.animation.currentTime) : now-f.start;
    const t=clamp(elapsed/f.duration,0,1);
    if(t===1||motionPreference.matches||!life.enabled()){
      focus=f.target;zoom=f.level;cancelFlight();return;
    }
    const [pan,scale]=f.sample(t*t*(3-2*t));
    focus=[f.from[0]+f.dx*pan,f.from[1]+f.dy*pan];zoom=f.fromZoom*scale;
    request();
  }
  function magnify(factor, point=[width/2,height/2]) {
    interruptCamera();pointBlock(null);hover=null;
    const fixed=world(point);zoom=clamp(zoom*factor,.85,Math.max(16,1.15/fit));
    const now=world(point);focus=[focus[0]+fixed[0]-now[0],focus[1]+fixed[1]-now[1]];
    constrain();request();
  }
  function reset(){size();moveCamera(center,1);}
  function locate(id,level=5) {
    const item=feature.get(id);if(!item)return;
    size();load('sprites/'+id+'.webp');
    moveCamera([item.pos[0],item.pos[1]-100],Math.max(level,zoom,.32/fit));
  }
  function geometry(obj,enlarge=true) {
    const [x,y]=screen(obj.pos),sp=sprites[obj.id],s=fit*zoom*obj.scale*(1+(enlarge&&obj.tag?(emphasis.get(obj.id)||0)*.19:0));
    if(!sp)return [x-5,y-5,10,10];
    return [x-sp.anchor[0]*s,y-sp.anchor[1]*s,sp.size[0]*s,sp.size[1]*s];
  }
  function rectVisible([x,y,w,h]) {return x+w>=-4&&y+h>=-4&&x<=width+4&&y<=height+4;}
  function terrainLayer(s) {
    const [x,y]=screen(bounds);const img=load('terrain.webp');
    if(img)g.drawImage(img,x,y,bounds[2]*s,bounds[3]*s);
    canvas.dataset.terrain='overview';
    if(s<.27 || !img)return;
    const mesh=liveTerrain(width,height,ratio,focus,s);
    if(mesh){g.drawImage(mesh,0,0,width,height);canvas.dataset.terrain='mesh';return;}
    canvas.dataset.terrain='chunks';
    const step=terrain.chunkSize,side=step*s,keep=new Set();
    for(const [i,j] of terrain.chunks){
      const [a,b]=screen([bounds[0]+i*step,bounds[1]+j*step]);if(!rectVisible([a,b,side,side]))continue;
      const file='mesh/'+i+'-'+j+'.webp';keep.add(file);
      const image=load(file);if(image)g.drawImage(image,a,b,side+.15,side+.15);
    }
    if(cache.size>160)for(const file of cache.keys())if(file.startsWith('mesh/')&&!keep.has(file))cache.delete(file);
  }
  function outline(x,y,r,color,fill=false) {
    g.beginPath();g.moveTo(x,y-r*.52);g.lineTo(x+r,y);g.lineTo(x,y+r*.52);g.lineTo(x-r,y);g.closePath();
    if(fill){g.fillStyle=color;g.fill();}else{g.strokeStyle=color;g.lineWidth=2;g.stroke();}
  }
  function paintSprite(ctx,obj,box,cover,alpha,fetchDetail){
    const [x,y,w,h]=box,sp=sprites[obj.id];
    const file='sprites/'+obj.id+'.webp';
    const full=w>45&&(fetchDetail?load(file):cache.get(file));
    ctx.globalAlpha=alpha;
    if(full?.naturalWidth)ctx.drawImage(full,x,y,w,h);
    else if(cover)ctx.drawImage(cover,...sp.thumb,x,y,w,h);
    ctx.globalAlpha=1;
  }
  function drawObject(obj,cover,alpha=1){
    const box=geometry(obj);if(!rectVisible(box))return;
    if(!sprites[obj.id]){outline(box[0]+box[2]/2,box[1]+box[3]/2,6,'#713e2e',true);return;}
    paintSprite(g,obj,box,cover,alpha,true);
  }

  // Paint the entire travel corridor once. The compositor can move this canvas even
  // while a sprite decodes; labels and data pins stay sharp in the interactive canvas.
  function prepareTravel(f,cover,terrainImage){
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    const poses=[];
    for(let i=0;i<=40;i++){
      const t=i/40,[pan,scale]=f.sample(t*t*(3-2*t)),s=fit*f.fromZoom*scale;
      const x=f.from[0]+f.dx*pan,y=f.from[1]+f.dy*pan;
      poses.push({x,y,s});
      left=Math.min(left,x-width/(2*s));right=Math.max(right,x+width/(2*s));
      top=Math.min(top,y-height/(2*s));bottom=Math.max(bottom,y+height/(2*s));
    }
    left-=12;top-=12;right+=12;bottom+=12;
    const s=Math.min(Math.max(f.fromZoom,f.level)*fit*ratio,2560/(right-left),1920/(bottom-top));
    const art=document.createElement('canvas');
    const w=art.width=Math.ceil((right-left)*s),h=art.height=Math.ceil((bottom-top)*s),ctx=art.getContext('2d');
    const map=([x,y])=>[(x-left)*s,(y-top)*s];
    const [tx,ty]=map(bounds);
    ctx.drawImage(terrainImage,tx,ty,bounds[2]*s,bounds[3]*s);
    if(s>=.27){
      const side=terrain.chunkSize*s;
      for(const [i,j] of terrain.chunks){
        const x=tx+i*side,y=ty+j*side;if(x+side<0||x>w||y+side<0||y>h)continue;
        const chunk=cache.get('mesh/'+i+'-'+j+'.webp');
        if(chunk?.naturalWidth)ctx.drawImage(chunk,x,y,side+.15,side+.15);
      }
    }
    life.shadowsLayer(ctx,map,s,[(left+right)/2,(top+bottom)/2],w,h,1);
    function stamp(obj,opacity){
      const sp=sprites[obj.id];if(!sp||opacity<=0)return;
      const [x,y]=map(obj.pos),k=obj.scale*s;
      const a=x-sp.anchor[0]*k,b=y-sp.anchor[1]*k,bw=sp.size[0]*k,bh=sp.size[1]*k;
      if(a>w||b>h||a+bw<0||b+bh<0)return;
      paintSprite(ctx,obj,[a,b,bw,bh],cover,opacity,false);
    }
    if(s>.1)for(const d of decals)stamp(d,clamp((s-.1)/.12,0,1));
    roads.draw(ctx,map,w,h,s,highlightedBlock,selected,traceTarget);
    const animals=s>.105?life.animals():[];let next=0;
    for(const obj of sorted){
      while(next<animals.length&&animals[next].depth<=obj.depth)paintAnimal(ctx,animals[next++],map,s);
      const dimmed=highlightedBlock&&obj.block!==highlightedBlock;
      const opacity=obj.tag?1:clamp(.76+s,0,1);
      stamp(obj,dimmed ? opacity*.45 : opacity);
    }
    while(next<animals.length)paintAnimal(ctx,animals[next++],map,s);
    const clip=document.createElement('div');
    clip.setAttribute('aria-hidden','true');
    clip.style.cssText='position:absolute;inset:0;overflow:hidden;pointer-events:none';
    art.style.cssText='width:'+w+'px;height:'+h+'px;transform-origin:0 0;will-change:transform';
    clip.append(art);canvas.before(clip);f.clip=clip;
    const keys=poses.map(({x,y,s:scale})=>({
      transform:'translate3d('+(width/2+(left-x)*scale)+'px,'+(height/2+(top-y)*scale)+'px,0) scale('+scale/s+')'
    }));
    f.animation=art.animate(keys,{duration:f.duration,fill:'both'});
  }
  function cancelFlight(){
    if(!flight)return;
    flight.animation?.cancel();flight.clip?.remove();flight=null;
  }
  function interruptCamera(){
    if(!flight)return;
    advanceCamera(performance.now());cancelFlight();
  }
  function links() {
    if(!selected)return;
    const obj=feature.get(selected),t=obj.tag, [x,y]=screen(obj.pos);
    for(const r of roads.active()){
      const [a,b]=screen(r.points.at(-1));
      g.beginPath();g.arc(a,b,r.id===traceTarget?5:3.6,0,Math.PI*2);
      g.fillStyle='#fffdf5';g.fill();g.lineWidth=1.7;g.strokeStyle='#635442';g.stroke();
    }
    const [a,b]=screen(t.origin);
    g.beginPath();g.moveTo(a,b);g.lineTo(x,y);g.strokeStyle='#273e35';g.lineWidth=1.5;g.stroke();
    g.beginPath();g.arc(a,b,3,0,2*Math.PI);g.fillStyle='#ffedbb';g.fill();g.stroke();
    outline(x,y,Math.max(10,80*fit*zoom),'#a64c29');
  }
  function containsSign(r,[x,y]){return r&&x>=r.x&&y>=r.y&&x<r.x+r.w&&y<r.y+r.h;}
  function topLabel(point){
    if(hoveredSign?.item.id===hover&&containsSign(hoveredSign,point))return hoveredSign;
    return labels.findLast(l=>containsSign(l,point));
  }
  function placeLabel(ax,ay,w,h,margin=3){
    let best=null;
    for(const dy of [-h-6,5,-h-33,32,-h-58,56,-h-82,82]){
      for(const dx of [-w/2,5,-w-5,25,-w-25]){
        const x=clamp(ax+dx,4,width-w-4),y=clamp(ay+dy,3,height-h-17);
        const overlap=labels.reduce((n,r)=>n+Math.max(0,Math.min(x+w+margin,r.x+r.w)-Math.max(x-margin,r.x))*Math.max(0,Math.min(y+h+margin,r.y+r.h)-Math.max(y-margin,r.y)),0);
        if(flight&&!overlap)return [x,y];
        const score=overlap*20+Math.hypot(x+w/2-ax,y+h/2-ay)+(y>=ay?13:0);
        if(!best||score<best.score)best={x,y,score};
      }
    }
    return [best.x,best.y];
  }
  const tagText=t=>callbacks.isZh()?(t.tagZh||t.tag):t.tag;
  function categoryLabels(s,blockId,clusterFade,previous){
    const near=s>.155,mid=s>.085,compact=width<550;
    const numbers=new Map((s>=.15?streetMembers.get(blockId)||[]:[]).map((obj,i)=>[obj.id,String(i+1)]));
    const endpoints=new Map(roads.active().map((route,i)=>[route.id,i+1]));
    const budget=clamp(Math.floor(width*height/(near?17500:mid?29500:51000)),compact?3:8,near?40:19);
    function role(obj){
      const low=!selected&&zoom<2.3?extrema.indexOf(obj):-1;
      if(low>=0)return low?'high':'low';
      if(endpoints.has(obj.id))return 'route';
      if(clusterFade>.3&&leaders.has(obj.id))return 'cluster';
      return major.includes(obj)?'major':'category';
    }
    const rank={low:0,high:0,route:1,major:2,cluster:3,category:4};
    const candidates=visible.map(({obj})=>({obj,role:role(obj)}));
    candidates.sort((a,b)=>Number(b.obj.id===selected)-Number(a.obj.id===selected)||
      Number(b.obj.id===hover)-Number(a.obj.id===hover)||rank[a.role]-rank[b.role]||
      Number(b.obj.block===blockId)-Number(a.obj.block===blockId)||b.obj.tag.count-a.obj.tag.count);
    let normal=0;
    for(const {obj,role} of candidates){
      const id=obj.id,active=id===hover,chosen=id===selected,related=role==='route',inBlock=obj.block===blockId;
      const important=active||chosen||role!=='category';
      if(!important&&normal>=budget)continue;
      const [left,top,w,h]=geometry(obj,false),ax=left+w*.5,ay=top+Math.min(8,h*.09);
      if(ax<4||ax>width-4||ay<5||ay>height-15)continue;
      let text=tagText(obj.tag),badge=numbers.get(id);
      if(role==='high'||role==='low'){
        const side=role==='high'?local('最高','High'):local('最低','Low');
        text=side+' · '+(compact?'':text+' ')+obj.tag.rate.toFixed(2)+'%';badge=null;
      }
      if(related)badge=String(endpoints.get(id));
      if(role==='cluster')badge='×'+leaders.get(id).length;
      const font=(near||important&&!compact?'600 12px':'600 11px')+' system-ui,sans-serif';
      g.font=font;
      const prefix=badge?Math.max(19,Math.ceil(g.measureText(badge).width)+6):0;
      const bw=Math.ceil(g.measureText(text).width)+12+prefix,bh=near||important?19:16,margin=near?3:6;
      const old=previous.get(id);
      const stable=old&&old.text===text&&old.badge===badge&&Math.abs(old.ax-ax)+Math.abs(old.ay-ay)<.5;
      let position;
      if(stable&&(active||chosen))position=[old.x,old.y];
      else if(flight&&old?.text===text&&old.badge===badge){
        const x=old.x+ax-old.ax,y=old.y+ay-old.ay;
        if(x>=4&&x+bw<=width-4&&y>=3&&y+bh<=height-17&&
           !labels.some(r=>x<r.x+r.w+margin&&x+bw+margin>r.x&&y<r.y+r.h+margin&&y+bh+margin>r.y))position=[x,y];
      }
      const [x,y]=position||placeLabel(ax,ay,bw,bh,margin);
      if(!important&&(labels.some(r=>x<r.x+r.w+margin&&x+bw+margin>r.x&&y<r.y+r.h+margin&&y+bh+margin>r.y)||
          Math.hypot(ax-x-bw/2,ay-y-bh/2)>(near?85:48)))continue;
      const focus=active||chosen||traceTarget===id;
      const fill=chosen?'#603b30':active?'#ffebba':role==='low'?'#3e675d':role==='high'?'#895039':
        related?'#fff8e4':inBlock?'#fff5d9':blockId?'rgba(248,246,227,.84)':'rgba(250,247,228,.95)';
      const dark=chosen||(!active&&(role==='low'||role==='high'));
      g.beginPath();g.moveTo(ax,ay);g.lineTo(clamp(ax,x,x+bw),clamp(ay,y,y+bh));
      g.strokeStyle=focus?'#865a32':'#78816a';g.lineWidth=focus?1.4:.8;g.stroke();
      g.beginPath();g.roundRect(x,y,bw,bh,3);g.fillStyle=fill;g.fill();g.stroke();
      if(badge){
        g.fillStyle=focus?'#865a32':'#52664d';g.beginPath();g.roundRect(x+1,y+1,prefix-1,bh-2,2);g.fill();
        g.fillStyle='#fff8e4';g.textAlign='center';g.fillText(badge,x+prefix/2,y+bh-4);g.textAlign='left';
      }
      g.fillStyle=dark?'#fff7df':'#304537';g.fillText(text,x+prefix+6,y+bh-4);
      labels.push({item:obj,x,y,w:bw,h:bh,ax,ay,badge,text,relation:related});
      if(!important)normal++;
    }
  }
  function animateHover(){
    if(reportedHover!==hover){reportedHover=hover;callbacks.onHover(tagById.get(hover));}
    if(hover&&!emphasis.has(hover))emphasis.set(hover,0);
    let animating=false;
    for(const [id,v] of emphasis){
      const target=id===hover?1:0,next=motionPreference.matches?target:v+(target-v)*.29;
      if(Math.abs(target-next)<.02){if(target)emphasis.set(id,1);else emphasis.delete(id);}
      else{emphasis.set(id,next);animating=true;}
    }
    if(animating)request();
  }
  function axesLayer(){
    const xStep=zoom<2?5:zoom<6?2:1,yStep=zoom<2?10:5;
    g.font='11px system-ui,sans-serif';g.fillStyle='#455f55';g.strokeStyle='rgba(73,101,85,.35)';g.lineWidth=1;
    for(let v=0;v<=40;v+=xStep){const [x]=screen([(v-axes.xCenter)*axes.xStep,0]);if(x<34||x>width-20)continue;
      g.beginPath();g.moveTo(x,height-17);g.lineTo(x,height-11);g.stroke();g.fillText(v+'%',x-7,height-1);}
    for(let v=10;v<=95;v+=yStep){const y=screen([0,(axes.yCenter-v)*axes.yStep])[1];if(y<16||y>height-40)continue;
      g.fillText(v+'%',3,y);g.beginPath();g.moveTo(27,y-3);g.lineTo(33,y-3);g.stroke();}
  }
  function draw(now){
    frame=0;if(!active)return;
    const cover=load('overview.webp'),terrainImage=flight&&cover&&load('terrain.webp');
    if(flight&&flight.start===null&&terrainImage)prepareTravel(flight,cover,terrainImage);
    advanceCamera(now);painted=true;
    g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,width,height);
    animateHover();
    const s=fit*zoom,travel=Boolean(flight?.clip);
    life.view(width,height,ratio,focus,s,zoom,Boolean(travel));
    if(!travel){terrainLayer(s);life.shadowsLayer(g,screen,s,focus,width,height,ratio);}
    const block=blockById.get(pointedBlock||highlightedBlock||tagById.get(selected)?.block);
    if(block&&(pointedBlock||zoom>1.4)){
      const path=blockPath(block);
      if(pointedBlock){g.fillStyle='rgba(255,225,153,.12)';g.fill(path);}
      g.strokeStyle=pointedBlock?'#775b35':'#b57d4999';g.lineWidth=pointedBlock?2.5:2;
      if(!pointedBlock)g.setLineDash([5,5]);g.stroke(path);g.setLineDash([]);
    }
    const detailAlpha=clamp(.76+s,0,1);
    if(!travel&&s>.1)for(const d of decals)drawObject(d,cover,clamp((s-.1)/.12,0,1));
    if(!travel)roads.draw(g,screen,width,height,s,pointedBlock||highlightedBlock,selected,traceTarget);
    const previous=new Map(labels.map(sign=>[sign.item.id,sign]));
    visible=[];labels=[];
    const clusterFade=selected?0:clamp((2.1-zoom)/.6,0,1);
    const chosen=feature.get(selected),highlight=feature.get(hover)||chosen,chosenBox=highlight && geometry(highlight);
    const animals=!travel&&s>.105?life.animals().filter(a=>{const [x,y]=screen(a.pos);return x>=-24&&x<=width+24&&y>=-24&&y<=height+24;}):[];
    let animalIndex=0;
    function animalsUntil(depth){
      while(animalIndex<animals.length&&animals[animalIndex].depth<=depth)paintAnimal(g,animals[animalIndex++],screen,s);
    }
    for(const obj of travel?buildingsByDepth:sorted){
      animalsUntil(obj.depth);
      if(!obj.tag&&!detailAlpha)continue;
      const clustered=grouped.has(obj.id)&&!leaders.has(obj.id);
      if(clustered && clusterFade===1)continue;
      const box=geometry(obj);if(!rectVisible(box))continue;
      const occluding=chosenBox && obj!==highlight && obj.depth>highlight.depth &&
        box[0]<chosenBox[0]+chosenBox[2]&&box[0]+box[2]>chosenBox[0]&&box[1]<chosenBox[1]+chosenBox[3]&&box[1]+box[3]>chosenBox[1];
      const zoneAlpha = highlightedBlock && obj.block !== highlightedBlock ? .45 : 1;
      const objectAlpha = obj.tag ? (clustered ? 1-clusterFade : 1) : detailAlpha;
      if(!travel)drawObject(obj,cover,objectAlpha * (occluding ? .19 : 1) * zoneAlpha);
      if(obj.tag&&(!clustered||clusterFade<.5))visible.push({obj,box});
    }
    animalsUntil(Infinity);links();
    if(hover){
      const o=feature.get(hover),[a,b]=screen(o.pos);
      outline(a,b,Math.max(8,78*s),'#ce792d');
    }
    categoryLabels(s,highlightedBlock||pointedBlock||chosen?.block,clusterFade,previous);
    axesLayer();callbacks.onZoom(zoom);
  }
  function alphaAt(obj,box,px,py){
    const sp=sprites[obj.id];if(!sp)return true;
    const full=box[2]>45 && load('sprites/'+obj.id+'.webp');
    const key=obj.id+(full?'-native':'-overview');
    if(!masks.has(key)){
      const source=full || load('overview.webp');if(!source)return false;
      const [sx,sy,w,h]=full?[0,0,...sp.size]:sp.thumb, layer=document.createElement('canvas');layer.width=w;layer.height=h;
      const ctx=layer.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,sx,sy,w,h,0,0,w,h);
      masks.set(key,{data:ctx.getImageData(0,0,w,h).data,w,h});
    }
    const {data,w,h}=masks.get(key);
    const x=clamp(Math.floor((px-box[0])*w/box[2]),0,w-1),y=clamp(Math.floor((py-box[1])*h/box[3]),0,h-1);
    return data[4*(y*w+x)+3]>38;
  }
  function hit(point){
    const [x,y]=point;
    const label=topLabel(point);if(label)return label.item.id;
    for(let i=visible.length-1;i>=0;i--){
      const {obj,box}=visible[i], [a,b,w,h]=box;
      if(x>=a&&x<a+w&&y>=b&&y<b+h&&alphaAt(obj,box,x,y))return obj.id;
    }
    return null;
  }

  canvas.addEventListener('wheel',e=>{if(!active)return;e.preventDefault();magnify(Math.exp(-clamp(e.deltaY,-140,140)*.0025),fromEvent(e));},{passive:false});
  canvas.addEventListener('pointerdown',e=>{
    if(!active||e.button!==0)return;
    if(flight){interruptCamera();if(frame)cancelAnimationFrame(frame);draw(performance.now());}
    const p=fromEvent(e);canvas.setPointerCapture(e.pointerId);contacts.set(e.pointerId,p);
    pointBlock(null);start={point:p,focus:[...focus]};moved=false;
    if(contacts.size===2){const [a,b]=contacts.values();pinch={dist:Math.hypot(a[0]-b[0],a[1]-b[1]),mid:[(a[0]+b[0])/2,(a[1]+b[1])/2]};moved=true;}
  });
  canvas.addEventListener('pointermove',e=>{
    if(!active)return;const point=fromEvent(e);
    if(!contacts.has(e.pointerId)){
      if(e.pointerType==='touch'||flight)return;
      const sign=topLabel(point);hoveredSign=sign?.text?sign:null;
      const building=hit(point),links=building?[]:roads.linkHits(point,false);
      const lanes=building||links.length?[]:roads.walkHits(point,false);
      const id=building||(lanes.length===1?lanes[0]:null),block=tagById.get(id)?.block||atBlock(point)?.id||null;
      pointBlock(block);if(id!==hover){hover=id;request();}
      canvas.style.cursor=id||links.length||lanes.length||block?'pointer':'grab';return;
    }
    contacts.set(e.pointerId,point);
    if(pinch && contacts.size===2){
      const [a,b]=contacts.values(),dist=Math.hypot(a[0]-b[0],a[1]-b[1]),mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
      if(dist>2&&pinch.dist>2)magnify(dist/pinch.dist,pinch.mid);
      focus=[focus[0]-(mid[0]-pinch.mid[0])/(fit*zoom),focus[1]-(mid[1]-pinch.mid[1])/(fit*zoom)];pinch={dist,mid};constrain();request();return;
    }
    if(!start)return;
    const dx=point[0]-start.point[0],dy=point[1]-start.point[1];if(Math.hypot(dx,dy)>4)moved=true;
    if(moved){focus=[start.focus[0]-dx/(fit*zoom),start.focus[1]-dy/(fit*zoom)];hover=null;canvas.style.cursor='grabbing';constrain();request();}
  });
  const release=e=>{
    if(!contacts.has(e.pointerId))return;
    const point=fromEvent(e);
    if(!moved && contacts.size===1 && e.type==='pointerup'){
      const id=hit(point),touch=e.pointerType==='touch';
      const connections=roads.linkHits(point,touch),lanes=roads.walkHits(point,touch);
      callbacks.onChoices([]);
      if(topLabel(point)?.relation)callbacks.onLink(id);
      else if(id&&!selected&&zoom<1.92&&leaders.has(id))callbacks.onCluster(leaders.get(id).map(b=>b.id));
      else if(id)callbacks.onTag(id);
      else if(connections.length>1)callbacks.onChoices(connections,'link');
      else if(connections.length)callbacks.onLink(connections[0]);
      else if(lanes.length>1)callbacks.onChoices(lanes,'walk');
      else if(lanes.length)callbacks.onTag(lanes[0]);
      else{
        const block=atBlock(point);
        if(highlightedBlock&&(!block||block.id===highlightedBlock))callbacks.onClearBlock();
        else if(block)callbacks.onBlock(block.id);
      }
    }
    contacts.delete(e.pointerId);pinch=null;moved=true;
    start=contacts.size?{point:[...contacts.values()][0],focus:[...focus]}:null;canvas.style.cursor='grab';request();
  };
  canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);
  canvas.addEventListener('pointerleave',()=>{hoveredSign=null;pointBlock(null,true);hover=null;request();});
  canvas.addEventListener('keydown',e=>{
    const pan={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(pan){e.preventDefault();interruptCamera();focus=focus.map((v,i)=>v+pan[i]*100/(fit*zoom));constrain();request();}
    if(['+','=','-','Home'].includes(e.key)){e.preventDefault();if(e.key==='Home')reset();else magnify(e.key==='-' ? .75 : 1.35);}
  });
  return {start(){active=true;painted=false;size();life.start();request();},stop(){active=false;cancelFlight();painted=false;life.stop();pointBlock(null);contacts.clear();pinch=null;start=null;hover=null;},request,reset,locate,magnify,
    select(id){interruptCamera();hoveredSign=null;pointBlock(null);selected=tagById.has(id)?id:null;highlightedBlock=null;hover=null;traceTarget=null;showRouteNames=false;roads.select(tagById.get(selected));request();},
    toggleMotion(){life.setMotion(!life.enabled());return life.enabled();},motionEnabled:life.enabled,
    setTrace(id){traceTarget=id;request();},
    fitRoutes(){
      if(!selected)return;
      size();showRouteNames=true;
      const coords=roads.active().flatMap(r=>r.points);
      for(const id of [selected,...tagById.get(selected).links.map(l=>l[0])]){
        const o=feature.get(id),sp=sprites[id],[x,y]=o.pos;
        coords.push([x-(sp?.anchor[0]||0),y-(sp?.anchor[1]||0)],[x+(sp?sp.size[0]-sp.anchor[0]:0),y+40]);
      }
      const xs=coords.map(p=>p[0]),ys=coords.map(p=>p[1]);
      const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys);
      moveCamera([(l+r)/2,(t+b)/2],clamp(Math.min((width-64)/(r-l+1),(height-70)/(b-t+1))/fit,.78,Math.max(16,1.15/fit)));
    },
    setBlock(id){highlightedBlock=id;request();},
    fitBlock(id){
      const ring=blockById.get(id)?.ring;if(!ring)return;
      size();
      const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]);
      const left=Math.min(...xs)-100,right=Math.max(...xs)+100,top=Math.min(...ys)-170,bottom=Math.max(...ys)+65;
      for(const o of streetMembers.get(id))load('sprites/'+o.id+'.webp');
      moveCamera([(left+right)/2,(top+bottom)/2],clamp(Math.min((width-58)/(right-left),(height-60)/(bottom-top))/fit,.85,16));
    },
    hover(id){hoveredSign=null;hover=feature.has(id)?id:null;request();},
    district(ids,minZoom=2.2){
      size();
      const points=ids.map(i=>feature.get(i).pos),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
      const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys);
      moveCamera([(l+r)/2,(t+b)/2-70],clamp(Math.min((width-100)/(r-l+560),(height-100)/(b-t+600))/fit,minZoom,7));
    }};
}

