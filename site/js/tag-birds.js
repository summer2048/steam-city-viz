// Seabirds of the outer archipelago. The outlying islets carry colonies of nests, gulls and cormorants; rafts of
// birds rest on the water, gannets plunge beside them, buoys offer a perch, and flocks circle the islets or fly from
// one to the next. Every bird has a place in the world, so it stays put when the camera moves. Nothing that flies
// comes near the city's own shore, which keeps the view of the island clear.
const tau=2*Math.PI;
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
function random(seed){
  let a=seed>>>0;
  return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};
}
// Sea-chart cells (about 210 world units) between a flying bird and the nearest building or prop of the city.
// Islets closer than this keep a small colony on the ground and no flock overhead.
const CLEAR=6;
const ROCKY=new Set(['T004','T006','T009','T014','T015','T016']);
const COLONY={T004:1.6,T014:1.35,T016:1.25,T009:1.25,T006:1.15,T015:1,T001:.9,T019:.85,T010:.8,T002:.55};
const GULL={wing:'#dde3e2',ink:'rgba(62,72,72,.82)',tip:'#2a3031',body:'#fbfaf5'};
const GANNET={wing:'#fbfaf4',ink:'rgba(70,78,78,.7)',tip:'#1f2526',body:'#fbfaf4'};
const SHAG={wing:'#3a4446',ink:'#222a2b',tip:'#1b2122',body:'#2e3739'};

export function createBirds({landscape,sheet,wet,reach}){
  const pick=random(8861),colonies=[],kettles=[],rafts=[],buoys=[],flocks=[];
  const islets=landscape.outskirts.map(([key,cx,cy,span])=>{
    const [,,sw,sh]=landscape.rects[key],bh=span*sh/sw;return [cx-span/2-150,cy-bh*.53-150,cx+span/2+150,cy+bh*.47+150];
  });
  const onIslet=(x,y)=>islets.some(([l,t,r,b])=>x>l&&x<r&&y>t&&y<b);

  // Colonies sit on the solid ground of each islet painting: opaque, neither water nor surf.
  const scratch=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  for(const [key,cx,cy,span] of landscape.outskirts){
    const [sx,sy,sw,sh]=landscape.rects[key],bh=span*sh/sw,left=cx-span/2,top=cy-bh*.53;
    const W=120,H=Math.max(8,Math.round(W*sh/sw));
    scratch.canvas.width=W;scratch.canvas.height=H;scratch.drawImage(sheet,sx,sy,sw,sh,0,0,W,H);
    const d=scratch.getImageData(0,0,W,H).data;
    const solid=(i,j)=>{const k=4*(j*W+i);return d[k+3]>235&&d[k+2]-d[k]<12&&Math.min(d[k],d[k+1],d[k+2])<205;};
    const spots=[];
    for(let j=2;j<H-2;j++)for(let i=2;i<W-2;i++)
      if(solid(i,j)&&solid(i,j-2)&&solid(i-2,j)&&solid(i+2,j))spots.push([left+(i+.5)/W*span,top+(j+.5)/H*bh]);
    if(spots.length<6)continue;
    const open=reach(cx,cy)>=CLEAR,want=Math.round(clamp(span/1000*24*(COLONY[key]||1),10,90)*(open?1:.4));
    const gap=span*.018,members=[];
    for(let attempt=0;attempt<want*14&&members.length<want;attempt++){
      const [x,y]=spots[Math.floor(pick()*spots.length)];
      if(members.some(m=>Math.hypot(m.x-x,2*(m.y-y))<gap))continue;
      const roll=pick(),kind=roll<.36?'nest':ROCKY.has(key)&&roll>.8?'shag':'gull';
      members.push({kind,x,y,dir:pick()<.5?-1:1,phase:pick()*60,size:.85+.3*pick(),spread:pick()<.6});
    }
    members.sort((a,b)=>a.y-b.y);
    colonies.push({x:cx,y:cy-bh*.03,span,members,open});
    if(!open)continue;
    // A loose kettle of gulls wheels above every outer islet.
    const n=Math.round(clamp(span/190,6,20));
    for(let i=0;i<n;i++){
      const r=span*(.22+.42*pick()),speed=150+90*pick();
      kettles.push({x:cx,y:cy-bh*.05,r,omega:(pick()<.8?1:-1)*speed/r,theta:pick()*tau,z:200+420*pick(),phase:pick()*20,
        size:.8+.4*pick(),tone:pick()<.1?SHAG:GULL});
    }
    // A raft of birds rests on the water nearby, and a gannet fishes beside it.
    for(let attempt=0,placed=0;attempt<90&&placed<2;attempt++){
      const a=pick()*tau,far=span*(.62+.8*pick()),x=cx+Math.cos(a)*far,y=cy+.5*Math.sin(a)*far;
      if(!wet(x,y)||reach(x,y)<CLEAR||onIslet(x,y))continue;
      const birds=[],count=5+Math.floor(pick()*9);
      for(let i=0;i<count;i++){const q=pick()*tau,rr=Math.sqrt(pick())*150;birds.push({dx:Math.cos(q)*rr,dy:.5*Math.sin(q)*rr,phase:pick()*tau,dir:pick()<.5?-1:1,size:.85+.3*pick()});}
      birds.sort((p,q)=>p.dy-q.dy);
      if(rafts.some(r=>Math.hypot(r.x-x,r.y-y)<span*.6))continue;
      const phase=pick()*40,period=12+6*pick(),aim=pick()*tau;
      // Check the actual fishing spot, not just the centre of the raft.
      let spot=null;
      for(let j=0;j<8;j++){
        const a=aim+j*tau/8,px=x+Math.cos(a)*230,py=y+Math.sin(a)*115;
        if(wet(px,py)&&!onIslet(px,py)&&reach(px,py)>=CLEAR){spot=[px,py];break;}
      }
      rafts.push({x,y,birds,phase,period,aim,spot});placed++;
    }
  }
  // Buoys mark the deep channels far from the city; some carry a gull.
  for(const [x,y] of [...landscape.openWater].sort(()=>pick()-.5)){
    if(buoys.length>=8)break;
    if(reach(x,y)<CLEAR+2||onIslet(x,y)||buoys.some(b=>Math.hypot(b.x-x,b.y-y)<6500))continue;
    buoys.push({x,y,phase:pick()*tau,perch:pick()<.7,dir:pick()<.5?-1:1,tone:pick()<.5});
  }
  // Flocks in a loose V travel between outer islets along routes that keep clear of the city.
  const hubs=colonies.filter(c=>c.open);
  const clearRoute=(a,b)=>{for(let t=0;t<=1;t+=1/20)if(reach(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t)<CLEAR)return false;return true;};
  const routes=hubs.map(a=>hubs.filter(b=>b!==a&&clearRoute(a,b)).sort((p,q)=>Math.hypot(p.x-a.x,p.y-a.y)-Math.hypot(q.x-a.x,q.y-a.y)).slice(0,4));
  function depart(f,from){
    const options=routes[hubs.indexOf(from)];
    const to=options.length?options[Math.floor(pick()*options.length)]:from;
    Object.assign(f,{from,to,at:0,length:Math.max(1,Math.hypot(to.x-from.x,2*(to.y-from.y))),bend:(pick()-.5)*.3});
  }
  if(hubs.length>1)for(let i=0;i<11;i++){
    const f={speed:300+90*pick(),z:340+160*pick(),birds:[]},count=5+Math.floor(pick()*7);
    for(let j=0;j<count;j++){const rank=(j+1)>>1;f.birds.push({back:rank*70+pick()*20,side:(j%2?1:-1)*rank*52,phase:pick()*tau,size:.85+.3*pick()});}
    depart(f,hubs[Math.floor(pick()*hubs.length)]);f.at=pick()*f.length;flocks.push(f);
  }
  function route(f,at){
    const t=at/f.length,bend=Math.sin(Math.PI*t)*f.bend*f.length;
    const dx=f.to.x-f.from.x,dy=2*(f.to.y-f.from.y),n=Math.hypot(dx,dy)||1;
    return [f.from.x+dx*t-dy/n*bend,f.from.y+(dy*t+dx/n*bend)/2];
  }
  function advance(dt){
    for(const f of flocks){f.at+=f.speed*dt;if(f.at>=f.length)depart(f,f.to);}
  }

  // ----- drawing; sizes are in screen pixels -----
  function shadow(g,x,y,rx){g.fillStyle='rgba(28,40,40,.2)';g.beginPath();g.ellipse(x+rx*.15,y,rx,rx*.28,0,0,tau);g.fill();}
  function head(g,x,y,L,d,beak='#e0b13a'){
    g.fillStyle='#fbfaf5';g.beginPath();g.arc(x,y,.13*L,0,tau);g.fill();
    g.fillStyle=beak;g.beginPath();g.moveTo(x+d*.1*L,y-.03*L);g.lineTo(x+d*.32*L,y+.01*L);g.lineTo(x+d*.1*L,y+.05*L);g.closePath();g.fill();
    g.fillStyle='#1d2223';g.beginPath();g.arc(x+d*.04*L,y-.03*L,Math.max(.35,.028*L),0,tau);g.fill();
  }
  function speck(g,x,y,L,body,back){
    g.fillStyle='rgba(30,40,40,.3)';g.beginPath();g.ellipse(x+.08*L,y,.5*L,.18*L,0,0,tau);g.fill();
    g.fillStyle=body;g.beginPath();g.ellipse(x,y-.32*L,.4*L,.26*L,0,0,tau);g.fill();
    if(back){g.fillStyle=back;g.beginPath();g.ellipse(x,y-.42*L,.26*L,.12*L,0,0,tau);g.fill();}
  }
  function gull(g,x,y,L,m,time){
    if(L<4.5)return speck(g,x,y,L,'#f8f7f1','#a7b1b3');
    const d=m.dir,t=(time+m.phase)%17,stretch=t<1.4?Math.sin(Math.PI*t/1.4):0,bob=Math.sin(time*1.7+m.phase)*.03*L;
    shadow(g,x,y,.42*L);
    g.strokeStyle='#d0975f';g.lineWidth=Math.max(.6,.06*L);g.beginPath();
    g.moveTo(x-.06*L,y);g.lineTo(x-.04*L,y-.25*L);g.moveTo(x+.08*L,y);g.lineTo(x+.06*L,y-.25*L);g.stroke();
    g.fillStyle='#f8f7f1';g.strokeStyle='rgba(70,78,78,.45)';g.lineWidth=Math.max(.5,.04*L);
    g.beginPath();g.ellipse(x,y-.42*L,.42*L,.19*L,-d*.12,0,tau);g.fill();g.stroke();
    g.fillStyle='#a7b1b3';g.beginPath();g.ellipse(x-d*.1*L,y-.49*L,.34*L,.12*L,-d*.12,0,tau);g.fill();
    g.fillStyle='#262c2d';g.beginPath();g.moveTo(x-d*.28*L,y-.53*L);g.lineTo(x-d*.62*L,y-.44*L);g.lineTo(x-d*.3*L,y-.42*L);g.closePath();g.fill();
    if(stretch>0)for(const side of [-1,1]){
      const bx=x-d*.06*L+side*.05*L,by=y-.52*L,tx=bx-d*.2*L+side*.42*L*stretch,ty=by-.62*L*stretch;
      g.fillStyle='#c9d1d2';g.beginPath();g.moveTo(bx,by);g.lineTo(tx,ty);g.lineTo(bx-d*.3*L,by+.02*L);g.closePath();g.fill();
      g.fillStyle='#262c2d';g.beginPath();g.arc(tx,ty,Math.max(.5,.05*L),0,tau);g.fill();
    }
    head(g,x+d*.34*L,y-.64*L+bob,L,d);
  }
  function shag(g,x,y,L,m,time){
    const d=m.dir;
    if(L<4.5){speck(g,x,y,L,'#2e3739');return;}
    shadow(g,x,y,.34*L);
    if(m.spread)for(const side of [-1,1]){
      const flutter=.05*L*Math.sin(time*3.1+m.phase+side);
      g.fillStyle='#343e40';g.beginPath();g.moveTo(x,y-.66*L);g.lineTo(x+side*.56*L,y-.84*L-flutter);
      g.lineTo(x+side*.62*L,y-.5*L);g.lineTo(x+side*.16*L,y-.36*L);g.closePath();g.fill();
    }
    g.fillStyle='#2a3335';g.beginPath();g.ellipse(x,y-.45*L,.16*L,.36*L,d*.08,0,tau);g.fill();
    g.strokeStyle='#2a3335';g.lineWidth=Math.max(.8,.1*L);g.beginPath();g.moveTo(x,y-.72*L);g.quadraticCurveTo(x+d*.02*L,y-.9*L,x+d*.1*L,y-.98*L);g.stroke();
    g.fillStyle='#2a3335';g.beginPath();g.arc(x+d*.11*L,y-.99*L,.075*L,0,tau);g.fill();
    g.strokeStyle='#c9a24a';g.lineWidth=Math.max(.5,.035*L);g.beginPath();g.moveTo(x+d*.17*L,y-.99*L);g.lineTo(x+d*.32*L,y-.96*L);g.stroke();
    g.fillStyle='#ece9de';g.beginPath();g.arc(x+d*.13*L,y-.94*L,Math.max(.4,.035*L),0,tau);g.fill();
  }
  function nest(g,x,y,L,m,time){
    const away=(time+m.phase)%34<7,d=m.dir;
    if(L<4.5){
      g.fillStyle='#6d5238';g.beginPath();g.ellipse(x,y,.48*L,.2*L,0,0,tau);g.fill();
      if(!away){g.fillStyle='#f8f7f1';g.beginPath();g.ellipse(x,y-.16*L,.32*L,.18*L,0,0,tau);g.fill();}
      return;
    }
    g.fillStyle='#7a5d3e';g.beginPath();g.ellipse(x,y,.54*L,.23*L,0,0,tau);g.fill();
    g.strokeStyle='#54402c';g.lineWidth=Math.max(.5,.045*L);g.beginPath();
    for(let j=0;j<8;j++){const a=j*.79+m.phase,ex=x+Math.cos(a)*.5*L,ey=y+Math.sin(a)*.21*L;g.moveTo(ex,ey);g.lineTo(ex+Math.cos(a+1.9)*.22*L,ey+Math.sin(a+1.9)*.09*L);}
    g.stroke();
    g.fillStyle='#4a3828';g.beginPath();g.ellipse(x,y-.03*L,.34*L,.13*L,0,0,tau);g.fill();
    if(away){
      for(const [ex,ey] of [[-.1,-.04],[.09,-.05],[0,.01]]){
        g.fillStyle='#e5e8dc';g.beginPath();g.ellipse(x+ex*L,y+ey*L,.085*L,.06*L,0,0,tau);g.fill();
        g.fillStyle='rgba(110,120,100,.7)';g.beginPath();g.arc(x+ex*L+.02*L,y+ey*L,Math.max(.3,.015*L),0,tau);g.fill();
      }
      return;
    }
    const bob=Math.sin(time*1.4+m.phase)*.025*L;
    g.fillStyle='#f8f7f1';g.beginPath();g.ellipse(x,y-.15*L,.36*L,.17*L,0,0,tau);g.fill();
    g.fillStyle='#a7b1b3';g.beginPath();g.ellipse(x-d*.08*L,y-.21*L,.28*L,.1*L,0,0,tau);g.fill();
    g.fillStyle='#262c2d';g.beginPath();g.moveTo(x-d*.24*L,y-.22*L);g.lineTo(x-d*.48*L,y-.17*L);g.lineTo(x-d*.26*L,y-.13*L);g.closePath();g.fill();
    head(g,x+d*.3*L,y-.34*L+bob,L,d);
  }
  function floater(g,x,y,L,b,time){
    const bob=Math.sin(time*1.3+b.phase)*.05*L,d=b.dir;
    if(L<4.5){
      g.fillStyle='rgba(250,253,248,.4)';g.beginPath();g.ellipse(x,y,.55*L,.16*L,0,0,tau);g.fill();
      g.fillStyle='#f8f7f1';g.beginPath();g.ellipse(x,y-.1*L+bob,.38*L,.18*L,0,0,tau);g.fill();return;
    }
    g.strokeStyle='rgba(250,253,248,'+(.3+.15*Math.sin(time*1.3+b.phase))+')';g.lineWidth=Math.max(.5,.04*L);
    g.beginPath();g.ellipse(x,y+.02*L,.62*L,.17*L,0,0,tau);g.stroke();
    g.fillStyle='#f8f7f1';g.beginPath();g.ellipse(x,y-.1*L+bob,.4*L,.15*L,0,0,tau);g.fill();
    g.fillStyle='#a7b1b3';g.beginPath();g.ellipse(x-d*.08*L,y-.16*L+bob,.3*L,.09*L,0,0,tau);g.fill();
    g.fillStyle='#262c2d';g.beginPath();g.moveTo(x-d*.26*L,y-.17*L+bob);g.lineTo(x-d*.5*L,y-.12*L+bob);g.lineTo(x-d*.28*L,y-.09*L+bob);g.closePath();g.fill();
    head(g,x+d*.3*L,y-.3*L+bob,L,d);
  }
  function buoy(g,x,y,H,b,time,L){
    const tilt=.13*Math.sin(time*1.1+b.phase),bob=Math.sin(time*1.6+b.phase)*.05*H;
    g.strokeStyle='rgba(250,253,248,.45)';g.lineWidth=Math.max(.6,.05*H);g.beginPath();g.ellipse(x,y+.02*H,.42*H,.12*H,0,0,tau);g.stroke();
    g.save();g.translate(x,y+bob);g.rotate(tilt);
    const red=b.tone?'#b8432e':'#2f6d58';
    g.fillStyle=red;g.beginPath();g.moveTo(-.24*H,0);g.lineTo(-.13*H,-.62*H);g.lineTo(.13*H,-.62*H);g.lineTo(.24*H,0);g.closePath();g.fill();
    g.fillStyle='#f1ede0';g.beginPath();g.moveTo(-.19*H,-.26*H);g.lineTo(-.165*H,-.38*H);g.lineTo(.165*H,-.38*H);g.lineTo(.19*H,-.26*H);g.closePath();g.fill();
    g.fillStyle='rgba(0,0,0,.18)';g.beginPath();g.moveTo(.04*H,0);g.lineTo(.07*H,-.62*H);g.lineTo(.13*H,-.62*H);g.lineTo(.24*H,0);g.closePath();g.fill();
    g.fillStyle='#3b3433';g.fillRect(-.16*H,-.66*H,.32*H,.05*H);
    g.strokeStyle='#3b3433';g.lineWidth=Math.max(.5,.04*H);g.beginPath();g.moveTo(-.1*H,-.66*H);g.lineTo(0,-.86*H);g.lineTo(.1*H,-.66*H);g.stroke();
    g.fillStyle='rgba(255,214,120,'+(.55+.45*Math.max(0,Math.sin(time*2.2+b.phase)))+')';g.beginPath();g.arc(0,-.88*H,Math.max(.7,.06*H),0,tau);g.fill();
    g.restore();
    if(b.perch)gull(g,x+Math.sin(tilt)*.66*H-b.dir*.12*H,y+bob-.66*H*Math.cos(tilt),L*.9,{dir:b.dir,phase:b.phase*7},time);
  }
  // A bird in flight, its wings across the heading; the tips rise and fall with each beat.
  function flyer(g,x,y,r,ang,beat,tone,fold=0){
    const fx=Math.cos(ang),fy=Math.sin(ang),px=-fy,py=fx,lift=r*(.08+.42*beat)*(1-fold),span=r*(1-.22*Math.abs(beat))*(1-.87*fold);
    if(r<7){
      g.strokeStyle=tone.ink;g.lineWidth=Math.max(1.1,r*.2);g.beginPath();
      for(const side of [-1,1]){
        const wx=x+px*side*span*.45,wy=y+py*side*span*.45-lift*.7-r*.18,tx=x+px*side*span-fx*r*.15,ty=y+py*side*span-lift-fy*r*.15;
        g.moveTo(x,y);g.quadraticCurveTo(wx,wy,tx,ty);
      }
      g.stroke();g.fillStyle=tone.body;g.beginPath();g.ellipse(x,y,r*.28,r*.16,ang,0,tau);g.fill();
      return;
    }
    for(const side of [-1,1]){
      const ax=px*side*(1-.87*fold),ay=py*side*(1-.87*fold);
      const wrist=[x+ax*r*.45+fx*r*.08,y+ay*r*.45+fy*r*.08-lift*.6],tip=[x+px*side*span-fx*r*(.2+.38*fold),y+py*side*span-fy*r*(.2+.38*fold)-lift];
      const trail=[x+ax*r*.4-fx*r*.2,y+ay*r*.4-fy*r*.2-lift*.45];
      g.fillStyle=tone.wing;g.strokeStyle=tone.ink;g.lineWidth=Math.max(.7,r*.045);
      g.beginPath();g.moveTo(x+fx*r*.06,y+fy*r*.06);
      g.quadraticCurveTo(x+ax*r*.25+fx*r*.12,y+ay*r*.25+fy*r*.12-lift*.4,...wrist);g.lineTo(...tip);
      g.quadraticCurveTo(...trail,x-fx*r*.12,y-fy*r*.12);g.closePath();g.fill();g.stroke();
      g.fillStyle=tone.tip;g.beginPath();g.moveTo(...tip);
      g.lineTo(wrist[0]+(tip[0]-wrist[0])*.5,wrist[1]+(tip[1]-wrist[1])*.5);
      g.lineTo(trail[0]+(tip[0]-trail[0])*.55,trail[1]+(tip[1]-trail[1])*.55);g.closePath();g.fill();
    }
    g.fillStyle=tone.body;g.beginPath();g.ellipse(x,y,r*.32,r*.1,ang,0,tau);g.fill();
    g.beginPath();g.arc(x+fx*r*.3,y+fy*r*.3,r*.085,0,tau);g.fill();
    g.strokeStyle='#e0b13a';g.lineWidth=Math.max(.6,r*.04);g.beginPath();g.moveTo(x+fx*r*.36,y+fy*r*.36);g.lineTo(x+fx*r*.5,y+fy*r*.5);g.stroke();
  }
  // One continuous orbit through the dive and takeoff. Both canvases
  // use the same water contact point, including at the end of a cycle.
  function fishing(r,time){
    const t=(time+r.phase)%r.period,[x,y]=r.spot;
    const dive=clamp((t-1.85)/1.15,0,1),rise=smooth((t-5.6)/4);
    const angle=r.aim+tau*t/r.period;
    const radius=240*(1-smooth(dive)+smooth((t-4)/3.8));
    const px=x+Math.cos(angle)*radius,py=y+.5*Math.sin(angle)*radius;
    const z=500*(1-dive*dive+rise);
    return {t,x,y,px,py,z,angle,dive};
  }

  // Everything resting on the land and the water, under the clouds.
  function ground(g,view,map,time){
    const {w,h,s}=view,L=Math.max(2.4,30*s),inside=(x,y,m)=>x>-m&&x<w+m&&y>-m&&y<h+m;
    for(const c of colonies){
      const [cx,cy]=map(c.x,c.y);if(!inside(cx,cy,c.span*s*.7+40))continue;
      for(const m of c.members){
        const [x,y]=map(m.x,m.y);if(!inside(x,y,L*2))continue;
        (m.kind==='nest'?nest:m.kind==='shag'?shag:gull)(g,x,y,L*m.size,m,time);
      }
    }
    for(const r of rafts){
      const drift=time/70+r.phase,ox=Math.cos(drift)*90,oy=Math.sin(drift)*30;
      const [rx,ry]=map(r.x+ox,r.y+oy);if(!inside(rx,ry,240*s+40))continue;
      for(const b of r.birds)floater(g,rx+b.dx*s,ry+b.dy*s,L*b.size,b,time);
      if(!r.spot)continue;
      const {t,x,y,px,py,angle}=fishing(r,time);
      if(t>3.85&&t<5.9){
        const [a,b]=map(px,py),show=smooth((t-3.85)/.35)*(1-smooth((t-5.6)/.3));
        g.save();g.globalAlpha=show;
        floater(g,a,b,Math.max(4.5,L*1.12),{dir:Math.cos(angle)>0?1:-1,phase:r.phase},time);
        g.restore();
      }
      if(t>3&&t<4.6){
        const [sx,sy]=map(x,y),u=(t-3)/1.6,K=Math.max(.05,s);
        g.strokeStyle='rgba(250,253,248,'+(.75*(1-u))+')';g.lineWidth=Math.max(.7,3*K);
        g.beginPath();g.ellipse(sx,sy,(14+70*u)*K,(14+70*u)*K*.32,0,0,tau);g.stroke();
        g.fillStyle='rgba(255,255,252,'+(.7*(1-u))+')';
        for(let j=0;j<7;j++){const a=j/6*Math.PI;g.beginPath();g.arc(sx+Math.cos(a)*22*K*(1+u),sy-(10+70*u*(1-u)*2)*K*Math.sin(a),Math.max(.6,4*K),0,tau);g.fill();}
        g.fillStyle='rgba(255,255,252,'+(.6*(1-u))+')';g.beginPath();g.ellipse(sx,sy-(30+40*u)*K*(1-u),4*K+.6,(30*(1-u)+6)*K,0,0,tau);g.fill();
      }
    }
    const H=Math.max(5.5,70*s);
    for(const b of buoys){const [x,y]=map(b.x,b.y);if(inside(x,y,H*2))buoy(g,x,y,H,b,time,L);}
  }

  // Everything in the air, above the clouds' shadows: kettles over the outer islets, travelling flocks, gannets.
  function air(g,view,time){
    const {w,h,focus,s}=view,map=(x,y)=>[(x-focus[0])*s+w/2,(y-focus[1])*s+h/2];
    const R=Math.max(4.2,38*s),shadows=s>.05;
    const birds=[];
    // A bird directly above the city's shore fades out, so flocks never cover the island.
    const add=(x,y,z,ang,beat,tone,size,fold=0,opacity=1)=>{
      const fade=opacity*smooth((reach(x,y-z)-(CLEAR-2))/2);if(fade<=0)return;
      const [gx,gy]=map(x,y),sy=gy-z*s,r=R*size;
      if(gx<-r*3||gx>w+r*3||gy<-r*3||sy>h+r*3)return;
      birds.push([gy,gx,sy,r,ang,beat,tone,fade,fold]);
    };
    const wings=(phase,soar)=>Math.sin(time*.37+phase)>(soar?-.55:.15)?.18*Math.sin(time*1.2+phase):Math.sin(time*8.2+phase*3);
    for(const k of kettles){
      const th=k.theta+k.omega*time,sg=Math.sign(k.omega);
      add(k.x+k.r*Math.cos(th),k.y+.5*k.r*Math.sin(th),k.z+40*Math.sin(time*.21+k.phase),Math.atan2(.5*Math.cos(th)*sg,-Math.sin(th)*sg),wings(k.phase,true),k.tone,k.size);
    }
    for(const f of flocks){
      const [x,y]=route(f,f.at),[nx,ny]=route(f,Math.min(f.length,f.at+20)),hx=nx-x,hy=2*(ny-y),n=Math.hypot(hx,hy)||1;
      const ux=hx/n,uy=hy/n,ang=Math.atan2(uy/2,ux),z=f.z+30*Math.sin(time*.3+f.speed);
      for(const b of f.birds)add(x-ux*b.back-uy*b.side,y+(-uy*b.back+ux*b.side)/2,z+8*Math.sin(time*.9+b.phase),ang,wings(b.phase,false),GULL,b.size);
    }
    for(const r of rafts){
      if(!r.spot)continue;
      const {t,px,py,z,angle,dive}=fishing(r,time);
      if(t>=3&&t<5.6)continue;
      const takingOff=t>=5.6&&t<9.6;
      let heading=Math.atan2(.5*Math.cos(angle),-Math.sin(angle));
      if(takingOff||t<3&&dive>0){
        // Follow the projected flight path as the bird pitches down or climbs.
        const next=fishing(r,time+.015);
        heading=Math.atan2(next.py-next.z-(py-z),next.px-px);
      }
      const beat=takingOff?Math.sin((t-5.6)*11):wings(r.phase,true);
      const fold=t<3?smooth((dive-.08)/.28):0;
      add(px,py,z,heading,beat,GANNET,1.1,fold,takingOff?smooth((t-5.6)/.3):1);
    }
    birds.sort((a,b)=>a[0]-b[0]);
    g.save();g.lineCap='round';g.lineJoin='round';
    if(shadows)for(const [gy,gx,,r,,,,fade] of birds){g.fillStyle='rgba(28,44,46,'+(.12*fade)+')';g.beginPath();g.ellipse(gx,gy,r*.5,r*.16,0,0,tau);g.fill();}
    for(const [,gx,sy,r,ang,beat,tone,fade,fold] of birds){
      g.globalAlpha=fade;
      flyer(g,gx,sy,r,ang,beat,tone,fold);
    }
    g.restore();
  }
  return {ground,air,advance,counts:()=>({colonies:colonies.length,members:colonies.reduce((n,c)=>n+c.members.length,0),kettles:kettles.length,rafts:rafts.length,buoys:buoys.length,flocks:flocks.length})};
}
