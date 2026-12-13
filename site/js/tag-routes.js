// The painted door paths and the street graph meet at the same curb cells.
import {mapGround} from './tag-projection.js';
export {mapGround};
const directions=[[1,0],[0,1],[-1,0],[0,-1]];
const cellKey=(u,v)=>u+','+v;
const heading=(p,q)=>directions.findIndex(([u,v])=>u===Math.sign(q[0]-p[0])&&v===Math.sign(q[1]-p[1]));
const bends=(a,b)=>Math.min((a-b+4)%4,(b-a+4)%4);

export function streetNetwork(nav){
  const index=new Map(nav.roads.map(([u,v],i)=>[cellKey(u,v),i]));
  const neighbours=nav.roads.map(([u,v])=>directions.map(([a,b])=>index.get(cellKey(u+a,v+b))??-1));
  const roadPoints=nav.roads.map(mapGround);
  for(const [index,du,dv] of nav.curveGuides||[]){
    const [u,v,h]=nav.roads[index];
    roadPoints[index]=mapGround([u+du,v+dv,h]);
  }
  const walks=new Map(Object.entries(nav.entrances).map(([id,e])=>{
    const points=e.walk.map(mapGround);
    points[points.length-1]=roadPoints[e.gate];
    return [id,points];
  }));
  let cachedGate=-1,cachedHeading=-1,parents,cost;

  function buildTree(gate,entry){
    if(gate===cachedGate&&entry===cachedHeading)return;
    cachedGate=gate;cachedHeading=entry;
    const size=neighbours.length,depth=new Int32Array(size).fill(-1),queue=new Int32Array(size);
    parents=new Int32Array(size*4).fill(-1);
    cost=new Int32Array(size*4).fill(0x3fffffff);
    queue[0]=gate;depth[gate]=0;cost[4*gate+entry]=0;
    let tail=1;
    // Visit each distance layer before the next. At the same length, keep the
    // arrival heading that makes the fewest turns, including the curb approach.
    for(let i=0;i<tail;i++){
      const p=queue[i];
      for(let dir=0;dir<4;dir++){
        const q=neighbours[p][dir];if(q<0)continue;
        if(depth[q]<0){depth[q]=depth[p]+1;queue[tail++]=q;}
        if(depth[q]!==depth[p]+1)continue;
        const target=q*4+dir;
        for(let h=0;h<4;h++){
          const state=p*4+h,candidate=cost[state]+bends(h,dir);
          if(candidate<cost[target]){cost[target]=candidate;parents[target]=state;}
        }
      }
    }
  }
  function routes(tag){
    const from=nav.entrances[tag.id],start=walks.get(tag.id);
    const entry=heading(from.walk.at(-2),from.walk.at(-1));
    buildTree(from.gate,entry);
    const onApproach=new Map(from.walk.slice(1).map(([u,v],i)=>[cellKey(u,v),i+1]));
    return tag.links.map(([id,count])=>{
      const to=nav.entrances[id],end=walks.get(id);
      // Neighbours sharing a courtyard need only walk as far as the junction.
      let best=Infinity,joinStart,joinEnd;
      for(let j=1;j<to.walk.length;j++){
        const i=onApproach.get(cellKey(...to.walk[j]));
        if(i!==undefined&&i+j<best){best=i+j;joinStart=i;joinEnd=j;}
      }
      if(Number.isFinite(best)){
        return {id,count,points:[...start.slice(0,joinStart+1),...end.slice(0,joinEnd).reverse()],streetStart:Infinity,streetEnd:-1};
      }
      const exit=heading(to.walk.at(-1),to.walk.at(-2));
      let state=-1,score=Infinity;
      for(let h=0;h<4;h++){
        const k=to.gate*4+h,total=cost[k]+bends(h,exit);
        if(cost[k]<0x3fffffff&&total<score){score=total;state=k;}
      }
      if(state<0)throw Error('Unreachable road entrance '+id);
      const street=[];
      for(let k=state; k!==-1; k=parents[k])street.push(roadPoints[Math.floor(k/4)]);
      street.reverse();
      const streetStart=start.length-1,streetEnd=streetStart+street.length-1;
      return {id,count,streetStart,streetEnd,points:[...start.slice(0,-1),...street,...end.slice(0,-1).reverse()]};
    });
  }
  // Use the fixed pavilion entrances as a measure of street activity.
  // Nearby entrances count more. Keep posts in the same places every year.
  const doors=Object.entries(nav.entrances).map(([id,e])=>({id,x:e.walk[0][0],y:e.walk[0][1]}));
  const lamps=[];
  nav.roads.forEach(([u,v,z],i)=>{
    const edge=neighbours[i].indexOf(-1);
    if(edge<0||neighbours[i][(edge+1)%4]<0||neighbours[i][(edge+3)%4]<0)return;
    let activity=0,nearest=18**2,door;
    for(const entry of doors){
      const distance2=(entry.x-u)**2+(entry.y-v)**2;
      if(distance2>=18**2)continue;
      activity+=1-distance2/18**2;
      if(distance2<nearest){nearest=distance2;door=entry.id;}
    }
    if(activity<.9)return;
    const spacing=activity>=7?4:activity>=3?6:11;
    if((u+v)%spacing!==0)return;
    // Follow the painted bends and the deck elevation on bridges.
    const [du,dv]=directions[edge],centre=mapGround([u,v,z]),curb=mapGround([u+.37*du,v+.37*dv,z]);
    const [x,y]=roadPoints[i],px=x+curb[0]-centre[0],py=y+curb[1]-centre[1];
    if(lamps.some(({pos})=>(px-pos[0])**2+4*(py-pos[1])**2<260**2))return;
    lamps.push({pos:[px,py],depth:py+z,door,spacing});
  });
  return {walks,routes,lamps};
}

const mix=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
function rounded(points,streetStart=Infinity,streetEnd=-1){
  const onStreet=i=>i>=streetStart&&i<=streetEnd;
  const shape=[[...points[0],onStreet(0)]];
  for(let i=1;i<points.length;i++){
    const p=points[i-1],c=points[i],next=points[i+1],road=onStreet(i);
    if(road!==onStreet(i-1)){
      const doorOnCurb=(road&&i===1)||(!road&&i===points.length-1);
      const curb=doorOnCurb?(road?p:c):mix(p,c,.5);
      shape.push([...curb,onStreet(i-1)]);
    }
    if(!next){shape.push([...c,road]);break;}
    const ax=c[0]-p[0],ay=c[1]-p[1],bx=next[0]-c[0],by=next[1]-c[1];
    if(Math.abs(ax*by-ay*bx)<.08*Math.hypot(ax,ay)*Math.hypot(bx,by)){
      shape.push([...c,road]);continue;
    }
    const a=mix(c,p,.32),b=mix(c,next,.32);
    shape.push([...a,road]);
    for(const t of [.25,.5,.75,1])shape.push([...mix(mix(a,c,t),mix(c,b,t),t),road]);
  }
  return shape;
}
function screenLine(shape,screen,w,h,paint=false){
  const segments=[],street=paint?new Path2D():null,approach=paint?new Path2D():null;
  let prev=screen(shape[0]),last=null;
  for(let i=1;i<shape.length;i++){
    const [x,y]=prev,[a,b]=screen(shape[i]);prev=[a,b];
    if(Math.max(x,a)<-16||Math.min(x,a)>w+16||Math.max(y,b)<-16||Math.min(y,b)>h+16){last=null;continue;}
    if(paint){
      const path=shape[i][2]?street:approach;
      if(last!==path)path.moveTo(x,y);
      path.lineTo(a,b);last=path;
    }
    segments.push([x,y,a,b]);
  }
  return {street,approach,segments};
}
export function routePainter(nav,tags){
  const net=streetNetwork(nav),blocks=new Map(tags.map(t=>[t.id,t.block]));
  const laneShapes=new Map([...net.walks].map(([id,points])=>[id,rounded(points)]));
  let walks=[],links=[],active=[],source=null;
  function select(tag){
    if(source===tag?.id)return;
    source=tag?.id;links=[];
    active=tag?net.routes(tag).map(r=>({...r,shape:rounded(r.points,r.streetStart,r.streetEnd)})):[];
  }
  function draw(g,screen,w,h,scale,block,chosen,picked){
    walks=[];links=[];g.save();g.lineCap='round';g.lineJoin='round';
    const stroke=(path,colour,width)=>{g.strokeStyle=colour;g.lineWidth=width;g.stroke(path);};
    if(scale>.105||block){
      for(const [id,points] of net.walks){
        const inBlock=blocks.get(id)===block;
        if(scale<.14&&!inBlock&&id!==chosen)continue;
        const a=screen(points[0]),b=screen(points.at(-1)),margin=scale*1200;
        if(Math.min(a[0],b[0])>w+margin||Math.max(a[0],b[0])< -margin||Math.min(a[1],b[1])>h+margin||Math.max(a[1],b[1])< -margin)continue;
        if(block&&!inBlock)continue;
        // Paving is already part of the terrain. Keep a hit area over it even
        // when no category is selected, without drawing navigation graphics.
        const {segments}=screenLine(laneShapes.get(id),screen,w,h);
        if(segments.length)walks.push({id,segments,width:Math.min(12,Math.max(3,scale*18))});
      }
    }
    const visible=active.map(route=>({...route,...screenLine(route.shape,screen,w,h,true)})).filter(r=>r.segments.length);
    for(const r of visible){
      if(r.id===picked||!Number.isFinite(r.streetStart))stroke(r.approach,'rgba(174,127,65,.72)',2.4);
      stroke(r.street,'rgba(58,65,61,.66)',picked&&r.id!==picked?2.5:4);
    }
    // Draw all street casings before their white centres so shared segments join cleanly.
    for(const r of visible){
      stroke(r.street,picked&&r.id!==picked?'#c6cfc6':'#fffdf4',picked&&r.id!==picked?1.15:2.3);
      links.push({id:r.id,segments:r.segments,width:4.6});
    }
    const traced=picked&&visible.find(r=>r.id===picked);
    if(traced)stroke(traced.street,'#ffffff',3);
    g.restore();
  }
  function hit(list,p,touch){
    const found=[];
    for(const item of list){
      let distance=Infinity;
      for(const [x,y,a,b] of item.segments){
        const dx=a-x,dy=b-y,t=Math.min(1,Math.max(0,((p[0]-x)*dx+(p[1]-y)*dy)/(dx*dx+dy*dy||1)));
        distance=Math.min(distance,Math.hypot(p[0]-x-t*dx,p[1]-y-t*dy));
      }
      if(distance<=Math.max(touch?8:4,item.width*.5+2))found.push([distance,item.id]);
    }
    found.sort((a,b)=>a[0]-b[0]);return found.filter(v=>v[0]<=found[0][0]+1.7).map(v=>v[1]);
  }
  return {draw,select,lamps:net.lamps,active:()=>active,linkHits:(p,t)=>hit(links,p,t),walkHits:(p,t)=>hit(walks,p,t)};
}

