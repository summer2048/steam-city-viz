// One orthographic camera serves every zoom level. Survey pins and buildings have separate positions.
import {cityLife,paintAnimal,rasterSheet,panLayer} from './tag-life.js?v=cadence-41';
import {annualValue,annualText,rankChange,rankArrow,releaseStories,storyLead} from './tag-time.js?v=labels-70';
import {routePainter} from './tag-routes.js?v=cadence-41';
import {createTerrain} from './tag-terrain.js';
const BASE = 'data/tag-atlas/';
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
import {mapGround as project} from './tag-projection.js';

export function createMapView(canvas, atlas, nav, annual, callbacks) {
  // Rasterize the many small sprite stamps and their shadow / light layers
  // on the same backing store, avoiding per-frame GPU readbacks between them.
  const g = canvas.getContext('2d',{willReadFrequently:true});
  const {tags, sprites, terrain, axes} = atlas;
  let groundKey='';
  const liveTerrain=createTerrain(atlas,()=>{groundKey='';request();});
  const bounds = terrain.bounds;
  const cache = new Map(), masks = new Map(), contacts = new Map();
  const tagById = new Map(tags.map(t => [t.id,t]));
  const blockById=new Map(terrain.blocks.map(b=>[b.id,b]));
  function site(id,cell,z=0,tag=null,scale=1,block=tag?.block){
    const [x,y]=project(cell);return {id,tag,scale,block,depth:y,pos:[x,y-z]};
  }
  // Equal area at the baseline. Bound large swings to preserve clickable
  // footprints and keep the biggest risers within the illustrated streets.
  let byRank=true;
  const rankSpan=delta=>280+155*Math.tanh(delta/50);
  const peak=Math.max(...Object.values(annual.releases).flat());
  const countSpan=n=>145+375*Math.log1p(n/140)/Math.log1p(peak/140);
  const buildings = tags.map(tag => {
    const obj=site(tag.id,tag.cell,tag.z,tag),sp=sprites[tag.id];
    // The survey anchor is near the front door. Cast from inside the footprint,
    // about a fifth of the base width above the front edge in this projection.
    if(sp?.measuredBaseWidth)obj.shadowInset=Math.max(0,.21*sp.measuredBaseWidth-(sp.size[1]-sp.anchor[1]));
    const size=sp?Math.sqrt(sp.size[0]*sp.size[1]):1;
    obj.baseSize=size;
    obj.releases=annual.releases[tag.id];
    obj.ranks=annual.ranks[tag.id];
    obj.maxSpan=Math.max(countSpan(Math.max(...obj.releases)),rankSpan(obj.ranks[0]-Math.min(...obj.ranks)));
    return obj;
  });
  function maxBounds(obj){
    const sp=sprites[obj.id];
    const k=obj.tag?obj.maxSpan/obj.baseSize:obj.scale;
    const x=obj.pos[0]-(sp?.anchor[0]||0)*k,y=obj.pos[1]-(sp?.anchor[1]||0)*k;
    return [x,y,x+(sp?.size[0]||0)*k,y+(sp?.size[1]||0)*k];
  }
  // Fit the outermost facades at their maximum size, leaving the sea pannable.
  const edges=buildings.map(maxBounds);
  const limits=[0,1].map(axis=>[Math.min(...edges.map(e=>e[axis])),Math.max(...edges.map(e=>e[axis+2]))]);
  const center=limits.map(([a,b])=>(a+b)/2);
  const [cityWidth,cityHeight]=limits.map(([a,b])=>b-a);
  const roads=routePainter(nav,tags);
  const byDepth=(a,b)=>a.depth-b.depth||a.pos[0]-b.pos[0];
  const buildingsByDepth=[...buildings].sort(byDepth);
  // Relocate the atlas's freestanding lamp sprites to the curbs. Wall
  // fixtures stay on site. Keep the original slope index for other props.
  const props=[],districtStyles=new Map();
  terrain.decor.forEach(([id,u,v,z,block],i)=>{
    const n=Number(id.slice(1));
    if((n>=9&&n<=13)||(n>=176&&n<=185)||(n>=246&&n<=250)){
      if(!districtStyles.has(block))districtStyles.set(block,new Set());
      districtStyles.get(block).add(n<176?n-9:(n-176)%5);
      return;
    }
    const obj=site(id,[u,v],z,null,blockById.get(block)?.decorScale||1,block);
    obj.slope=nav.slopes[buildings.length+i];
    props.push(obj);
  });
  const lamps=roads.lamps.map(({pos,depth,door,spacing})=>{
    const block=tagById.get(door).block;
    // Keep each frontage consistent with its district's original artwork.
    // Double arms line the busiest streets, single arms the next tier.
    const variants=[...(districtStyles.get(block)||[0])];
    const variant=variants[Number(door.slice(1))%variants.length];
    const base=spacing===4?181:spacing===6?176:Number(block.slice(1))%2?9:246;
    const id='D'+String(base+variant).padStart(3,'0');
    return {id,pos,depth,block,scale:1,slope:0,streetLamp:true};
  });
  props.push(...lamps);
  const decals=props.filter(p=>!sprites[p.id].cells.length);
  const sorted=[...buildings,...props.filter(p=>sprites[p.id].cells.length)].sort(byDepth);
  const compactScene=sorted.filter(o=>o.tag||o.streetLamp);
  // At distance, cache the scenery that can be drawn before every pavilion.
  // Propagate overlaps in depth order: a tree in front of a moving facade (or
  // another such tree) must remain in the live scene. The grid is built once.
  const backdrop=[],foreground=[];
  function partitionScenery(){
    const grid=new Map();
    for(const obj of sorted){
      const rect=maxBounds(obj),[x,y,r,b]=rect,cells=[];
      for(let u=Math.floor(x/320);u<=Math.floor(r/320);u++){
        for(let v=Math.floor(y/320);v<=Math.floor(b/320);v++){
          const key=u+','+v;
          if(!grid.has(key))grid.set(key,[]);
          cells.push(grid.get(key));
        }
      }
      if(obj.tag||obj.streetLamp||cells.some(cell=>cell.some(a=>x<a[2]&&y<a[3]&&r>a[0]&&b>a[1]))){
        foreground.push(obj);
        for(const cell of cells)cell.push(rect);
      }else backdrop.push(obj);
    }
  }
  partitionScenery();
  const life=cityLife(canvas.parentElement.querySelector('.atlas-sky'),nav,[...buildings,...props],request,terrain.landscape,bounds,lamps,()=>frame!==0);
  life.onPreference(callbacks.onMotion);
  let traceTarget=null,showRouteNames=false;
  const feature = new Map(buildings.map(b => [b.id,b]));
  const streetMembers=new Map(terrain.blocks.map(b=>[b.id,buildings.filter(o=>o.block===b.id).sort((a,b)=>a.depth-b.depth||a.pos[0]-b.pos[0])]));
  const extrema = [buildings.reduce((a,b) => a.tag.rate<b.tag.rate?a:b), buildings.reduce((a,b) => a.tag.rate>b.tag.rate?a:b)];
  // Cluster nearby survey sites at overview scale, independent of the camera's pan.
  const ranked=[...buildings].sort((a,b)=>b.tag.count-a.tag.count);
  // The city view names only the two success landmarks and six release stories (see releaseStories), the same in both
  // size modes and throughout playback, and they never fold into a cluster.
  const stories=new Map(releaseStories(annual,new Set(extrema.map(b=>b.id))).map(story=>[story.id,story]));
  const bySize=ranked.filter(b=>!extrema.includes(b)&&!stories.has(b.id));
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
  const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
  const sharedSheets=new Set(['overview.webp',terrain.landscape?.plate,terrain.landscape?.sheet]);
  const decoding=new WeakSet();
  const pendingBase=new Set(['terrain.webp','overview.webp']);
  const load = file => {
    if (!cache.has(file)) {
      const img=new Image();
      // Let the browser decode large sheets off the animation path before
      // their first draw. The initial view may keep animating in the meantime.
      if(file==='terrain.webp'||sharedSheets.has(file))decoding.add(img);
      img.onload=async()=>{
        if(decoding.has(img)){
          try{await img.decode();}catch{/* Fall back to drawing the loaded image. */}
          decoding.delete(img);
        }
        pendingBase.delete(file);
        if(sharedSheets.has(file))cache.set(file,rasterSheet(img));
        if(file==='terrain.webp'||file.startsWith('mesh/'))groundKey='';
        request();
      };
      img.onerror=() => { pendingBase.delete(file); request(); };
      img.src=BASE+file;
      cache.set(file,img);
    }
    const img=cache.get(file);
    return img instanceof HTMLCanvasElement||img.complete&&img.naturalWidth&&!decoding.has(img) ? img : null;
  };
  const screen = ([x,y]) => [(x-focus[0])*fit*zoom+width/2,(y-focus[1])*fit*zoom+height/2];
  const world = ([x,y]) => [(x-width/2)/(fit*zoom)+focus[0],(y-height/2)/(fit*zoom)+focus[1]];
  const fromEvent = e => {const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];};
  const local = (zh,en) => callbacks.isZh()?zh:en;
  let highlightedBlock=null, pointedBlock=null;
  let focusIds=null, framing=null, selectionNeedsPaint=false;
  let pointedTag=null;   // the pavilion under the pointer, veiled or not: drives the hover card (callbacks.onPoint)
  // Everything outside an open pavilion group or block fades back: pavilions, props, ground decals and animals.
  // The veil eases in and out; veilIds keeps the last group while it fades away.
  let veil=0, veilIds=null, veilBlock=null, veilClock=0;
  const VEILED={tag:.22,prop:.16};
  // Around an open pavilion group (not a block) the scenery stays alive: props, decals and animals inside the convex
  // hull of the group's pavilions keep full colour; past it each one stays with a chance that falls to zero with
  // distance, so the open neighbourhood thins out into the veil instead of ending at a hard edge.
  let veilHull=null, veilKeep=null;
  const HULL_PAD=420;   // ground units: the footprint around the hull's corner pavilions
  const ground=([x,y])=>[x,2*y];   // world → ground plane (the projection halves heights)
  const chance=n=>{const v=Math.sin(n*12.9898+78.233)*43758.5453;return v-Math.floor(v);};
  function hullOf(points){
    const p=[...points].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    if(p.length<3)return p;
    const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
    const lower=[],upper=[];
    for(const q of p){while(lower.length>=2&&cross(lower.at(-2),lower.at(-1),q)<=0)lower.pop();lower.push(q);}
    for(const q of p.reverse()){while(upper.length>=2&&cross(upper.at(-2),upper.at(-1),q)<=0)upper.pop();upper.push(q);}
    return lower.slice(0,-1).concat(upper.slice(0,-1));
  }
  // Ground distance from a point to the hull: 0 inside; a hull of one or two pavilions is a point or a segment.
  function hullGap(h,[x,y]){
    let inside=h.length>=3,best=Infinity;
    for(let i=0;i<h.length;i++){
      const a=h[i],b=h[(i+1)%h.length],dx=b[0]-a[0],dy=b[1]-a[1],len=dx*dx+dy*dy;
      if(dx*(y-a[1])-dy*(x-a[0])<0)inside=false;
      const t=len?clamp(((x-a[0])*dx+(y-a[1])*dy)/len,0,1):0;
      best=Math.min(best,Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy));
    }
    return inside?0:best;
  }
  // How much of an object at `pos` (world) stays out of the veil, for its own fixed draw `luck` in [0,1).
  function keepAt(pos,luck){
    if(!veilHull)return 0;
    const gap=hullGap(veilHull.points,ground(pos))-HULL_PAD;
    if(gap<=0)return 1;
    const u=clamp(gap/veilHull.reach,0,1),odds=(1-u*u*(3-2*u))*1.12-.06;
    return clamp((odds-luck)*8+.5,0,1);
  }
  function surroundings(ids){
    const points=hullOf(ids.map(id=>ground(feature.get(id).pos)));
    let span=0;for(const a of points)for(const b of points)span=Math.max(span,Math.hypot(a[0]-b[0],a[1]-b[1]));
    veilHull={points,reach:clamp(span*.4,2000,4500)};
    veilKeep=new Map();
    props.forEach((obj,i)=>{const k=keepAt(obj.pos,chance(i+.5));if(k>0)veilKeep.set(obj,k);});
  }
  function setFocus(ids){
    focusIds=ids?.length?new Set(ids):null;
    selectionNeedsPaint=Boolean(focusIds);
    if(focusIds){
      veilIds=focusIds;veilBlock=highlightedBlock;
      if(veilBlock){veilHull=null;veilKeep=null;}else surroundings([...focusIds].filter(id=>feature.has(id)));
    }
  }
  // Opacity factor for an object under the veil at strength k (members of the open group or block keep 1).
  function veiled(obj,k=veil){
    if(!veilIds||k<=0||veilIds.has(obj.id)||(veilBlock&&obj.block===veilBlock))return 1;
    const kept=obj.tag?0:veilKeep?.get(obj)||0;
    return 1-k*(1-(obj.tag?VEILED.tag:VEILED.prop))*(1-kept);
  }
  const animalVeil=(a,k=veil)=>k?1-k*(1-VEILED.prop)*(1-keepAt(a.pos,chance(a.index*7.31+.2))):1;
  function easeVeil(){
    const target=focusIds?1:0,now=performance.now(),dt=veilClock?Math.min(.1,(now-veilClock)/1000):0;veilClock=now;
    veil=motionPreference.matches?target:veil+(target-veil)*Math.min(1,dt*9);
    if(Math.abs(target-veil)<.01){veil=target;veilClock=0;if(!veil){veilIds=null;veilBlock=null;veilHull=null;veilKeep=null;}return false;}
    return true;
  }
  function focusGround(ctx,map,w,h,s){
    if(!focusIds)return;
    const block=blockById.get(highlightedBlock);
    ctx.save();
    if(block){
      const path=blockPath(block,map),outside=new Path2D();
      outside.rect(0,0,w,h);outside.addPath(path);
      ctx.fillStyle='rgba(37,58,54,.24)';ctx.fill(outside,'evenodd');
      ctx.fillStyle='rgba(255,208,119,.12)';ctx.fill(path);
      ctx.strokeStyle='rgba(92,65,37,.78)';ctx.lineWidth=5;ctx.stroke(path);
      ctx.strokeStyle='rgba(255,221,147,.98)';ctx.lineWidth=2.4;ctx.stroke(path);
    }else if(selected){
      const obj=feature.get(selected),[x,y]=map(obj.pos);
      const radius=Math.max(22,s*sprites[obj.id].size[0]*obj.scale*.70);
      const wash=ctx.createRadialGradient(x,y-radius*.27,radius*.4,x,y-radius*.27,radius*3);
      wash.addColorStop(0,'rgba(41,64,61,0)');wash.addColorStop(1,'rgba(41,64,61,.12)');
      ctx.fillStyle=wash;ctx.fillRect(0,0,w,h);
    }
    ctx.restore();
  }
  const rings=terrain.blocks.map(block=>{
    const xs=block.ring.map(p=>p[0]),ys=block.ring.map(p=>p[1]);
    return {block,left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)};
  });
  function pointBlock(id,departing=false){
    if(pointedBlock===id||(id&&focusIds))return;
    pointedBlock=id;callbacks.onBlockHover(id,departing);request();
  }
  function blockPath(b,map=screen){
    const path=new Path2D();
    b.ring.forEach((p,i)=>{const [x,y]=map(p);if(i)path.lineTo(x,y);else path.moveTo(x,y);});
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
  // Clock-driven scenery and the timeline share a slow redraw budget.
  // Pointer input, camera movement, asset loads and explicit seeks bypass it.
  let nextGround=0;
  function request(ambient=false){
    if(!active||frame)return;
    if(ambient){
      const now=performance.now(),interval=lowPower?1000/6:100;
      if(now<nextGround)return;
      nextGround=Math.max(nextGround+interval,now+.75*interval);
    }
    frame=requestAnimationFrame(draw);
  }
  let slowFrames=0,lowPower=false;
  let place=null;   // the canvas centre on the page when last measured
  function size() {
    const r=canvas.getBoundingClientRect();
    // Keep the map near two megapixels on dense desktop displays. DOM labels
    // and axes retain the device resolution, small screens keep up to 2x.
    const cap=lowPower&&r.width<600?1.4:2;
    const nextRatio=Math.min(devicePixelRatio||1,cap,Math.max(1,Math.sqrt(2000000/(r.width*r.height))));
    const before=place,scale=fit*zoom;
    place=[r.left+scrollX+r.width/2,r.top+scrollY+r.height/2];
    if(!r.width||!r.height||(width===r.width&&height===r.height&&ratio===nextRatio))return false;
    interruptCamera();hoveredSign=null;width=r.width;height=r.height;ratio=nextRatio;
    ({leaders,grouped}=width<550?smallGroups:wideGroups);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    fit=Math.min((width-Math.min(48,width*.1))/cityWidth,(height-Math.min(90,height*.18))/cityHeight);
    // The side panel widens while a pavilion is open. Keep an automatic framing on its group, without a flight.
    if(framing){const [point,level]=frameTarget(framing);focus=boundedFocus(point,level);zoom=level;}
    // Otherwise (a pavilion let go, the panel narrowing) the map stays put on the page: same scale, and each spot
    // keeps what it showed; the canvas only uncovers or hides its edges.
    else if(painted&&before&&!(zoom===1&&focus[0]===center[0]&&focus[1]===center[1])){zoom=scale/fit;focus=[focus[0]+(place[0]-before[0])/scale,focus[1]+(place[1]-before[1])/scale];}
    request();return true;
  }
  // The observer runs after this frame's draw, and resizing cleared the canvas: paint now, not a blank frame first.
  const observer=new ResizeObserver(()=>{if(size()&&active&&painted){cancelAnimationFrame(frame);draw(performance.now());}});observer.observe(canvas);
  function boundedFocus(point,level) {
    const dx=Math.min(bounds[2]*.4,width/(fit*level)*.18),dy=Math.min(bounds[3]*.4,height/(fit*level)*.18);
    return [clamp(point[0],bounds[0]-dx,bounds[0]+bounds[2]+dx),clamp(point[1],bounds[1]-dy,bounds[1]+dy+bounds[3])];
  }
  function constrain() {
    hoveredSign=null;
    focus=boundedFocus(focus,zoom);
  }
  function moveCamera(point,level){
    interruptCamera();framing=null;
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
    interruptCamera();framing=null;pointBlock(null);hover=null;
    // A resize that kept the map's scale can leave the zoom outside these limits: the next step then only moves back toward them.
    const fixed=world(point);zoom=clamp(zoom*factor,Math.min(.7,zoom),Math.max(16,1.15/fit,zoom));
    const now=world(point);focus=[focus[0]+fixed[0]-now[0],focus[1]+fixed[1]-now[1]];
    constrain();request();
  }
  function reset(){size();moveCamera(center,1);}
  // Stroll opens on the busiest neighbourhood: of the views at this zoom centred on a pavilion, the one whose inner
  // four-fifths hold the most pavilions, re-centred on them.
  const OPENING=2.45;
  function openingFocus(level){
    const w=width/(fit*level)*.4,h=height/(fit*level)*.4;
    let best=center,most=-1;
    for(const a of buildings){
      let n=0,x=0,y=0;
      for(const b of buildings)if(Math.abs(b.pos[0]-a.pos[0])<w&&Math.abs(b.pos[1]-a.pos[1])<h){n++;x+=b.pos[0];y+=b.pos[1];}
      if(n>most){most=n;best=[x/n,y/n];}
    }
    return best;
  }
  function opening(){size();moveCamera(openingFocus(OPENING),OPENING);}
  function locate(id,level=5) {
    const item=feature.get(id);if(!item)return;
    size();load('sprites/'+id+'.webp');
    moveCamera([item.pos[0],item.pos[1]-100],Math.max(level,zoom,.32/fit));
  }
  // Fit a group of pavilions (and optionally the open street routes) into the map, clear of the controls and the
  // labels above the roofs, but never closer than a single located pavilion.
  function frameTarget({ids,routes}){
    const coords=routes?roads.active().flatMap(r=>r.points):[];
    for(const id of ids){
      const o=feature.get(id);if(!o)continue;
      const sp=sprites[id],[x,y]=o.pos;
      coords.push([x-(sp?.anchor[0]||0),y-(sp?.anchor[1]||0)],[x+(sp?sp.size[0]-sp.anchor[0]:0),y+40]);
    }
    const xs=coords.map(p=>p[0]),ys=coords.map(p=>p[1]);
    const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys);
    const left=28,right=Math.max(left+80,width-28),top=62,bottom=Math.max(top+80,height-24);
    const level=clamp(Math.min((right-left)/(r-l+1),(bottom-top)/(b-t+1))/fit,.78,Math.max(.78,.32/fit));
    const k=fit*level;
    return [[(l+r)/2-((left+right)/2-width/2)/k,(t+b)/2-((top+bottom)/2-height/2)/k],level];
  }
  function frameGroup(f){
    size();
    for(const id of f.ids)load('sprites/'+id+'.webp');
    const [point,level]=frameTarget(f);moveCamera(point,level);framing=f;
  }
  let yearPosition=-1,targetYear=0;
  function setRankMode(value){
    byRank=value;yearPosition=-1;
    setYear(targetYear);
  }
  function setYear(position,automatic=false){
    targetYear=position;
    if(yearPosition===position)return;
    if(flight)interruptCamera();
    if(!automatic)applyYear();
    request(automatic);
  }
  // Sample the latest slider position once per ground frame. Geometry,
  // labels, hit boxes and shadows all refer to that same instant.
  function applyYear(){
    if(yearPosition===targetYear)return;
    const position=yearPosition=targetYear;
    for(const obj of buildings){
      obj.span=byRank?rankSpan(obj.ranks[0]-annualValue(obj.ranks,position)):countSpan(annualValue(obj.releases,position));
      obj.scale=obj.span/obj.baseSize;
    }
    life.setDay(position/(annual.years.length-1));
  }
  const clustered=obj=>grouped.has(obj.id)&&!leaders.has(obj.id);
  function spriteStyle(s,clusterFade,k=veil){
    const detail=clamp(.76+s,0,1)*(1-.18*life.night());
    function opacity(obj){
      if(!obj.tag)return detail*veiled(obj,k);
      return (clustered(obj)?1-clusterFade:1)*veiled(obj,k);
    }
    // Only settings that change the static scenery belong in the cache key.
    const compact=width<600&&s<.06;
    const key=[byRank,selected,clusterFade,k,veilBlock,...(veilIds||[])].join('|');
    return {opacity,key,detail,compact};
  }
  function geometry(obj) {
    const [x,y]=screen(obj.pos),sp=sprites[obj.id],s=fit*zoom*obj.scale;
    if(!sp)return [x-5,y-5,10,10];
    return [x-sp.anchor[0]*s,y-sp.anchor[1]*s,sp.size[0]*s,sp.size[1]*s];
  }
  function rectVisible([x,y,w,h]) {return x+w>=-4&&y+h>=-4&&x<=width+4&&y<=height+4;}
  function waterLife(ctx,map,w,h,s,region,interior){
    const time=life.elapsed(),tau=2*Math.PI;
    function ripple(x,y,r,phase){
      const f=(time*.19+phase)%1;
      ctx.beginPath();ctx.ellipse(x,y,r*(.32+.68*f),r*(.09+.18*f),0,.12,2.98);
      ctx.strokeStyle='rgba(233,246,221,'+(.58*(1-f))+')';ctx.lineWidth=Math.max(.65,r*.038);ctx.stroke();
    }
    ctx.save();
    if(!interior){
      for(const [i,p] of (region.openWater||[]).entries()){
        const [x,y]=map(p);
        if(x>-20&&x<w+20&&y>0&&y<h)ripple(x,y,Math.min(36,145*s),i*.618);
      }
    }else for(const [i,[wx,wy,radius]] of (region.ponds||[]).entries()){
      const [x,y]=map([wx,wy]),r=radius*s;
      if(x+r<0||x-r>w||y+r<0||y-r>h)continue;
      ctx.save();ctx.translate(x,y);ctx.scale(r,r);
      ctx.beginPath();
      for(let j=0;j<=90;j++){
        const a=j*tau/90,k=.83+.08*Math.cos(3*a+i)+.055*Math.sin(5*a-i);
        const px=k*Math.cos(a),py=.46*k*Math.sin(a);
        if(j)ctx.lineTo(px,py);else ctx.moveTo(px,py);
      }
      ctx.closePath();const water=ctx.createRadialGradient(-.12,-.04,0,.04,0,.81);
      water.addColorStop(0,'#668f88');water.addColorStop(.66,'#8eafa0');water.addColorStop(1,'#b6bf99');
      ctx.fillStyle=water;ctx.fill();ctx.strokeStyle='#acb794';ctx.lineWidth=.035;ctx.stroke();
      ctx.clip();
      if(i%3===0&&r>12){
        const a=time*.27+i,fx=.33*Math.cos(a),fy=.14*Math.sin(a);
        ctx.save();ctx.translate(fx,fy);ctx.rotate(Math.atan2(.14*Math.cos(a),-.33*Math.sin(a)));
        ctx.fillStyle='#547c71';ctx.beginPath();ctx.ellipse(0,0,.068,.021,0,0,tau);ctx.fill();
        ctx.beginPath();ctx.moveTo(-.05,0);ctx.lineTo(-.10,-.026);ctx.lineTo(-.10,.026);ctx.fill();ctx.restore();
      }
      for(let j=0;j<3+(i%3);j++){
        const a=j*2.4+i,lx=.43+.13*Math.cos(a),ly=.06+.074*Math.sin(a);
        ctx.fillStyle=j%2?'#778e64':'#90a67a';ctx.beginPath();ctx.moveTo(lx,ly);
        ctx.ellipse(lx,ly,.061,.032,-.15,.42,6.1);ctx.closePath();ctx.fill();
      }
      ctx.scale(1/r,1/r);ripple(-r*.24,r*.09,r*.20,i*.33);ctx.restore();
    }
    ctx.restore();
  }
  function landscapeLayer(ctx,map,w,h,s,interior=false){
    const region=terrain.landscape;if(!region)return;
    if(!interior){
      const [x,y]=map(region.bounds),image=load(region.plate);
      if(image)ctx.drawImage(image,x,y,region.bounds[2]*s,region.bounds[3]*s);
      // Cool the water behind the land so the coast stays distinct at night.
      ctx.save();ctx.globalAlpha=.09+.32*life.night();ctx.fillStyle='#364d9a';ctx.fillRect(0,0,w,h);ctx.restore();
    }
    waterLife(ctx,map,w,h,s,region,interior);
    const sheet=load(region.sheet);if(!sheet)return;
    ctx.save();ctx.globalAlpha=interior ? .94 : .83;
    for(const [key,x,y,span] of interior?region.parks:region.outskirts){
      const rect=region.rects[key],[cx,cy]=map([x,y]),bw=span*s,bh=bw*rect[3]/rect[2];
      const l=cx-bw/2,t=cy-bh*.53;
      if(l+bw>=0&&l<w&&t+bh>=0&&t<h)ctx.drawImage(sheet,...rect,l,t,bw,bh);
    }
    ctx.restore();
  }
  // Keep a half-resolution terrain for wide views. Resampling the 7936 × 3840
  // original on every timeline frame can evict the decoded sprite sheets.
  let overviewTerrain;
  function terrainImage(s){
    const image=load('terrain.webp');
    if(!image||s*ratio>.125)return image;
    overviewTerrain??=rasterSheet(image,.5);
    return overviewTerrain;
  }
  // Only the land is static. Keep water, lamps and the moving light outside
  // this cache, and read the WebGL surface just once per camera position.
  const land=document.createElement('canvas'),lc=land.getContext('2d',{willReadFrequently:true});
  function terrainLayer(s){
    landscapeLayer(g,screen,width,height,s);
    const key=[width,height,ratio,s,...focus].join('/');
    if(key!==groundKey){
      groundKey=key;
      if(land.width!==canvas.width||land.height!==canvas.height){
        land.width=canvas.width;land.height=canvas.height;
      }
      lc.setTransform(ratio,0,0,ratio,0,0);lc.clearRect(0,0,width,height);
      paintTerrain(lc,s);
    }
    g.drawImage(land,0,0,land.width/ratio,land.height/ratio);
  }
  function paintTerrain(ctx,s) {
    const [x,y]=screen(bounds);const img=terrainImage(s);
    if(img)ctx.drawImage(img,x,y,bounds[2]*s,bounds[3]*s);
    canvas.dataset.terrain='overview';
    if(s<.27 || !img)return;
    const mesh=liveTerrain(width,height,ratio,focus,s);
    if(mesh){ctx.drawImage(mesh,0,0,width,height);canvas.dataset.terrain='mesh';return;}
    canvas.dataset.terrain='chunks';
    const step=terrain.chunkSize,side=step*s,keep=new Set();
    for(const [i,j] of terrain.chunks){
      const [a,b]=screen([bounds[0]+i*step,bounds[1]+j*step]);if(!rectVisible([a,b,side,side]))continue;
      const file='mesh/'+i+'-'+j+'.webp';keep.add(file);
      const image=load(file);if(image)ctx.drawImage(image,a,b,side+.15,side+.15);
    }
    if(cache.size>160)for(const file of cache.keys())if(file.startsWith('mesh/')&&!keep.has(file))cache.delete(file);
  }
  function outline(x,y,r,color,fill=false) {
    g.beginPath();g.moveTo(x,y-r*.52);g.lineTo(x+r,y);g.lineTo(x,y+r*.52);g.lineTo(x-r,y);g.closePath();
    if(fill){g.fillStyle=color;g.fill();}else{g.strokeStyle=color;g.lineWidth=2;g.stroke();}
  }
  const contourCache=new Map();
  const pavilionBlue=['#365d73','#a5dcf2'];
  const contourStyles={
    primary:[...pavilionBlue,5],
    hover:['#693d37','#ffcf77',3],
    related:[...pavilionBlue,3.3],
    block:['#87653e','#ffe0a0',1.85]
  };
  function spriteContour(ctx,obj,box,img,source,role){
    const [x,y,w,h]=box,[edge,light,radius]=contourStyles[role];
    // Keep the outline outside the connected silhouette, including when the sprite is faded.
    const width=Math.min(512,Math.max(8,Math.round(w/4)*4));
    const height=Math.max(1,Math.round(width*h/w)),scale=width/w;
    const key=[obj.id,role,source.length,width,height].join('/');
    let ring=contourCache.get(key);
    if(!ring){
      const pad=Math.ceil((radius+1)*scale)+2;
      ring=document.createElement('canvas');ring.width=width+2*pad;ring.height=height+2*pad;
      const mask=document.createElement('canvas');mask.width=ring.width;mask.height=ring.height;
      const m=mask.getContext('2d',{willReadFrequently:true}),rw=ring.width,rh=ring.height;
      m.drawImage(img,...source,pad,pad,width,height);
      const pixels=m.getImageData(0,0,rw,rh),rgba=pixels.data;
      const outside=new Uint8Array(rw*rh),queue=new Int32Array(rw*rh);
      let tail=1;outside[0]=1;
      function visit(p){
        if(!outside[p]&&rgba[4*p+3]===0){outside[p]=1;queue[tail++]=p;}
      }
      for(let i=0;i<tail;i++){
        const p=queue[i],col=p%rw;
        if(col)visit(p-1);if(col+1<rw)visit(p+1);
        if(p>=rw)visit(p-rw);if(p+rw<outside.length)visit(p+rw);
      }
      const r=ring.getContext('2d',{willReadFrequently:true});
      for(const [colour,distance] of [[edge,radius+.85],[light,radius]]){
        m.globalCompositeOperation='source-in';m.fillStyle=colour;m.fillRect(0,0,rw,rh);
        for(let i=0;i<16;i++){
          const a=i*Math.PI/8;r.drawImage(mask,distance*scale*Math.cos(a),distance*scale*Math.sin(a));
        }
      }
      for(let i=0;i<outside.length;i++)rgba[i*4+3]=outside[i]*255;
      m.putImageData(pixels,0,0);
      r.globalCompositeOperation='destination-in';r.drawImage(mask,0,0);
      if(contourCache.size>=96)contourCache.delete(contourCache.keys().next().value);
      contourCache.set(key,ring);
    }
    const pad=(ring.width-width)/2;
    ctx.drawImage(ring,x-pad/scale,y-pad*h/height,ring.width/scale,ring.height*h/height);
  }
  function paintSprite(ctx,obj,box,cover,alpha,fetchDetail){
    const [x,y,w,h]=box,sp=sprites[obj.id];
    const file=w>45&&'sprites/'+obj.id+'.webp';
    const full=file&&(fetchDetail?load(file):cache.get(file));
    ctx.globalAlpha=alpha;
    const role=obj.id===hover?'hover':obj.tag&&focusIds?.has(obj.id)&&(highlightedBlock?'block':selected?(obj.id===selected?'primary':'related'):null);
    if(role&&(full?.naturalWidth||cover))spriteContour(ctx,obj,box,full?.naturalWidth?full:cover,full?.naturalWidth?[]:sp.thumb,role);
    if(full?.naturalWidth)ctx.drawImage(full,x,y,w,h);
    else if(cover)ctx.drawImage(cover,...sp.thumb,x,y,w,h);
    if(obj.streetLamp||(!obj.tag&&fetchDetail))life.lightFixture(ctx,obj,box,sp);
    ctx.globalAlpha=1;
  }
  function drawObject(obj,cover,alpha=1,box=geometry(obj)){
    if(!rectVisible(box))return;
    if(!sprites[obj.id]){outline(box[0]+box[2]/2,box[1]+box[3]/2,6,'#713e2e',true);return;}
    paintSprite(g,obj,box,cover,alpha,true);
  }

  const scenery=panLayer();
  function drawScenery(s,style,cover){
    // At phone overview scale, keep buildings clear of the tiny scenery.
    g.globalAlpha=style.detail;
    scenery(g,screen,s,width,height,style.compact,style.key,(ctx,pad)=>{
      for(const obj of style.compact?sorted:backdrop){
        if(obj.tag||obj.streetLamp)continue;
        const box=geometry(obj),[x,y,bw,bh]=box;
        if(x+bw>=-pad&&y+bh>=-pad&&x<width+pad&&y<height+pad)paintSprite(ctx,obj,box,cover,veiled(obj),false);
      }
    });
    g.globalAlpha=1;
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
    const w=art.width=Math.ceil((right-left)*s),h=art.height=Math.ceil((bottom-top)*s),ctx=art.getContext('2d',{willReadFrequently:true});
    const map=([x,y])=>[(x-left)*s,(y-top)*s];
    const [tx,ty]=map(bounds);
    landscapeLayer(ctx,map,w,h,s);
    ctx.drawImage(terrainImage,tx,ty,bounds[2]*s,bounds[3]*s);
    if(s>=.27){
      const side=terrain.chunkSize*s;
      for(const [i,j] of terrain.chunks){
        const x=tx+i*side,y=ty+j*side;if(x+side<0||x>w||y+side<0||y>h)continue;
        const chunk=cache.get('mesh/'+i+'-'+j+'.webp');
        if(chunk?.naturalWidth)ctx.drawImage(chunk,x,y,side+.15,side+.15);
      }
    }
    landscapeLayer(ctx,map,w,h,s,true);
    // The flight shows the scene as it will be on arrival, veil included.
    const k=focusIds?1:0,style=spriteStyle(s,0,k);
    life.lightGround(ctx,map,s,w,h,style);
    life.shadowsLayer(ctx,map,s,[(left+right)/2,(top+bottom)/2],w,h,1,style);
    function stamp(obj,opacity){
      const sp=sprites[obj.id];if(!sp||opacity<=0)return;
      const [x,y]=map(obj.pos),k=s*obj.scale;
      const a=x-sp.anchor[0]*k,b=y-sp.anchor[1]*k,bw=sp.size[0]*k,bh=sp.size[1]*k;
      if(a>w||b>h||a+bw<0||b+bh<0)return;
      paintSprite(ctx,obj,[a,b,bw,bh],cover,opacity,false);
    }
    const decalAlpha=clamp((s-.1)/.12,0,1);
    focusGround(ctx,map,w,h,s);
    if(s>.1)for(const d of decals)stamp(d,decalAlpha*veiled(d,k));
    roads.draw(ctx,map,w,h,s,highlightedBlock,selected,traceTarget);
    const animals=s>.105?life.animals():[];let next=0;
    const walk=a=>{ctx.globalAlpha=animalVeil(a,k);paintAnimal(ctx,a,map,s);ctx.globalAlpha=1;};
    for(const obj of sorted){
      while(next<animals.length&&animals[next].depth<=obj.depth)walk(animals[next++]);
      if(obj.id!==selected)stamp(obj,style.opacity(obj));
    }
    while(next<animals.length)walk(animals[next++]);
    life.lightAir(ctx,w,h);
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
        const x=clamp(ax+dx,4,width-w-4);
        // Keep the labels clear of Pause and the block exit control.
        const y=clamp(ay+dy,focusIds||x+w>width-150?43:3,height-h-3);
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
    const endpoints=new Set(roads.active().map(route=>route.id));
    // City scale (nothing open, up to 3.6×) names only the stories; closer in, other names fill a budget, without numbers.
    const city=!focusIds&&zoom<3.6;
    const budget=city?0:clamp(Math.floor(width*height/(near?17500:mid?29500:51000)),compact?3:8,near?40:19);
    function role(obj){
      const low=city?extrema.indexOf(obj):-1;
      if(low>=0)return low?'high':'low';
      if(city&&stories.has(obj.id))return 'story';
      return endpoints.has(obj.id)?'route':'category';
    }
    const rank={low:0,high:0,story:1,route:1,category:4};
    // Veiled pavilions carry no sign while something is open.
    const candidates=visible.filter(({obj})=>!focusIds||focusIds.has(obj.id)).map(({obj,box})=>({obj,box,role:role(obj)}));
    candidates.sort((a,b)=>Number(b.obj.id===selected)-Number(a.obj.id===selected)||
      Number(b.obj.id===hover)-Number(a.obj.id===hover)||rank[a.role]-rank[b.role]||
      Number(b.obj.block===blockId)-Number(a.obj.block===blockId)||b.obj.tag.count-a.obj.tag.count);
    let normal=0;
    for(const {obj,box,role} of candidates){
      const id=obj.id,active=id===hover,chosen=id===selected,related=role==='route',inBlock=obj.block===blockId;
      const important=active||chosen||role!=='category';
      if(!important&&normal>=budget)continue;
      const [left,top,w,h]=box,ax=left+w*.5,ay=top+Math.min(8,h*.09);
      if(ax<3||ax>width-4||ay<5||ay>height-3)continue;
      // A sign is the tag's name. A muted lead says why a city-scale sign is there, and the number after the name is
      // that story's own; only the open or pointed tag also carries the size mode's measure.
      let text=tagText(obj.tag),lead='',delta=0;
      if(role==='high'||role==='low'){
        lead=(role==='high'?local('成功率最高','Highest success'):local('成功率最低','Lowest success'))+' · ';
        text=(compact?'':text+' ')+obj.tag.rate.toFixed(2)+'%';
      }
      const story=role==='story'?stories.get(id):null,total=n=>n.toLocaleString('en-US');
      if(story&&!active&&!chosen){
        if(!compact)lead=storyLead(story.kind,local)+' · ';
        if(story.kind==='rise'||story.kind==='fall')delta=rankChange(obj.ranks,yearPosition);
        else if(story.kind==='gain'||story.kind==='drop')text+=' '+total(obj.releases[0])+' → '+annualText(obj.releases,yearPosition);
        else if(!compact)text+=local(' 共 '+total(story.total),' '+total(story.total)+' total');
      }
      // The open or pointed tag carries the size mode's measure: the rank change since 2018 as a coloured badge with
      // its current rank, or the year's releases with the 2018–2024 total.
      if((active||chosen)&&role!=='high'&&role!=='low'){
        if(story)lead=storyLead(story.kind,local)+' · ';
        if(byRank){delta=rankChange(obj.ranks,yearPosition);text+=' · '+(Number.isInteger(yearPosition)?'':'≈')+'#'+(obj.ranks[0]-delta);}
        else text+=' · '+annualText(obj.releases,yearPosition)+local('（共 '+total(obj.tag.count)+'）',' ('+total(obj.tag.count)+' total)');
      }
      const arrow=delta?rankArrow(delta):null;
      const labelScale=chosen?1.2:1;
      const fontSize=Math.round((near||important&&!compact?13:12)*labelScale);
      g.font='600 '+fontSize+'px system-ui,sans-serif';
      const prefix=arrow?Math.max(19*labelScale,Math.ceil(g.measureText(arrow).width)+6*labelScale):0,key=arrow||'',sign=lead+text;
      const bw=Math.ceil(g.measureText(sign).width)+12*labelScale+prefix,bh=Math.round((near||important?21:18)*labelScale),margin=near?3:6;
      const old=previous.get(id);
      const stable=old&&old.w===bw&&old.text===sign&&old.badge===key&&Math.abs(old.ax-ax)+Math.abs(old.ay-ay)<.5;
      let position;
      if(stable&&(active||chosen))position=[old.x,old.y];
      else if(flight&&old?.w===bw&&old.text===sign&&old.badge===key){
        const x=old.x+ax-old.ax,y=old.y+ay-old.ay;
        if(x>=4&&x+bw<=width-4&&y>=3&&y+bh<=height-3&&
           !labels.some(r=>x<r.x+r.w+margin&&x+bw+margin>r.x&&y<r.y+r.h+margin&&y+bh+margin>r.y))position=[x,y];
      }
      const [x,y]=position||placeLabel(ax,ay,bw,bh,margin);
      if(!important&&(labels.some(r=>x<r.x+r.w+margin&&x+bw+margin>r.x&&y<r.y+r.h+margin&&y+bh+margin>r.y)||
          Math.hypot(ax-x-bw/2,ay-y-bh/2)>(near?85:48)))continue;
      const focus=active||chosen||traceTarget===id||routeHover===id;
      const fill=chosen?'#533453':active?'#ffebba':role==='low'?'#3e675d':role==='high'?'#895039':
        related?'#fff8e4':inBlock?'#fff5d9':blockId?'rgba(248,246,227,.84)':'rgba(250,247,228,.95)';
      const dark=chosen||(!active&&(role==='low'||role==='high'));
      g.beginPath();g.moveTo(ax,ay);g.lineTo(clamp(ax,x,x+bw),clamp(ay,y,y+bh));
      g.strokeStyle=focus?'#865a32':'#78816a';g.lineWidth=focus?1.4:.8;g.stroke();
      g.beginPath();g.roundRect(x,y,bw,bh,3);g.fillStyle=fill;g.fill();g.stroke();
      if(arrow){
        g.fillStyle=delta>0?'#a34621':'#245679';
        g.beginPath();g.roundRect(x+1,y+1,prefix-1,bh-2,2);g.fill();
        g.fillStyle='#fff8e4';g.textAlign='center';g.fillText(arrow,x+1+(prefix-1)/2,y+bh-4*labelScale);g.textAlign='left';
      }
      const tx=x+prefix+6*labelScale,ty=y+bh-4*labelScale;
      const after=lead?g.measureText(lead).width:0;
      if(lead){g.fillStyle=dark?'#e8d8b8':'#7d6a55';g.fillText(lead,tx,ty);}
      g.fillStyle=dark?'#fff7df':'#302944';g.fillText(text,tx+after,ty);
      labels.push({item:obj,x,y,w:bw,h:bh,ax,ay,badge:key,text:sign,relation:related});
      if(!important)normal++;
    }
  }
  // The scales live outside the canvas. Only camera changes move the ticks.
  const xAxis=canvas.parentElement.querySelector('.atlas-axis-x');
  const yAxis=canvas.parentElement.querySelector('.atlas-axis-y');
  let lastAxes='';
  function axesLayer(){
    const scale=fit*zoom,key=[width,height,...focus,scale].join('/');
    if(key===lastAxes)return;
    lastAxes=key;callbacks.onZoom(zoom);
    function ticks(axis,side,zero,unit,limit,maxValue,spacing,pad){
      const step=[.1,.2,.5,1,2,5,10,20,25,50,100].find(n=>n*unit>=spacing)||100;
      const lo=Math.max(0,Math.ceil((pad-zero)/unit/step-1e-8));
      const hi=Math.min(maxValue,(limit-pad-zero)/unit);
      let n=0;
      for(let i=lo;i*step<=hi+1e-8;i++){
        const value=Number((i*step).toFixed(1));
        const mark=axis.children[n++]||axis.appendChild(document.createElement('span'));
        if(mark.textContent!==value+'%')mark.textContent=value+'%';
        mark.style[side]=Math.round(zero+value*unit)+'px';
      }
      while(axis.childElementCount>n)axis.lastChild.remove();
    }
    ticks(xAxis,'left',screen([-axes.xCenter*axes.xStep,0])[0],axes.xStep*scale,width,40,width<550?54:68,15);
    ticks(yAxis,'bottom',height-screen([0,axes.yCenter*axes.yStep])[1],axes.yStep*scale,height,100,width<550?36:44,9);
  }
  function draw(now){
    frame=0;if(!active)return;
    // Step down only after sustained expensive frames, not on a single
    // image decode. Apply the new backing size immediately before repaint.
    const began=performance.now();
    applyYear();
    if(!lowPower&&slowFrames>=8&&width<600&&!flight&&!pinch){
      lowPower=true;size();
    }
    const cover=load('overview.webp');
    // Present the selected scene at the current pose before building the travel canvas.
    if(selectionNeedsPaint && flight && flight.start===null){
      request();
    }else{
      if(flight && flight.start===null && cover){
        const ground=terrainImage(Math.max(flight.fromZoom,flight.level)*fit);
        if(ground)prepareTravel(flight,cover,ground);
      }
      advanceCamera(now);
    }
    selectionNeedsPaint=false;painted=true;
    const veiling=easeVeil();
    g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,width,height);
    if(reportedHover!==hover){reportedHover=hover;callbacks.onHover(tagById.get(hover),lastHint);}
    const s=fit*zoom,travel=Boolean(flight?.clip);
    const focusing=Boolean(focusIds);
    const clusterFade=focusing?0:clamp((2.1-zoom)/.6,0,1);
    const style=spriteStyle(s,clusterFade);
    life.view(width,height,ratio,focus,s,zoom,now);
    if(!travel){
      terrainLayer(s);landscapeLayer(g,screen,width,height,s,true);
      life.lightGround(g,screen,s,width,height,style);
      if(cover)life.shadowsLayer(g,screen,s,focus,width,height,ratio,style);
    }
    // Pointing at a block outlines it only while nothing is open; an open block is outlined above the veil.
    if(pointedBlock&&!focusing){
      const path=blockPath(blockById.get(pointedBlock));
      g.fillStyle='rgba(255,208,109,.25)';g.fill(path);
      g.strokeStyle='#382242';g.lineWidth=5;g.stroke(path);
      g.strokeStyle='#ffdc7b';g.lineWidth=2.5;g.stroke(path);
    }
    const decalAlpha=clamp((s-.1)/.12,0,1);
    if(!travel)focusGround(g,screen,width,height,s);
    if(!travel&&s>.1)for(const d of decals)drawObject(d,cover,decalAlpha*veiled(d));
    if(!travel)roads.draw(g,screen,width,height,s,highlightedBlock||pointedBlock,selected,routeHover||traceTarget);
    const previous=new Map(labels.map(sign=>[sign.item.id,sign]));
    visible=[];labels=[];
    // With a group open, its members stay solid; only the pavilion under the pointer clears what stands in front of it.
    const chosen=feature.get(selected),highlight=feature.get(hover)||chosen,chosenBox=highlight && geometry(highlight);
    const animals=!travel&&s>.105?life.animals().filter(a=>{const [x,y]=screen(a.pos);return x>=-24&&x<=width+24&&y>=-24&&y<=height+24;}):[];
    let animalIndex=0;
    function animalsUntil(depth){
      while(animalIndex<animals.length&&animals[animalIndex].depth<=depth){
        const a=animals[animalIndex++];g.globalAlpha=animalVeil(a);paintAnimal(g,a,screen,s);g.globalAlpha=1;
      }
    }
    // Close views interleave moving animals with individual props.
    const cached=!travel&&cover&&s<=.105&&!veiling;
    if(cached)drawScenery(s,style,cover);
    const scene=travel?buildingsByDepth:cached?(style.compact?compactScene:foreground):sorted;
    for(const obj of scene){
      animalsUntil(obj.depth);
      const inCluster=clusterFade>0&&obj.tag&&clustered(obj);
      if(inCluster&&clusterFade===1)continue;
      const box=geometry(obj);if(!rectVisible(box))continue;
      const occluding=chosenBox && obj!==highlight && obj.depth>highlight.depth &&
        box[0]<chosenBox[0]+chosenBox[2]&&box[0]+box[2]>chosenBox[0]&&box[1]<chosenBox[1]+chosenBox[3]&&box[1]+box[3]>chosenBox[1];
      const objectAlpha=style.opacity(obj)*(occluding ? .48 : 1);
      if(!travel&&obj!==chosen)drawObject(obj,cover,objectAlpha,box);
      if(obj.tag&&(!inCluster||clusterFade<.5))visible.push({obj,box});
    }
    animalsUntil(Infinity);
    if(!travel&&s>.105)steam(visible);
    if(!travel)life.lightAir(g,width,height);
    // Paint the primary pavilion in screen space on every frame, including camera travel.
    if(chosen)drawObject(chosen,cover);
    links();
    if(hover){
      const o=feature.get(hover),[a,b]=screen(o.pos);
      outline(a,b,Math.max(8,78*s),'#ce792d');
    }
    categoryLabels(s,focusing?highlightedBlock:pointedBlock,clusterFade,previous);
    axesLayer();
    if(!lowPower&&width<600&&ratio>1.4&&!pendingBase.size&&!flight){
      slowFrames=clamp(slowFrames+(performance.now()-began>27?1:-1),0,8);
    }
    if(veiling)request();
  }
  // Steam from the chimneys: a third of the pavilions breathe a slow plume that rises, swells and leans with the wind.
  // Drawn like the steam painted on the sprites: every puff's outline first, then all the fills over them, so one
  // ink line wraps the whole plume. Middle distance only: it needs the map to repaint with the city's life, and it
  // fades out as a pavilion grows past ~50 px, before the sprite's own detail shows that the plume has no chimney.
  // A veiled pavilion's plume fades with it.
  function steam(list){
    const time=life.elapsed(),puffs=[];
    for(const {obj,box} of list){
      const n=parseInt(obj.id.replace(/\D/g,''),10)||0;if(n%3)continue;
      const [bx,by,bw,bh]=box,veil=veiled(obj)*clamp((74-bw)/24,0,1);if(veil<.05)continue;
      const cx=bx+bw*(.34+.32*((n*.371)%1)),cy=by+bh*.12,phase=(n*.618)%1,period=6+(n%5)*.7;
      for(let i=0;i<11;i++){
        const p=(time/period+i/11+phase)%1,a=Math.min(1,p*9)*(1-p)**.8*veil;if(a<.03)continue;
        const r=bw*(.04+.1*p),x=cx+p*p*bw*.42+Math.sin(time*.8+i*1.7+n)*bw*.012*p,y=cy-p*bh*.5;
        puffs.push([x,y,r,a,p]);
      }
    }
    if(!puffs.length)return;
    g.lineWidth=1.6;
    for(const [x,y,r,a,p] of puffs){g.strokeStyle='rgba(98,78,72,'+(a*.8*(1-p*.7)).toFixed(3)+')';g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.stroke();}
    for(const [x,y,r,a] of puffs){
      g.fillStyle='rgba(252,249,243,'+Math.min(1,a*1.05).toFixed(3)+')';g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fill();
      g.fillStyle='rgba(216,206,198,'+(a*.45).toFixed(3)+')';g.beginPath();g.arc(x+r*.22,y+r*.3,r*.62,0,2*Math.PI);g.fill();
    }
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
    // The open set is painted above the veil, so it is tested first.
    const order=focusIds?[...visible.filter(v=>!focusIds.has(v.obj.id)),...visible.filter(v=>focusIds.has(v.obj.id))]:visible;
    for(let i=order.length-1;i>=0;i--){
      const {obj,box}=order[i], [a,b,w,h]=box;
      if(x>=a&&x<a+w&&y>=b&&y<b+h&&alphaAt(obj,box,x,y))return obj.id;
    }
    return null;
  }

  canvas.addEventListener('wheel',e=>{if(!active)return;e.preventDefault();magnify(Math.exp(-clamp(e.deltaY,-140,140)*.0025),fromEvent(e));},{passive:false});
  // Hover intent: what the pointer is over takes effect only once it rests there for a moment, so sweeping the
  // mouse across the map no longer flashes every pavilion, hover card and block peek it passes. Leaving to empty
  // ground has a short grace, so crossing the gap between two neighbours does not blink.
  const DWELL_TAG=75, DWELL_BLOCK=200, GRACE=140;
  let lastHint=null,routeHover=null;
  let tagTimer=0, blockTimer=0, tagPending=null, blockPending=null, aimPoint=null;
  function aimAt(point){
    const building=hit(point),links=building?[]:roads.linkHits(point,false);
    const lanes=building||links.length?[]:roads.walkHits(point,false);
    const raw=building||(lanes.length===1?lanes[0]:null);
    // A veiled pavilion can still be clicked, but pointing at it changes nothing on an open selection.
    const id=focusIds&&!focusIds.has(raw)?null:raw;
    const block=focusIds?null:tagById.get(id)?.block||atBlock(point)?.id||null;
    const relation=topLabel(point)?.relation;
    const hint=relation||links.length?local('点白线或编号，查看共有游戏','Click the link or number for shared games'):
      building===selected&&selected?local('再次点击取消选中','Click again to deselect'):
      building&&!selected&&zoom<1.92&&leaders.has(building)?local('点击展开相邻标签','Click to expand nearby tags'):
      !building&&lanes.length?local('点击小路进入展馆','Follow this path to a tag'):
      !building&&block?local('点击街坊，放大比较相邻类别','Open this block to compare nearby tags'):null;
    return {raw,id,block,hint,route:relation?raw:links[0]||null,cursor:building||id||links.length||lanes.length||block?'pointer':'grab'};
  }
  function applyTag(aim){
    if(aim.raw!==pointedTag){pointedTag=aim.raw;callbacks.onPoint?.(tagById.get(aim.raw)||null);}
    if(aim.id!==hover){hover=aim.id;request();}
  }
  function settleHover(){lastHint=routeHover=null;clearTimeout(tagTimer);clearTimeout(blockTimer);tagTimer=blockTimer=0;tagPending=blockPending=null;aimPoint=null;}
  function intend(point,aim){
    aimPoint=point;
    const tagKey=aim.raw+'|'+aim.id;
    if(aim.raw===pointedTag&&aim.id===hover){clearTimeout(tagTimer);tagTimer=0;tagPending=null;}
    else if(tagKey!==tagPending){
      clearTimeout(tagTimer);tagPending=tagKey;
      tagTimer=setTimeout(()=>{tagTimer=0;tagPending=null;if(aimPoint&&active&&!flight)applyTag(aimAt(aimPoint));},aim.raw||aim.id?DWELL_TAG:GRACE);
    }
    if(aim.block===pointedBlock){clearTimeout(blockTimer);blockTimer=0;blockPending=null;}
    else if(aim.block!==blockPending){
      clearTimeout(blockTimer);blockPending=aim.block;
      blockTimer=setTimeout(()=>{blockTimer=0;blockPending=null;if(aimPoint&&active&&!flight)pointBlock(aimAt(aimPoint).block);},aim.block?DWELL_BLOCK:GRACE);
    }
  }
  // A press acts on what is under it at once: hold-to-drag in tag-atlas.js (its own pointerdown, registered earlier)
  // reads the pavilion reported by onPoint, so the capture phase settles the pending hover before it runs.
  canvas.addEventListener('pointerdown',e=>{
    if(!active||e.button!==0||e.pointerType==='touch'||flight)return;
    const point=fromEvent(e);applyTag(aimAt(point));settleHover();
  },{capture:true});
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
      const aim=aimAt(point);canvas.style.cursor=aim.cursor;
      if(routeHover!==aim.route){routeHover=aim.route;request();}
      if(aim.hint!==lastHint){lastHint=aim.hint;callbacks.onHover(tagById.get(aim.raw),lastHint);}
      intend(point,aim);return;
    }
    contacts.set(e.pointerId,point);
    if(pinch && contacts.size===2){
      const [a,b]=contacts.values(),dist=Math.hypot(a[0]-b[0],a[1]-b[1]),mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
      if(dist>2&&pinch.dist>2)magnify(dist/pinch.dist,pinch.mid);
      focus=[focus[0]-(mid[0]-pinch.mid[0])/(fit*zoom),focus[1]-(mid[1]-pinch.mid[1])/(fit*zoom)];pinch={dist,mid};constrain();request();return;
    }
    if(!start)return;
    const dx=point[0]-start.point[0],dy=point[1]-start.point[1];if(Math.hypot(dx,dy)>4)moved=true;
    if(moved){framing=null;focus=[start.focus[0]-dx/(fit*zoom),start.focus[1]-dy/(fit*zoom)];hover=null;canvas.style.cursor='grabbing';constrain();request();}
  });
  const release=e=>{
    if(!contacts.has(e.pointerId))return;
    const point=fromEvent(e);
    if(!moved && contacts.size===1 && e.type==='pointerup'){
      const touch=e.pointerType==='touch',id=hit(point);
      const connections=roads.linkHits(point,touch),lanes=roads.walkHits(point,touch);
      callbacks.onChoices([]);
      if(topLabel(point)?.relation)callbacks.onLink(id);
      else if(id&&!selected&&zoom<1.92&&leaders.has(id))callbacks.onCluster(leaders.get(id).map(b=>b.id));
      else if(id&&id===selected)callbacks.onDeselect();   // the open pavilion again: let go of it, the camera stays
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
  canvas.addEventListener('pointerleave',()=>{lastHint=routeHover=null;callbacks.onHover(null);settleHover();hoveredSign=null;pointBlock(null,true);hover=null;if(pointedTag){pointedTag=null;callbacks.onPoint?.(null);}request();});
  canvas.addEventListener('keydown',e=>{
    const pan={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(pan){e.preventDefault();interruptCamera();framing=null;focus=focus.map((v,i)=>v+pan[i]*100/(fit*zoom));constrain();request();}
    if(['+','=','-','Home'].includes(e.key)){e.preventDefault();if(e.key==='Home')reset();else magnify(e.key==='-' ? .75 : 1.35);}
  });
  return {start(){active=true;painted=false;nextGround=0;size();life.start();request();},stop(){active=false;settleHover();cancelFlight();painted=false;life.stop();pointBlock(null);contacts.clear();pinch=null;start=null;hover=null;},request,reset,opening,locate,magnify,
    camera:()=>({focus:[...focus],zoom,framing}),
    restoreCamera(pose){
      interruptCamera();size();focus=pose.focus;zoom=pose.zoom;framing=pose.framing;request();
    },
    setYear,setRankMode,travelling:()=>Boolean(flight),
    loading:()=>pendingBase.size>0,
    select(id){
      interruptCamera();framing=null;hoveredSign=null;pointBlock(null);selected=tagById.has(id)?id:null;highlightedBlock=null;hover=null;traceTarget=null;showRouteNames=false;
      // An open pavilion keeps itself and the tags it shares games with; everything else goes under the veil.
      setFocus(selected&&[selected,...tagById.get(selected).links.map(l=>l[0])]);
      roads.select(tagById.get(selected));request();
    },
    // Fly to the open pavilion together with its related pavilions and the street routes between them.
    frameSelection(){
      if(!selected)return;
      frameGroup({ids:[selected,...tagById.get(selected).links.map(l=>l[0])],routes:true});
    },
    toggleMotion(){life.setMotion(!life.enabled());return life.enabled();},motionEnabled:life.enabled,
    setTrace(id){traceTarget=id;request();},
    fitRoutes(){
      if(!selected)return;
      showRouteNames=true;
      frameGroup({ids:[selected,...tagById.get(selected).links.map(l=>l[0])],routes:true});
    },
    setBlock(id){highlightedBlock=id;if(id)setFocus(streetMembers.get(id)?.map(o=>o.id));request();},
    fitBlock(id){
      const ring=blockById.get(id)?.ring;if(!ring)return;
      size();
      const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]);
      const left=Math.min(...xs)-100,right=Math.max(...xs)+100,top=Math.min(...ys)-170,bottom=Math.max(...ys)+65;
      for(const o of streetMembers.get(id))load('sprites/'+o.id+'.webp');
      moveCamera([(left+right)/2,(top+bottom)/2],clamp(Math.min((width-58)/(right-left),(height-60)/(bottom-top))/fit,.85,16));
    },
    // a building lifted off the map (tag-atlas.js): this press no longer pans, and its release selects nothing
    dropGesture(pointerId){contacts.delete(pointerId);pinch=null;moved=true;start=contacts.size?{point:[...contacts.values()][0],focus:[...focus]}:null;},
    hover(id){hoveredSign=null;hover=feature.has(id)&&(!focusIds||focusIds.has(id))?id:null;request();},
    district(ids,minZoom=2.2){
      setFocus(ids);size();
      const points=ids.map(i=>feature.get(i).pos),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
      const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys);
      moveCamera([(l+r)/2,(t+b)/2-70],clamp(Math.min((width-100)/(r-l+560),(height-100)/(b-t+600))/fit,minZoom,7));
    }};
}

