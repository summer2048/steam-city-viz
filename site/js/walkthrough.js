import {mapSteps} from './map-guide.js?v=54';
import {studioSteps} from './studio-guide.js?v=51';

// Keep the page interactive so the visitor can take the highlighted action.
export function walkThrough(kind,scene,atlas,t,done){
  const explain=kind==='visual',onMap=scene==='map';
  const session=atlas.beginGuide(explain,scene);
  if(!session)return;
  const steps=onMap?mapSteps(explain,t):studioSteps(scene,explain,t);
  const root=document.querySelector(onMap?'#tag-atlas':'#studio');
  const panel=onMap?root.querySelector('.atlas-panel'):root;
  const frame=document.createElement('div'),card=document.createElement('section');
  frame.className='walk-focus';frame.setAttribute('aria-hidden','true');
  card.className='walk-tip';card.setAttribute('role','region');card.setAttribute('aria-label',t('分步引导','Step-by-step guide'));
  document.body.append(frame,card);
  let index=0,target,ended=false,raf,observer,trialTag=null;
  const controller=new AbortController(),signal=controller.signal;
  function finish(restore=explain,completed=false){
    if(ended)return;
    ended=true;controller.abort();observer?.disconnect();cancelAnimationFrame(raf);
    frame.remove();card.remove();session.finish(restore,completed);done();
  }
  function place(){
    if(ended||!target)return;
    const rect=target.getBoundingClientRect();
    const clip=panel.contains(target)?panel.getBoundingClientRect():{top:0,bottom:innerHeight};
    const topEdge=!onMap&&!target.closest('.st-top')?root.querySelector('.st-top').getBoundingClientRect().bottom:clip.top;
    const x=Math.max(4,rect.left-4),r=Math.min(innerWidth-4,rect.right+4);
    const results=target.querySelector('.st-sugg.open')?.getBoundingClientRect();
    const bottom=Math.max(rect.bottom,results?.bottom||0);
    const y=Math.max(4,topEdge,rect.top-4),b=Math.min(innerHeight-4,clip.bottom,bottom+4);
    frame.hidden=b<=y||r<=x;
    Object.assign(frame.style,{left:x+'px',top:y+'px',width:(r-x)+'px',height:(b-y)+'px'});
    const w=card.offsetWidth,h=card.offsetHeight,gap=14;
    let left=(x+r-w)/2,top=(y+b-h)/2;
    if(x>=w+2*gap)left=x-w-gap;
    else if(innerWidth-r>=w+2*gap)left=r+gap;
    else top=innerHeight-b>y?b+gap:y-h-gap;
    // Leave the alternate search input available while the ring is highlighted.
    if(steps[index][4]==='pin'){
      const search=root.querySelector('#stQ')?.getBoundingClientRect();
      if(search&&search.right>left&&search.left<left+w&&search.bottom>top&&search.top<top+h)
        top=search.top>h+gap?search.top-h-gap:search.bottom+gap;
    }
    card.style.left=Math.max(8,Math.min(innerWidth-w-8,left))+'px';
    card.style.top=Math.max(8,Math.min(innerHeight-h-8,top))+'px';
  }
  function currentTarget(){
    const selector=steps[index][0];
    return selector==='#jump'?document.querySelector(selector):root.querySelector(selector);
  }
  function focusStep(){
    const next=currentTarget();
    target=next||panel;
    if(panel.contains(target)&&target!==panel){
      const r=target.getBoundingClientRect(),p=panel.getBoundingClientRect();
      if(!onMap&&!target.closest('.st-top')){
        // Account for the sticky studio header and leave the lower part
        // of narrow screens free for the instructions.
        let top=root.querySelector('.st-top').getBoundingClientRect().bottom+14;
        const space=card.offsetHeight+26;
        if(scene==='dev'&&Math.max(r.left,innerWidth-r.right)<card.offsetWidth+32&&innerHeight-top-r.height<space)
          top=Math.max(top,Math.min(space,innerHeight-r.height-10));
        const side=target.closest('.st-laneside');
        if(side&&getComputedStyle(side).position==='sticky'){
          const box=side.getBoundingClientRect();
          if(box.top>top)panel.scrollTop+=box.top-top;
          if(r.bottom>box.bottom||r.top<box.top)side.scrollTop+=r.top-box.top-8;
        }else panel.scrollTo({top:panel.scrollTop+r.top-top,behavior:'instant'});
      }else if(onMap&&(r.top<p.top||r.bottom>p.bottom)){
        panel.scrollTop+=r.top-p.top-Math.max(0,(p.height-r.height)/2);
      }
    }
    place();
  }
  function show(i){
    if(i>=steps.length){finish(explain,true);return;}
    index=i;
    const [selector,prepare,title,copy]=steps[i];
    const sample=session.prepare(prepare);
    const canRetry=selector==='.st-sidelane'&&trialTag&&trialTag===root.querySelector('#stIn .st-curtag:last-child [data-rm]')?.dataset.rm;
    let instructions=copy;
    if(selector==='#stMap'&&!root.querySelector('#stMap .st-dot'))
      instructions=t('没有足够的搭配数据。返回机会环换个标签，或移除一个当前标签再试。','Too few combinations to plot. Go back to the ring or remove a current tag to broaden the sample.');
    if(selector==='.st-sidelane'&&!root.querySelector('.st-baseline'))
      instructions=t('这是第一个标签的基准。1× 是大盘平均值。返回上一步，选一个彩点，就能比较添加前后的成功率和游戏数。','This is your baseline. 1× is the market average. Go back and select a dot to compare success and game counts before and after adding a tag.');
    card.innerHTML=`<button type="button" class="walk-end">${t('跳过引导','Skip guide')}</button>
      <div aria-live="polite"><small>${explain?t('可视化图解','Visual guide'):t('操作引导','Hands-on guide')}　${i+1} / ${steps.length}</small>
      <h2>${title}</h2><p>${instructions}</p>${sample?'<p class="walk-sample">'+t('临时示例 · 退出后恢复原设置','Example data · original settings restored on exit')+'</p>':''}</div>
      <footer><button type="button" class="walk-prev" ${i?'':'disabled'}>${t('上一步','Back')}</button>
      ${canRetry?`<button type="button" class="walk-retry">${t('换个标签','Try another')}</button>`:''}
      <button type="button" class="walk-next">${i===steps.length-1?t('完成','Finish'):t('下一步','Next')} →</button></footer>`;
    card.querySelector('.walk-next').focus({preventScroll:true});
    cancelAnimationFrame(raf);focusStep();raf=requestAnimationFrame(focusStep);
  }
  // From Next, Tab reaches the highlighted chart without traversing the whole page.
  card.addEventListener('keydown',e=>{
    if(explain||scene!=='dev'||e.key!=='Tab'||e.shiftKey||!e.target.matches('.walk-next'))return;
    const control=target?.querySelector('.rg-name,.st-dot[tabindex="0"],button:enabled');
    if(control){e.preventDefault();control.focus({preventScroll:true});}
  },{signal});
  root.addEventListener('studio-pin',()=>{
    if(steps[index][4]==='pin')show(index+1);
  },{signal});
  card.onclick=e=>{
    if(e.target.closest('.walk-end'))finish();
    else if(e.target.closest('.walk-retry')){
      const last=root.querySelector('#stIn .st-curtag:last-child [data-rm]');
      if(last?.dataset.rm===trialTag)last.click();
      trialTag=null;
      show(index-1);
    }
    else if(e.target.closest('.walk-prev')&&index)show(index-1);
    else if(e.target.closest('.walk-next'))show(index+1);
  };
  function afterAction(e){
    if(ended||explain)return;
    const action=steps[index][4],onCanvas=e.target.matches('.atlas-canvas');
    if(!onMap){
      if(steps[index][1]==='pinned'&&e.target.closest('[data-ring-act="unpin"]')){show(index-1);return;}
      if(action==='pin'&&e.target.closest('[data-go-lane],[data-ring-act="lane"],[data-ring-act="start"]')){show(index+2);return;}
      if(action&&e.target.closest(action)){
        if(action==='[data-rec]'&&e.target.closest('[data-like-game]'))return;
        if(steps[index][0]==='#stMap')trialTag=e.target.closest(action).dataset.add;
        show(index+1);
      }
      return;
    }
    if(index===0&&root.dataset.view==='tag'){show(2);return;}
    if((action&&e.target.closest(action))||onCanvas&&(
      index===0&&root.dataset.view==='dense'||index===1&&root.dataset.view==='tag'||
      index===3&&root.querySelector('.atlas-inter')))show(index+1);
  }
  root.addEventListener('click',e=>{if(!e.target.matches('.atlas-canvas'))afterAction(e);},{signal});
  if(onMap)root.addEventListener('pointerup',e=>{if(e.target.matches('.atlas-canvas'))afterAction(e);},{signal});
  if(onMap)root.addEventListener('change',e=>{if(!explain&&index===6&&e.target.matches('.atlas-scrubber'))show(7);},{signal});
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();finish();}
  },{capture:true,signal});
  // Dragging the stage selector navigates on pointerup, before click.
  document.getElementById('jump').addEventListener('pointerdown',()=>finish(),{signal});
  document.addEventListener('click',e=>{
    if(e.target.closest('#topnav,#likesBtn,[data-plan-tag],[data-find-like],#likeSide,[data-onmap]'))finish();
  },{capture:true,signal});
  window.addEventListener('hashchange',()=>finish(false),{signal});
  window.addEventListener('resize',focusStep,{signal});
  panel.addEventListener('scroll',place,{signal,capture:true});
  panel.addEventListener('toggle',place,{signal,capture:true});
  observer=new MutationObserver(records=>{
    if(!document.body.classList.contains('tag-mode')||document.body.dataset.cityMode!==scene){finish(false);return;}
    if(onMap&&steps[index][1]==='game'&&root.dataset.view==='tag'&&panel.querySelector('[data-game]'))session.prepare('game');
    if(target!==(currentTarget()||panel))focusStep();
    else if(records.some(r=>r.target.id==='stSugg'))place();
  });
  observer.observe(panel,{childList:true,subtree:true});
  observer.observe(document.body,{attributes:true,attributeFilter:['class','data-city-mode']});
  show(0);
  return finish;
}
