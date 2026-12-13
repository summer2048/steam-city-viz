// Only the seven year marks are observed data. Use the same estimate for
// the building's size, label, hover card and the timeline's readout.
export function annualValue(series,position){
  const i=Math.floor(position),fraction=position-i;
  return fraction ? series[i]+fraction*(series[i+1]-series[i]) : series[i];
}
export function annualText(series,position){
  return (Number.isInteger(position)?'':'≈')+Math.round(annualValue(series,position)).toLocaleString('en-US');
}

export function createTimeline(root,annual,view,say,label,changed){
  const {years,totals,releases}=annual,last=years.length-1;
  let playing=view.motionEnabled(),position=playing?0:last,tag=null,frame=0,previous=null,active=false,resume=false;
  let transition=null;
  root.innerHTML='<button type="button" class="atlas-play"></button><div class="atlas-track">'+
    '<div class="atlas-ticks">'+years.map(y=>'<button type="button"><i aria-hidden="true"></i>'+y+'</button>').join('')+'</div>'+
    '<input class="atlas-scrubber" type="range" min="0" max="'+last+'" step="any"></div>'+
    '<div class="atlas-reading"><span></span><strong></strong></div>';
  const play=root.querySelector('.atlas-play'),buttons=[...root.querySelectorAll('.atlas-ticks button')];
  const slider=root.querySelector('input'),track=root.querySelector('.atlas-track');
  const subject=root.querySelector('.atlas-reading span'),number=root.querySelector('.atlas-reading strong');
  const series=()=>tag?releases[tag.id]:totals;
  const suffix=()=>say(' 款新作',' releases');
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
    const text=annualText(series(),position)+suffix();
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
    root.setAttribute('aria-label',say('建筑大小表示当年新作数量','Building size shows releases in the selected year'));
    slider.setAttribute('aria-label',say('拖动时间轴，≈ 为年份间的估算值','Drag through time. ≈ indicates an estimate between years.'));
    buttons.forEach((button,i)=>{
      button.style.setProperty('--amount',data[i]/peak);
      button.title=years[i]+' · '+name+' · '+data[i].toLocaleString('en-US')+suffix();
      button.setAttribute('aria-label',button.title);
    });
    subject.textContent=name;subject.title=name;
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
    reading(t){return period()+' · '+annualText(releases[t.id],position)+suffix();}
  };
}
