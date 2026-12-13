// Life on the open sea and in the air around the island: sailing boats and a steamer, a dolphin pod, a whale,
// a few slow swells, and the seabirds of the outer islets (tag-birds.js). All of it is painted on the air canvas
// above the map, so it moves at the air layer's frame rate at every zoom. Vessels and animals keep to deep water,
// which the regional plate paints in a bluer tone than shoals and land, and stay clear of the outlying landforms,
// the island's shore and its labels.
import {createBirds} from './tag-birds.js?v=lantern-40';
const tau=2*Math.PI;
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
function random(seed){
  let a=seed>>>0;
  return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};
}
// World offsets on the ground plane: the projection halves depth, so a ground step (x, y) moves (x, y/2) on the map.
const WIND=-.42;   // swells roll and smoke drifts towards the lower right of the map

// city: the map's buildings and props, each with a world position (pos); birds in flight keep away from them.
export function createSea(landscape,cityBounds,repaint,city=[]){
  const [rx,ry,rw,rh]=landscape.bounds;
  let cols=0,rows=0,cellW=1,cellH=1,depthMap=null,wetMap=null,shoreMap=null,open=[],agents=[],birds=null,last=null,ready=false;
  const plate=new Image(),sheet=new Image();let waiting=2;
  const loaded=()=>{
    if(--waiting)return;
    if(!plate.naturalWidth)return;
    survey();
    if(sheet.naturalWidth)birds=createBirds({landscape,sheet,wet:(x,y)=>cell(wetMap,x,y,0)===1,reach:(x,y)=>cell(shoreMap,x,y,255)});
    ready=true;repaint();
  };
  plate.onload=plate.onerror=sheet.onload=sheet.onerror=loaded;
  plate.src='data/tag-atlas/'+landscape.plate;sheet.src='data/tag-atlas/'+landscape.sheet;

  // Depth, in plate cells, from the nearest shoal, land or outlying landform. Only the area the camera can reach counts.
  function survey(){
    const step=8;cols=Math.ceil(plate.naturalWidth/step);rows=Math.ceil(plate.naturalHeight/step);
    cellW=rw/cols;cellH=rh/rows;
    const c=document.createElement('canvas');c.width=cols;c.height=rows;
    const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(plate,0,0,cols,rows);
    const px=x.getImageData(0,0,cols,rows).data,water=new Uint8Array(cols*rows);wetMap=new Uint8Array(cols*rows);
    // Roughly the whole-city view plus a margin, so most of the fleet is in sight before anyone zooms.
    const [bx,by,bw,bh]=cityBounds,left=bx-.12*bw,right=bx+1.12*bw,top=by-.34*bh,bottom=by+1.34*bh;
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const k=4*(j*cols+i),wx=rx+(i+.5)*cellW,wy=ry+(j+.5)*cellH;
      wetMap[j*cols+i]=px[k+3]>200&&px[k+2]-px[k]>8?1:0;
      water[j*cols+i]=wetMap[j*cols+i]&&wx>left&&wx<right&&wy>top&&wy<bottom?1:0;
    }
    for(const [key,cx,cy,span] of landscape.outskirts){
      const r=landscape.rects[key],h=span*r[3]/r[2],pad=320;
      const i0=Math.floor((cx-span/2-pad-rx)/cellW),i1=Math.ceil((cx+span/2+pad-rx)/cellW);
      const j0=Math.floor((cy-h*.53-pad-ry)/cellH),j1=Math.ceil((cy+h*.47+pad-ry)/cellH);
      for(let j=Math.max(0,j0);j<Math.min(rows,j1);j++)for(let i=Math.max(0,i0);i<Math.min(cols,i1);i++)water[j*cols+i]=0;
    }
    depthMap=distance(n=>!water[n]);
    // Cells from the nearest building or prop: the city proper, as opposed to the outer sea and its islets.
    const inner=new Uint8Array(cols*rows);
    const mark=(wx,wy)=>{
      const i=Math.floor((wx-rx)/cellW),j=Math.floor((wy-ry)/cellH);
      for(let b=-2;b<=2;b++)for(let a=-2;a<=2;a++){const u=i+a,v=j+b;if(u>=0&&v>=0&&u<cols&&v<rows)inner[v*cols+u]=1;}
    };
    if(city.length)for(const o of city)mark(o.pos[0],o.pos[1]);
    else for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const wx=rx+(i+.5)*cellW,wy=ry+(j+.5)*cellH;
      if(!wetMap[j*cols+i]&&wx>bx&&wx<bx+bw&&wy>by&&wy<by+bh)inner[j*cols+i]=1;
    }
    shoreMap=distance(n=>inner[n]);
    open=[];for(let n=0;n<depthMap.length;n++)if(depthMap[n]>=2)open.push(n);
    launch();
  }
  // Chessboard distance, in cells, from every cell to the nearest seed cell.
  function distance(seed){
    const map=new Uint8Array(cols*rows).fill(255),queue=[];
    for(let n=0;n<map.length;n++)if(seed(n)){map[n]=0;queue.push(n);}
    for(let q=0;q<queue.length;q++){
      const n=queue[q],i=n%cols,j=(n-i)/cols,d=map[n]+1;
      for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
        const u=i+a,v=j+b;if(u<0||v<0||u>=cols||v>=rows)continue;
        const m=v*cols+u;if(map[m]>d){map[m]=d;queue.push(m);}
      }
    }
    return map;
  }
  function cell(map,x,y,outside){
    const i=Math.floor((x-rx)/cellW),j=Math.floor((y-ry)/cellH);
    return i<0||j<0||i>=cols||j>=rows?outside:map[j*cols+i];
  }
  const depth=(x,y)=>cell(depthMap,x,y,0);
  const centre=n=>{const i=n%cols;return [rx+(i+.5)*cellW,ry+((n-i)/cols+.5)*cellH];};

  function launch(){
    const pick=random(5309),fleet=[['sail',1],['sail',.86],['sail',1.12],['steam',1],['sail',.94],['steam',.9],['pod',1],['whale',1],['pod',1]];
    const spots=[];
    for(const [kind,size] of fleet){
      const need=kind==='whale'?6:4;
      for(let attempt=0;attempt<400;attempt++){
        const [x,y]=centre(open[Math.floor(pick()*open.length)]);
        if(depth(x,y)<need||spots.some(p=>Math.hypot(p[0]-x,p[1]-y)<4200))continue;
        spots.push([x,y]);
        agents.push({kind,size,x,y,heading:pick()*tau,turn:0,phase:pick()*60,rand:random(Math.floor(pick()*1e9)),trail:[],
          speed:{sail:62,steam:84,pod:135,whale:26}[kind]*(.85+.3*pick()),safe:kind==='whale'?5:3,look:kind==='pod'?1300:1600,
          sail:['#f6efdc','#f3e6c4','#e8b46e'][Math.floor(pick()*3)]});
        break;
      }
    }
  }
  // Wander, and turn away from shoals sensed ahead. A stuck vessel turns on the spot.
  function steer(a,dt){
    const probe=t=>depth(a.x+Math.cos(t)*a.look,a.y+.5*Math.sin(t)*a.look);
    a.turn=clamp(a.turn*(1-.2*dt)+(a.rand()-.5)*dt*1.1,-.22,.22);
    let rate=a.turn;
    if(probe(a.heading)<a.safe+1)rate+=(probe(a.heading+.75)>=probe(a.heading-.75)?1:-1)*.85;
    a.heading+=rate*dt;
    const x=a.x+Math.cos(a.heading)*a.speed*dt,y=a.y+.5*Math.sin(a.heading)*a.speed*dt;
    if(depth(x,y)>=a.safe-1){a.x=x;a.y=y;}else a.heading+=(rate>=0?1:-1)*1.6*dt;
  }
  function advance(time){
    if(last===null||time<last){last=time;return;}
    let dt=Math.min(3,time-last);last=time;
    birds?.advance(dt);
    while(dt>1e-4){const h=Math.min(.1,dt);for(const a of agents)steer(a,h);dt-=h;}
    for(const a of agents){
      if(!a.trail.length||time-a.trail.at(-1)[2]>=.3)a.trail.push([a.x,a.y,time]);
      while(a.trail.length&&time-a.trail[0][2]>4.2)a.trail.shift();
    }
  }

  // ----- painting -----
  function paint(g,view,time){
    if(!ready)return;
    advance(time);
    // Vessels and animals keep a legible minimum size on the whole-city view; their positions stay true to scale.
    const {w,h,focus,s}=view,k=Math.max(s,.055);
    const map=(x,y)=>[(x-focus[0])*s+w/2,(y-focus[1])*s+h/2];
    g.save();g.lineCap='round';g.lineJoin='round';
    swells(g,view,map,w,h,k,time);
    glints(g,view,w,h,time);
    birds?.ground(g,view,map,time);
    for(const a of [...agents].sort((p,q)=>p.y-q.y)){
      const [sx,sy]=map(a.x,a.y),reach=1500*k*a.size;
      if(sx<-reach||sx>w+reach||sy<-reach||sy>h+reach)continue;
      // Ground coordinates along the heading (forward, starboard, height), relative to the agent.
      // Vessels are drawn a little larger than life so they hold their own beside the pavilions.
      const c=Math.cos(a.heading),n=Math.sin(a.heading),K=k*a.size*(a.kind==='sail'||a.kind==='steam'?1.35:1);
      const at=(f,r,z=0)=>[sx+K*(f*c-r*n),sy+K*.5*(f*n+r*c)-K*z];
      if(a.kind==='sail'||a.kind==='steam')boat(g,a,at,map,K,time);
      else if(a.kind==='pod')dolphins(g,a,at,K,time);
      else whale(g,a,at,K,time);
    }
    g.restore();
  }
  function shape(g,points){g.beginPath();points.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.closePath();}

  // A few slow swell trains: a bright crest over a soft trough, born and fading on open water. Each world tile owns
  // one swell; a tile takes part when its fixed draw falls under a density that rises with zoom, so the whole-city
  // view keeps a handful while a close view of the sea still has several. Tiles near the threshold fade, never pop.
  function swells(g,view,map,w,h,k,time){
    const wx=Math.cos(WIND),wy=Math.sin(WIND),tile=1600,{focus,s}=view;
    const density=clamp(.16+(s-.03)*3,.16,.6),z=Math.max(s,.075);
    const i0=Math.floor((focus[0]-w/2/s-1200)/tile),i1=Math.floor((focus[0]+w/2/s+1200)/tile);
    const j0=Math.floor((focus[1]-h/2/s-800)/tile),j1=Math.floor((focus[1]+h/2/s+800)/tile);
    for(let ti=i0;ti<=i1;ti++)for(let tj=j0;tj<=j1;tj++){
      const draw=random(ti*73856093^tj*19349663)(),share=clamp((density-draw)/.04,0,1);
      if(!share)continue;
      const seed=(ti*92821+tj*68917)>>>0,period=10+(seed%500)/100,clock=(time+(seed%997)/31)/period,f=clock%1;
      const pick=random(seed+Math.floor(clock)*104729);
      const x0=(ti+pick())*tile,y0=(tj+pick())*tile;
      if(depth(x0,y0)<1)continue;
      const length=650+pick()*650,fade=share*Math.sin(Math.PI*f)**1.4,drift=150*f;
      // The swell sits at its true place; its crest, like the vessels, keeps a legible size on the whole-city view.
      const [cx,cy]=map(x0,y0);
      for(let train=0;train<3;train++){
        const back=train*175,alpha=fade*(1-train*.3);
        const pts=[];
        for(let j=0;j<=10;j++){
          const t=j/5-1,along=-wy*t*length/2,across=wx*t*length/2,lag=(t*t)*length*.07+back-drift;
          const gx=along-wx*lag,gy=across-wy*lag;
          pts.push([cx+gx*z,cy+gy/2*z]);
        }
        const [mx,my]=pts[5];if(mx<-200||mx>w+200||my<-120||my>h+120)break;
        // A crest swells from nothing at its ends to full strength in the middle, with a little irregularity.
        const line=(dy,rgb,strength,width)=>{
          g.lineWidth=width;
          for(let j=0;j<10;j++){
            const taper=Math.sin(Math.PI*(j+.5)/10)**1.3*(.8+.2*Math.sin(j*2.3+seed));
            g.strokeStyle='rgba('+rgb+','+(strength*alpha*taper)+')';
            g.beginPath();g.moveTo(pts[j][0],pts[j][1]+dy);g.lineTo(pts[j+1][0],pts[j+1][1]+dy);g.stroke();
          }
        };
        // The shadowed face below each crest carries the swell on the pale far sea; the crest catches the light.
        line(Math.max(1.8,9*k),'40,82,86',.3,Math.max(3,13*k));
        line(0,'252,254,250',.85,Math.max(1.8,5*k));
        if(!train&&f>.3&&f<.75){
          const foam=Math.sin(Math.PI*(f-.3)/.45);
          for(let j=3;j<=7;j++){
            const [x,y]=pts[j];g.fillStyle='rgba(255,255,252,'+(.55*foam*fade)+')';
            g.beginPath();g.ellipse(x+(j%2?2:-1)*k*20,y-k*3,Math.max(.8,(10+(j*13)%9)*k),Math.max(.5,4*k),0,0,tau);g.fill();
          }
        }
      }
    }
  }

  // Sun glints: now and then a point of open water flashes, a short cross of light that swells and is gone. One candidate
  // per screen-sized cell (the cell doubles or halves with the zoom, so glints stay as dense at every scale) on deep water.
  function glints(g,{focus,s},w,h,time){
    const tile=2**Math.round(Math.log2(64/s)),px=tile*s;
    const i0=Math.floor((focus[0]-w/2/s)/tile),i1=Math.floor((focus[0]+w/2/s)/tile),j0=Math.floor((focus[1]-h/2/s)/tile),j1=Math.floor((focus[1]+h/2/s)/tile);
    for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
      const pick=random((i*48271)^(j*69621)^tile),u=pick(),v=pick(),rate=.35+pick()*.5,off=pick()*40;if(pick()>.55)continue;
      const flash=Math.max(0,Math.sin(time*rate+off))**24;if(flash<.04)continue;
      const x=(i+u)*tile,y=(j+v)*tile;if(depth(x,y)<2)continue;
      const sx=(x-focus[0])*s+w/2,sy=(y-focus[1])*s+h/2,L=Math.min(px*.12,6.5)*(.5+flash*.6);
      g.strokeStyle='rgba(255,253,240,'+(.9*flash).toFixed(3)+')';g.lineWidth=1.1;
      g.beginPath();g.moveTo(sx-L,sy);g.lineTo(sx+L,sy);g.moveTo(sx,sy-L*.45);g.lineTo(sx,sy+L*.45);g.stroke();
      g.fillStyle='rgba(255,250,228,'+(.35*flash).toFixed(3)+')';g.beginPath();g.arc(sx,sy,L*.35,0,tau);g.fill();
    }
  }
  function wake(g,a,at,map,K,length,beam){
    // Foam along the recent track, then the diverging arms of the stern wave.
    let prev=at(-length/2,0);
    for(let i=a.trail.length-1;i>=0;i--){
      const [x,y,t]=a.trail[i],age=(last-t)/4.2,p=map(x,y);
      g.beginPath();g.moveTo(...prev);g.lineTo(...p);
      g.strokeStyle='rgba(250,253,248,'+(.42*(1-age))+')';g.lineWidth=Math.max(.8,beam*.55*K*(1-age*.6));g.stroke();prev=p;
    }
    // Kelvin arms: a soft band under a thin bright line, both gone within two hull lengths.
    for(const side of [-1,1]){
      const a0=at(-length*.42,side*beam*.42),a1=at(-length*2.1,side*(beam*.42+length*.62));
      const bend=at(-length*1.1,side*(beam*.55+length*.24));
      for(const [width,strength] of [[Math.max(1.4,16*K),.13],[Math.max(.6,3.5*K),.42]]){
        const fade=g.createLinearGradient(...a0,...a1);
        fade.addColorStop(0,'rgba(250,253,248,'+strength+')');fade.addColorStop(.55,'rgba(250,253,248,'+strength*.35+')');fade.addColorStop(1,'rgba(250,253,248,0)');
        g.beginPath();g.moveTo(...a0);g.quadraticCurveTo(...bend,...a1);g.strokeStyle=fade;g.lineWidth=width;g.stroke();
      }
    }
    g.fillStyle='rgba(28,66,68,.2)';shape(g,[at(length*.56,0),at(0,beam*.62),at(-length*.56,beam*.4),at(-length*.56,-beam*.4),at(0,-beam*.62)]);g.fill();
    g.strokeStyle='rgba(255,255,250,.7)';g.lineWidth=Math.max(.7,4*K);
    for(const side of [-1,1]){g.beginPath();g.moveTo(...at(length*.5,0));g.quadraticCurveTo(...at(length*.42,side*beam*.62),...at(length*.18,side*beam*.66));g.stroke();}
  }
  // The hull is stacked from its outline at the waterline, mid-side and deck; the lower layer shows as a band.
  function hull(g,at,length,beam,height,bob,[waterline,side],deck,rim,width){
    const outline=[[.5,0],[.3,.5],[-.38,.47],[-.5,.3],[-.5,-.3],[-.38,-.47],[.3,-.5]];
    const level=z=>outline.map(([f,r])=>at(f*length,r*beam,z+bob));
    shape(g,level(0));g.fillStyle=waterline;g.fill();
    shape(g,level(height*.45));g.fillStyle=side;g.fill();
    shape(g,level(height));g.fillStyle=deck;g.fill();g.strokeStyle=rim;g.lineWidth=width;g.stroke();
  }
  function boat(g,a,at,map,K,time){
    const steam=a.kind==='steam',length=steam?330:260,beam=steam?98:74,deckZ=steam?26:20;
    const bob=2.6*Math.sin(time*1.7+a.phase),thin=Math.max(.6,2.2*K);
    wake(g,a,at,map,K,length,beam);
    if(!steam){
      hull(g,at,length,beam,deckZ,bob,['#5a3b29','#6e4832'],'#c99f6e','#57392a',thin*.7);
      // Billow to leeward of the wind.
      const lee=Math.sin(a.heading-WIND)>=0?-1:1,mast=length*.06,top=deckZ+bob+235,sway=4*Math.sin(time*1.3+a.phase);
      const T=at(mast+sway,0,top),F=at(mast,0,deckZ+bob+16),B=at(-length*.38,0,deckZ+bob+24);
      const belly=(p,q,depth)=>{const m=at(0,0),o=at(0,lee*depth);return [(p[0]+q[0])/2+o[0]-m[0],(p[1]+q[1])/2+o[1]-m[1]];};
      g.beginPath();g.moveTo(...T);g.quadraticCurveTo(...belly(T,B,46),...B);g.quadraticCurveTo(...belly(F,B,22),...F);g.closePath();
      g.fillStyle=a.sail;g.fill();g.strokeStyle='rgba(120,104,80,.7)';g.lineWidth=thin*.6;g.stroke();
      g.beginPath();g.moveTo(...at(mast,0,deckZ+bob));g.lineTo(...T);g.strokeStyle='#4b3427';g.lineWidth=thin;g.stroke();
      const J=at(mast+sway*.8,0,top-48),bow=at(length*.47,0,deckZ+bob+8),foot=at(mast+length*.04,0,deckZ+bob+14);
      g.beginPath();g.moveTo(...J);g.quadraticCurveTo(...belly(J,bow,30),...bow);g.lineTo(...foot);g.closePath();
      g.fillStyle='#ece3cd';g.fill();g.strokeStyle='rgba(120,104,80,.6)';g.lineWidth=thin*.5;g.stroke();
      const flap=Math.sin(time*6+a.phase)*3;
      g.beginPath();g.moveTo(...T);g.lineTo(T[0]-14*K*Math.cos(WIND),T[1]-4*K+flap*K);g.lineTo(T[0],T[1]+7*K);g.closePath();g.fillStyle='#b4533c';g.fill();
      return;
    }
    hull(g,at,length,beam,deckZ,bob,['#9e3d2c','#3b3433'],'#a8835c','#2e2827',thin*.7);
    // Cabin: four walls by depth, then the roof.
    const box=[[-.32,-.27],[.1,-.27],[.1,.27],[-.32,.27]].map(([f,r])=>[f*length,r*beam]),z0=deckZ+bob,z1=z0+46;
    const walls=box.map((p,i)=>[p,box[(i+1)%4]]).map(([p,q])=>({p,q,y:(at(...p,z0)[1]+at(...q,z0)[1])/2})).sort((u,v)=>u.y-v.y);
    for(const {p,q} of walls){
      shape(g,[at(...p,z0),at(...q,z0),at(...q,z1),at(...p,z1)]);g.fillStyle='#eadfc4';g.fill();
      g.strokeStyle='rgba(90,70,55,.55)';g.lineWidth=thin*.5;g.stroke();
      const m=[(p[0]+q[0])/2,(p[1]+q[1])/2];g.fillStyle='#5c4a3e';
      g.beginPath();g.arc(...at(m[0],m[1],z0+26),Math.max(.6,5*K),0,tau);g.fill();
    }
    shape(g,box.map(p=>at(...p,z1)));g.fillStyle='#7a4f3c';g.fill();
    const base=at(-length*.08,0,z1),top=at(-length*.08,0,z1+74),r=Math.max(1,15*K);
    g.fillStyle='#b8432e';g.fillRect(base[0]-r,top[1],2*r,base[1]-top[1]);
    g.fillStyle='#2a2424';g.fillRect(base[0]-r,top[1],2*r,Math.max(1,14*K));
    g.beginPath();g.ellipse(top[0],top[1],r,r*.45,0,0,tau);g.fill();
    // Smoke leaves the funnel, falls behind the moving steamer and drifts downwind.
    for(let i=0;i<9;i++){
      const age=(time*.45+i/9)%1,back=-age*190,wind=age*230,lift=age*170;
      const [x,y]=at(-length*.08+back,0,z1+80+lift);
      const px=x+Math.cos(WIND)*wind*K,py=y+.5*Math.sin(WIND)*wind*K,r=Math.max(1.2,(11+age*38)*K);
      const puff=g.createRadialGradient(px,py,0,px,py,r),a=.34*(1-age)**1.4;
      puff.addColorStop(0,'rgba(238,236,230,'+a+')');puff.addColorStop(.6,'rgba(226,224,218,'+a*.6+')');puff.addColorStop(1,'rgba(226,224,218,0)');
      g.fillStyle=puff;g.beginPath();g.arc(px,py,r,0,tau);g.fill();
    }
  }

  function splash(g,at,f,r,K,u){
    if(u<0||u>1)return;
    const [x,y]=at(f,r);
    g.strokeStyle='rgba(250,253,248,'+(.7*(1-u))+')';g.lineWidth=Math.max(.6,3*K);
    g.beginPath();g.ellipse(x,y,(16+60*u)*K,(8+30*u)*K*.5,0,0,tau);g.stroke();
    g.fillStyle='rgba(255,255,252,'+(.6*(1-u))+')';
    for(let j=0;j<5;j++){const t=j/4*Math.PI;g.beginPath();g.arc(x+Math.cos(t)*24*K,y-(8+40*u)*K*Math.sin(t)-u*u*10*K,Math.max(.6,4*K),0,tau);g.fill();}
  }
  function dolphins(g,a,at,K,time){
    for(let i=0;i<3;i++){
      const period=2.7+.35*i,leap=.95,t=(time+i*.83+a.phase)%period,lane=(i-1)*70,behind=-i*95;
      if(t<leap){
        const u=t/leap,pts=[];
        for(let j=0;j<=8;j++){
          const b=(j/8-.5)*110,q=u+b/230,z=q>0&&q<1?4*q*(1-q)*78:-1;
          if(z>=0)pts.push(at(behind+(u-.5)*230+b,lane,z));
        }
        if(pts.length>1){
          g.beginPath();pts.forEach((p,j)=>j?g.lineTo(...p):g.moveTo(...p));
          g.strokeStyle='#58707d';g.lineWidth=Math.max(1.2,22*K);g.stroke();
          g.strokeStyle='#a9bcc0';g.lineWidth=Math.max(.6,8*K);g.beginPath();pts.forEach(([x,y],j)=>j?g.lineTo(x,y+5*K):g.moveTo(x,y+5*K));g.stroke();
          const mid=pts[Math.floor(pts.length/2)];
          g.fillStyle='#4c6370';g.beginPath();g.moveTo(mid[0]-8*K,mid[1]-8*K);g.lineTo(mid[0]-2*K,mid[1]-24*K);g.lineTo(mid[0]+8*K,mid[1]-7*K);g.closePath();g.fill();
        }
      }
      splash(g,at,behind-115,lane,K,t/.55);
      splash(g,at,behind+115,lane,K,(t-leap)/.6);
    }
  }
  function whale(g,a,at,K,time){
    const t=(time+a.phase)%32,half=210,beam=62;
    if(t<9){
      // Foam hugging the body, the broad back just under the surface, then the spine breaking it.
      const show=smooth(t/.9)*smooth((9-t)/.9),rise=40*show,ring=[],body=[],spine=[];
      for(let j=0;j<32;j++){
        const q=j/32*tau;
        ring.push(at(Math.cos(q)*half*1.18,Math.sin(q)*beam*1.7));
        body.push(at(Math.cos(q)*half,Math.sin(q)*beam*(Math.cos(q)>0?1:.75)));
      }
      shape(g,ring);g.fillStyle='rgba(246,251,246,'+(.2*show)+')';g.fill();
      g.strokeStyle='rgba(250,253,248,'+(.45*show)+')';g.lineWidth=Math.max(.6,3*K);g.stroke();
      shape(g,body);g.fillStyle='rgba(48,74,84,'+(.55*show)+')';g.fill();
      for(let j=0;j<=14;j++){const f=(j/14*2-1)*half;spine.push(at(f,0,rise*Math.max(0,1-(f/half)**2)**.7));}
      g.beginPath();spine.forEach((p,j)=>j?g.lineTo(...p):g.moveTo(...p));g.closePath();
      g.fillStyle='rgba(62,88,99,'+show+')';g.fill();
      g.beginPath();spine.slice(3,12).forEach((p,j)=>j?g.lineTo(p[0],p[1]+1.5*K):g.moveTo(p[0],p[1]+1.5*K));
      g.strokeStyle='rgba(150,175,180,'+(.85*show)+')';g.lineWidth=Math.max(.7,4.5*K);g.stroke();
      const knob=-half*.55,kz=rise*Math.max(0,1-(knob/half)**2)**.7;
      shape(g,[at(knob-26,0,kz),at(knob+6,0,kz+16*show),at(knob+22,0,kz)]);g.fillStyle='rgba(55,80,90,'+show+')';g.fill();
      // Two blows: a V-shaped plume of mist from the blowhole.
      for(const start of [1.2,5.4]){
        const p=(t-start)/2.6;if(p<0||p>1)continue;
        const [x,y]=at(half*.55,0,rise*.8);
        for(let j=0;j<11;j++){
          const q=j/10,height=(40+270*p)*(.4+.6*q),spread=(j%2?1:-1)*q*(8+95*p);
          g.fillStyle='rgba(246,250,248,'+(.42*(1-p)**1.2*(1-q*.35))+')';
          g.beginPath();g.arc(x+spread*K,y-height*K,Math.max(1,(10+30*p)*(.55+.45*q)*K),0,tau);g.fill();
        }
      }
    }else if(t<11.6){
      const p=(t-9)/2.6,rise=Math.sin(Math.PI*p)*125,[x,y]=at(-half*.8,0,rise),u=1.5*K;
      if(rise>4){
        g.fillStyle='#3e5560';g.beginPath();g.moveTo(...at(-half*.8,0,0));g.lineTo(x-4*u,y+10*u);
        g.quadraticCurveTo(x-34*u,y-6*u,x-46*u,y-18*u);g.quadraticCurveTo(x-10*u,y-10*u,x,y);
        g.quadraticCurveTo(x+10*u,y-10*u,x+46*u,y-18*u);g.quadraticCurveTo(x+34*u,y-6*u,x+4*u,y+10*u);g.closePath();g.fill();
        g.fillStyle='rgba(246,250,248,'+(.5*Math.sin(Math.PI*p))+')';
        for(let j=0;j<5;j++){g.beginPath();g.arc(x+(j-2)*14*u,y-12*u+((j*7)%5)*p*8*u,Math.max(.8,3*u),0,tau);g.fill();}
      }
      splash(g,at,-half*.8,0,K,p>.55?(p-.55)/.45:-1);
    }else if(t<16){
      const fade=1-(t-11.6)/4.4;g.fillStyle='rgba(176,208,200,'+(.35*fade)+')';
      g.beginPath();g.ellipse(...at(-half*.8,0),(70+90*(1-fade))*K,(32+40*(1-fade))*K*.6,0,0,tau);g.fill();
    }
  }

  // Gull flocks cross the air layer in loose V shapes; their wings beat, then glide.
  // Birds in flight are painted above the clouds.
  function gulls(g,view,time){if(ready)birds?.air(g,view,time);}
  return {paint,gulls,agents:()=>agents,birds:()=>birds};
}
