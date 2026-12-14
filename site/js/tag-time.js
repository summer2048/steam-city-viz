// Rank once per observed year. Equal counts share a place (1, 1, 3).
// Interpolate these ranks separately from counts so ties don't cause jumps.
export function releaseRanks({years,releases}){
  const ids=Object.keys(releases);
  const ranks=Object.fromEntries(ids.map(id=>[id,[]]));
  years.forEach((_,i)=>{
    ids.sort((a,b)=>releases[b][i]-releases[a][i]);
    let rank=1;
    ids.forEach((id,j)=>{
      if(j&&releases[id][i]!==releases[ids[j-1]][i])rank=j+1;
      ranks[id].push(rank);
    });
  });
  return ranks;
}

export function annualValue(series,position){
  const i=Math.floor(position),fraction=position-i;
  return fraction ? series[i]+fraction*(series[i+1]-series[i]) : series[i];
}
export function rankChange(ranks,position){
  return ranks[0]-Math.round(annualValue(ranks,position));
}
export function rankArrow(delta){
  return delta>0?'↑'+delta:delta<0?'↓'+(-delta):'–';
}
export function annualText(series,position){
  return (Number.isInteger(position)?'':'≈')+Math.round(annualValue(series,position)).toLocaleString('en-US');
}
// The few tags the city view names, each for a reason a reader can check against the timeline: the biggest climb and
// fall in release rank, the biggest gain and drop in annual releases, and the most and fewest releases over 2018–24.
// A tag tells one story at most (earlier kinds win), and skip, e.g. the two success-rate landmarks, tells none.
export const STORY_KINDS=['rise','fall','gain','drop','most','fewest'];
export function releaseStories({releases,ranks},skip=new Set()){
  const ids=Object.keys(releases).filter(id=>!skip.has(id)),used=new Set();
  const total=id=>releases[id].reduce((a,b)=>a+b,0),moved=id=>releases[id].at(-1)-releases[id][0];
  const climb=id=>ranks[id][0]-ranks[id].at(-1);
  const score={rise:climb,fall:id=>-climb(id),gain:moved,drop:id=>-moved(id),most:total,fewest:id=>-total(id)};
  return STORY_KINDS.map(kind=>{
    const id=ids.filter(i=>!used.has(i)).reduce((a,b)=>score[kind](b)>score[kind](a)?b:a);
    used.add(id);return {kind,id,total:total(id)};
  });
}
export function storyLead(kind,say){
  return {rise:say('排名升得最多','Biggest rank climb'),fall:say('排名降得最多','Biggest rank fall'),gain:say('新作增加最多','Biggest gain'),
    drop:say('新作减少最多','Biggest drop'),most:say('新作总数最多','Most releases'),fewest:say('新作总数最少','Fewest releases')}[kind];
}

export function createTimeline(root,annual,view,say,label,changed){
  const {years,totals,releases,ranks}=annual,last=years.length-1;
  let playing=view.motionEnabled(),position=playing?0:last,tag=null,frame=0,previous=null,active=false,resume=false;
  let transition=null,byRank=true;
  const modes=root.parentElement.querySelector('.atlas-modes');
  const [rankMode,countMode]=modes.querySelectorAll('button');
  const key=root.parentElement.querySelector('.atlas-size-key');
  function renderMode(){
    modes.hidden=false;
    modes.setAttribute('aria-label',say('建筑大小','Building size'));
    // The rank is a tag's place among all 285 by that year's release count; the mode shows its change since 2018.
    rankMode.textContent=say('新作数排名升降','Release rank change');
    countMode.textContent=say('新作数','Releases');
    rankMode.title=say('按当年新作数给 285 个标签排名，看与 2018 年相比升了还是降了','All 285 tags ranked by that year’s release count, compared with their 2018 rank');
    countMode.title=say('当年带这个标签的新作数','Releases with the tag that year');
    rankMode.setAttribute('aria-pressed',String(byRank));
    countMode.setAttribute('aria-pressed',String(!byRank));
    key.innerHTML=!byRank?say('越大，当年新作越多','Larger = more releases'):
      say('较 2018 年','vs 2018')+' <b class="gain">'+say('↑ 变大','↑ larger')+'</b> <b class="loss">'+say('↓ 变小','↓ smaller')+'</b>';
    root.setAttribute('aria-label',byRank?say('大小表示新作数排名相对 2018 年的变化','Size shows release rank change since 2018'):say('大小表示当年新作数量','Size shows annual releases'));
  }
  function switchMode(value){
    if(byRank===value)return;
    byRank=value;view.setRankMode(value);renderMode();renderPosition();
  }
  rankMode.onclick=()=>switchMode(true);
  countMode.onclick=()=>switchMode(false);
  root.innerHTML='<button type="button" class="atlas-play"></button><div class="atlas-track">'+
    '<div class="atlas-ticks">'+years.map(y=>'<button type="button"><i aria-hidden="true"></i>'+y+'</button>').join('')+'</div>'+
    '<input class="atlas-scrubber" type="range" min="0" max="'+last+'" step="any"></div>'+
    '<div class="atlas-reading"><span></span><strong></strong><small></small></div>';
  const play=root.querySelector('.atlas-play'),buttons=[...root.querySelectorAll('.atlas-ticks button')];
  const slider=root.querySelector('input'),track=root.querySelector('.atlas-track');
  const subject=root.querySelector('.atlas-reading span'),number=root.querySelector('.atlas-reading strong');
  // A quiet third line under the readout holds the whole 2018–2024 total, which does not move with the year.
  const sum=root.querySelector('.atlas-reading small');
  const total=data=>data.reduce((a,b)=>a+b,0).toLocaleString('en-US');
  const series=()=>tag?releases[tag.id]:totals;
  const suffix=()=>say(' 款新作',' releases');
  // The readout follows the size mode: a tag's release rank and its change since 2018 (the key says so), or the year's releases.
  function readout(){
    if(!byRank||!tag)return annualText(series(),position)+suffix();
    const data=ranks[tag.id],delta=rankChange(data,position);
    return (Number.isInteger(position)?'':'≈')+'#'+(data[0]-delta)+' · '+(delta?rankArrow(delta):say('持平','even'));
  }
  const period=()=>Number.isInteger(position)?years[position]:years[Math.floor(position)]+'–'+years[Math.ceil(position)];
  root.hidden=false;
  function renderPlay(){
    play.textContent=playing?'Ⅱ':'▶';
    play.title=playing?say('暂停时间轴','Pause timeline'):position===last?say('从 2018 年重播','Replay from 2018'):say('播放时间轴','Play timeline');
    play.setAttribute('aria-label',play.title);
  }
  function renderPosition(){
    slider.value=position;
    track.style.setProperty('--progress',position/last);
    const text=readout();
    if(number.textContent!==text)number.textContent=text;
    slider.setAttribute('aria-valuetext',period()+' · '+text);
    buttons.forEach((button,i)=>{
      const pressed=String(position===i);
      if(button.getAttribute('aria-pressed')!==pressed)button.setAttribute('aria-pressed',pressed);
    });
    changed();
  }
  function render(){
    const data=series(),peak=Math.max(...data),name=tag?label(tag):say('全城','Citywide');
    renderMode();
    slider.setAttribute('aria-label',say('拖动时间轴，≈ 为年份间的估算值','Drag through time. ≈ indicates an estimate between years.'));
    buttons.forEach((button,i)=>{
      button.style.setProperty('--amount',data[i]/peak);
      button.title=years[i]+' · '+name+' · '+data[i].toLocaleString('en-US')+suffix();
      if(tag)button.title+=' · #'+ranks[tag.id][i]+' '+rankArrow(rankChange(ranks[tag.id],i));
      button.setAttribute('aria-label',button.title);
    });
    subject.textContent=name;subject.title=name;
    sum.textContent=say('2018–24 共 '+total(data)+' 款',total(data)+' in 2018–24');
    renderPlay();renderPosition();
  }
  function seek(value,automatic=false){
    position=Math.max(0,Math.min(last,value));
    view.setYear(position,automatic&&position<last);
    renderPosition();
  }
  function tick(now){
    frame=0;
    // Show sunrise once the buildings and ground are ready. Manual seeks
    // still work while loading. Camera flights use a frozen map snapshot.
    if(previous===null||view.travelling()||(!transition&&view.loading()))previous=now;
    if(now>previous){
      const elapsed=Math.min(now-previous,150);
      previous=now;
      if(transition){
        const {from,to,duration}=transition;
        transition.elapsed+=elapsed;
        const t=Math.min(1,transition.elapsed/duration);
        seek(t===1?to:from+(to-from)*t*t*(3-2*t));
        if(t===1){transition=null;renderPlay();return;}
      }else{
        seek(position+elapsed/3200,true);
        if(position===last){playing=false;renderPlay();return;}
      }
    }
    frame=requestAnimationFrame(tick);
  }
  function schedule(){
    cancelAnimationFrame(frame);previous=null;
    if(active&&!playing&&!transition)view.setYear(position);
    if(active&&(playing||transition)&&!document.hidden)frame=requestAnimationFrame(tick);
  }
  function scrub(value){
    playing=false;resume=false;transition=null;schedule();seek(value);renderPlay();
  }
  function pickYear(value){
    if(!view.motionEnabled()||position===value){scrub(value);return;}
    playing=false;resume=false;
    transition={from:position,to:value,elapsed:0,duration:220+Math.abs(position-value)*100};
    renderPlay();schedule();
  }
  buttons.forEach((button,i)=>{
    button.onclick=()=>pickYear(i);
    button.onkeydown=e=>{
      const to={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:last}[e.key];
      if(to==null)return;
      e.preventDefault();const next=Math.max(0,Math.min(last,to));
      buttons[next].focus();pickYear(next);
    };
  });
  slider.onpointerdown=()=>scrub(position);
  slider.oninput=()=>scrub(slider.valueAsNumber);
  slider.onkeydown=e=>{
    const step=e.shiftKey?1:.1;
    const to={ArrowLeft:position-step,ArrowDown:position-step,ArrowRight:position+step,ArrowUp:position+step,Home:0,End:last}[e.key];
    if(to==null)return;
    e.preventDefault();scrub(Math.round(to*10)/10);
  };
  play.onclick=()=>{
    playing=!playing;resume=false;transition=null;
    if(playing&&position===last)seek(0);
    renderPlay();schedule();
  };
  document.addEventListener('visibilitychange',schedule);
  view.setYear(position);render();
  return {
    setActive(value){active=value;schedule();},
    motion(enabled){
      if(!enabled&&transition){seek(transition.to);transition=null;}
      if(!enabled&&playing){resume=true;playing=false;}
      if(enabled&&resume){playing=true;resume=false;}
      renderPlay();schedule();
    },
    select(t){tag=t;render();},
    rankText(t){
      const data=ranks[t.id],delta=rankChange(data,position);
      return '#'+data[0]+' → '+(Number.isInteger(position)?'':'≈')+'#'+(data[0]-delta)+' · '+(delta?rankArrow(delta):say('持平','even'));
    },
    reading(t){return period()+' · '+annualText(releases[t.id],position)+suffix();},
    position(){return position;}
  };
}
