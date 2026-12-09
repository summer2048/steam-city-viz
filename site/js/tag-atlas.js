import {mapGround} from './tag-projection.js';
import {lang} from './draw.js';
import {esc} from './explore.js?v=20261114a';
import {createMapView} from './tag-map-view.js';

const base='data/tag-atlas/';
const say=(zh,en)=>lang==='zh'?zh:en;
const num=n=>n.toLocaleString(lang==='zh'?'zh-CN':'en-US');
const pct=n=>n.toFixed(2)+'%';
const title=t=>lang==='zh'?t.name:t.tag;
const roadName=k=>({dirt:say('沙土路','dirt'),gravel:say('碎石路','gravel'),concrete:say('水泥路','concrete'),asphalt:say('沥青路','asphalt'),viaduct:say('高架路','viaduct')})[k];
const majorZh={Casual:'休闲',Action:'动作',Adventure:'冒险',Simulation:'模拟',Strategy:'策略',Puzzle:'解谜'};
async function read(file){const r=await fetch(base+file);if(!r.ok)throw Error(file+' '+r.status);return r.json();}

// Cut each rectangle in proportion to its two groups' actual totals.
function coverLayout(items, width, height){
  const result=[];
  function divide(group,x,y,w,h){
    if(group.length===1){result.push({...group[0],x,y,w,h});return;}
    const total=group.reduce((v,g)=>v+g.weight,0);let count=1,weight=group[0].weight;
    while(count<group.length-1 && Math.abs(total/2-weight-group[count].weight)<Math.abs(total/2-weight)){
      weight+=group[count].weight;count++;
    }
    const f=weight/total;
    if(w>=h){divide(group.slice(0,count),x,y,w*f,h);divide(group.slice(count),x+w*f,y,w*(1-f),h);}
    else{divide(group.slice(0,count),x,y,w,h*f);divide(group.slice(count),x,y+h*f,w,h*(1-f));}
  }
  if(items.length)divide(items,0,0,width,height);
  return result;
}

export function createTagAtlas({onExit,onLegacy}){
  const root=document.querySelector('#tag-atlas'), el=s=>root.querySelector(s);
  const canvas=el('canvas'), panel=el('.atlas-panel'), q=el('.atlas-query'), results=el('.atlas-results');
  let atlas, view, active=false, selected=null, intersect=null, district=false, game=null, page=0, metric=3;
  let nav, catalogRequest, gamesRequest, rows, coverCache, gameOrder, status='', epoch=0;
  let byId=new Map(), blockById=new Map(), activeBlock=null, dense=[], extrema=[],major=[];const groups=new Map();
  const action=(key,label,extra='')=>'<button type="button" data-do="'+key+'" '+extra+'>'+label+'</button>';
  const peek=el('.atlas-peek');
  const streetOrder=(a,b)=>mapGround(a.cell)[1]-mapGround(b.cell)[1]||a.cell[0]-b.cell[0];
  function namePair(t){
    return '<span>'+esc(lang==='zh'?t.name:t.tag)+'</span><small>'+esc(lang==='zh'?(t.tagZh||t.tag)+' · '+t.tag:t.name)+'</small>';
  }
  let closePeek;
  const clearPeekTimer=()=>clearTimeout(closePeek);
  peek.addEventListener('pointerenter',clearPeekTimer);
  peek.addEventListener('pointerleave',()=>peekBlock(null));
  function peekBlock(id,departing=false){
    clearPeekTimer();
    if(departing&&!peek.hidden){closePeek=setTimeout(()=>peekBlock(null),160);return;}
    const block=blockById.get(id);
    peek.hidden=!block;panel.hidden=Boolean(block);
    if(!block){peek.replaceChildren();return;}
    const items=atlas.tags.filter(t=>t.block===id).sort(streetOrder);
    peek.innerHTML='<header><h2>'+say('街坊 ','Block ')+block.id.slice(1)+'</h2><span>'+items.length+say(' 座展馆',' pavilions')+'</span></header>'+
      '<ul>'+items.map((t,i)=>'<li><button type="button" data-tag="'+t.id+'" data-pavilion="'+t.id+'"><b>'+String(i+1)+'</b>'+namePair(t)+'</button></li>').join('')+'</ul>';
    peek.scrollTop=0;
  }
  function roadChoice(ids,kind){
    const box=el('.atlas-route-choices');box.hidden=!ids.length;
    if(!ids.length){box.replaceChildren();return;}
    box.innerHTML='<header>'+ (kind==='walk'?say('这条小路通往','Pavilions on this path'):say('共用这段道路的关联','Connections along this street'))+
      action('dismiss-choices','×','aria-label="'+say('关闭','Close')+'"')+'</header>'+ids.map(id=>'<button type="button" data-'+(kind==='walk'?'tag':'trace')+'="'+id+'">'+esc(byId.get(id).name)+' · '+esc(byId.get(id).tag)+'</button>').join('');
  }
  function motionLabel(enabled){
    const button=el('.atlas-motion');button.textContent=enabled?say('Ⅱ 暂停动态','Ⅱ Pause motion'):say('▷ 开启动态','▷ Play motion');
    button.title=say('太阳方位 · 暂停或恢复地图动态','Sun position · Pause or resume map motion');
    button.setAttribute('aria-pressed',String(enabled));
  }
  function blockControl(){
    const button=el('.atlas-exit-block');button.hidden=!activeBlock;
    if(activeBlock)button.innerHTML='<b aria-hidden="true">×</b>'+say('退出街坊 ','Leave block ')+activeBlock.slice(1)+'<kbd>Esc</kbd>';
  }
  function clearBlock(){
    overview();canvas.focus({preventScroll:true});
  }
  function trace(id){
    intersect=id;page=0;game=null;roadChoice([]);root.dataset.view='tag';setHash();tagPanel();
  }
  function hoverStatus(tag){
    const tip=el('.atlas-help');
    tip.classList.toggle('active',Boolean(tag));
    tip.textContent=tag?num(tag.count)+say(' 款游戏 · 达标率 ',' games · adjusted rate ')+pct(tag.rate):
      say('拖动平移 · 滚轮或双指缩放','Drag to pan · Scroll or pinch to zoom');
  }
  const image=(id,cls='')=>atlas?.sprites[id]?'<img class="'+cls+'" alt="" src="'+base+'sprites/'+id+'.webp">':'';
  function getGames(){
    if(!gamesRequest)gamesRequest=read('games.json').then(d=>{rows=d.rows;coverCache=new Set(d.cached);return rows;}).catch(e=>{gamesRequest=null;throw e;});
    return gamesRequest;
  }
  function group(id){
    if(!groups.has(id))groups.set(id,read('groups/'+id+'.json').catch(e=>{groups.delete(id);throw e;}));
    return groups.get(id);
  }
  function cover(game){
    return coverCache.has(game[0])?base+'covers/'+game[0]+'.webp':'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/'+game[0]+'/header.jpg';
  }
  function setHash(){
    if(!active)return;
    const query=new URLSearchParams();if(selected)query.set('tag',selected);if(intersect)query.set('with',intersect);
    if(district)query.set('area',activeBlock|| (district===dense?'dense':district.map(t=>t.id).join(',')));
    history.replaceState(null,'',location.pathname+location.search+'#map'+(query.size?'?'+query:''));
  }
  function note(s){status=s;panel.innerHTML='<p class="atlas-status" role="status">'+esc(s)+'</p>';}
  function chrome(){
    root.dataset.lang=lang;
    el('[data-do="exit"]').textContent=say('← 年代长卷','← Timeline');
    el('.atlas-heading').textContent=say('游戏标签地图','Game Tag Atlas');
    el('.atlas-period').textContent=say('Steam 游戏  /  2018–2024','Steam games  /  2018–2024');
    q.placeholder=say('搜索标签、馆名或游戏','Find a tag, pavilion or game');q.setAttribute('aria-label',q.placeholder);
    for(const link of root.querySelectorAll('[data-do="legacy"]'))link.textContent=say('原游戏街区 ↗','Original districts ↗');
    el('[data-do="language"]').textContent=say('English','中文');
    el('.atlas-y').textContent=say('↑  2022–2024 年发行占比','↑  Released in 2022–2024');
    el('.atlas-x').textContent=say('经年份校正的 500 条评论达标率  →','Year-adjusted share reaching 500 reviews  →');
    el('.atlas-tools [data-do="home"]').textContent=say('全城','Fit');
    el('[data-do="plus"]').setAttribute('aria-label',say('放大','Zoom in'));el('[data-do="minus"]').setAttribute('aria-label',say('缩小','Zoom out'));
    el('.atlas-canvas').setAttribute('aria-label',say('城市地图，可拖动、滚轮缩放、用方向键浏览。也可通过搜索选择标签。','City map. Drag to pan, scroll to zoom, or use arrow keys. Search to select a tag.'));
    hoverStatus(null);blockControl();motionLabel(view?.motionEnabled()??!matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function landmark(t,i){
    return '<button class="landmark" data-tag="'+t.id+'">'+image(t.id)+'<span><small>'+ (i?say('最高达标率','Highest rate'):say('最低达标率','Lowest rate'))+'</small><strong>'+esc(t.tag)+'</strong><em>'+pct(t.rate)+'</em></span></button>';
  }
  function overview(){
    peekBlock(null);epoch++;selected=null;intersect=null;game=null;district=false;activeBlock=null;root.dataset.view='overview';view?.select(null);blockControl();roadChoice([]);
    panel.innerHTML='<div class="atlas-over-head"><strong>285</strong><span>'+say('个游戏标签','game tags')+'</span></div>'+
      '<p class="atlas-desc">'+say('向右，游戏更容易达到 500 条评论。向上，近三年发行的游戏占比更高。','Farther right, more games reach 500 reviews. Higher up, more games came out in the final three years.')+'</p>'+
      '<h3>'+say('达标率两端','At the extremes')+'</h3><div class="atlas-landmarks">'+extrema.map(landmark).join('')+'</div>'+
      '<button class="atlas-dense" data-do="dense"><span>'+say('浏览最密数据区','Densest data region')+'</span><small>'+dense.length+say(' 个标签 · 12.5–15%',' tags · 12.5–15%')+'</small><b aria-hidden="true">↗</b></button>'+
      '<h3>'+say('主要类别','Largest categories')+'</h3><div class="atlas-majors">'+major.map(t=>'<button data-tag="'+t.id+'" title="'+esc(t.tag+' · '+num(t.count))+'">'+esc(lang==='zh'?(majorZh[t.tag]||t.tag):t.tag)+'</button>').join('')+'</div>'+
      '<p class="atlas-key">'+say('玩法类别按游戏数取前六。圈内数字为邻近标签数。','Top six gameplay categories by game count. Circles count nearby tags.')+'</p>';
    setHash();
  }
  function showDense(items=dense,blockId=null){
    peekBlock(null);selected=null;intersect=null;game=null;district=items;activeBlock=blockId;epoch++;view.select(null);view.setBlock(blockId);root.dataset.view='dense';
    blockControl();roadChoice([]);
    const block=blockById.get(blockId);
    panel.innerHTML=action('home',say('← 全城','← All tags'),'class="atlas-back"')+'<h2>'+(block?say('街坊 ','Block ')+block.id.slice(1):items===dense?say('最密数据区','Densest data region'):say('相邻标签','Nearby tags'))+'</h2>'+
      '<p class="atlas-desc">'+(block?block.count+say(' 座展馆 · ',' pavilions · ')+block.roadTypes.map(roadName).join(' / ')+say('。点馆前铺面小路或类别牌可进馆。',' · Select a paved path or a pavilion label to visit.'):items===dense?say('达标率 12.5–15%，近期发行占比 60–65%。','12.5–15% adjusted rate and 60–65% recent releases.'):items.length+say(' 个相邻的数据落点',' neighbouring survey sites'))+'</p>'+
      '<div class="atlas-list">'+(block?[...items].sort(streetOrder):items).map((t,i)=>'<button data-tag="'+t.id+'">'+(block?'<b class="atlas-street-number">'+String(i+1)+'</b>'+namePair(t):'<span>'+esc(title(t))+'</span><small>'+esc(lang==='zh'?t.tag:pct(t.rate))+'</small>')+'</button>').join('')+'</div>';
    if(block)view.fitBlock(blockId);else view.district(items.map(t=>t.id));
    setHash();
  }
  function showTag(id,locate=true,withId=null){
    peekBlock(null);
    const t=byId.get(id);if(!t)return;
    selected=id;intersect=byId.has(withId)&&withId!==id?withId:null;game=null;page=0;district=false;activeBlock=null;root.dataset.view='tag';
    blockControl();roadChoice([]);results.replaceChildren();q.value='';view.select(id);if(locate)view.locate(id);setHash();tagPanel();
  }
  function tagPanel(){
    const t=byId.get(selected);if(!t)return;
    view.setTrace(intersect);
    const labels=[say('达标率','Adjusted rate'),say('近期发行','Recent share'),say('游戏','Games')];
    panel.innerHTML=action('home',say('← 全城','← All tags'),'class="atlas-back"')+
      '<header class="atlas-detail-head">'+image(t.id)+'<div><small>'+esc(lang==='zh'?(t.tagZh||t.tag)+' · '+t.tag:t.id)+'</small><h2>'+esc(title(t))+'</h2></div></header>'+
      '<dl class="atlas-numbers">'+[pct(t.rate),pct(t.recent),num(t.count)].map((v,i)=>'<div><dt>'+labels[i]+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>'+
      action('block',say('浏览街坊 ','Explore block ')+t.block.slice(1)+' · '+blockById.get(t.block).count+say(' 座展馆 ↗',' pavilions ↗'),'class="atlas-block-link"')+
      (atlas.sprites[t.id]?'':'<p class="atlas-desc">'+say('建筑待绘，菱形标在真实坐标附近。','Pavilion art pending. The diamond marks its site.')+'</p>')+
      '<h3 class="atlas-relation-title">'+say('关联标签','Related tags')+action('network',say('查看沿街路线 ↗','Fit street routes ↗'))+'</h3><p class="atlas-key">'+say('白线沿街连接展馆。关联按共同游戏占两类并集的比例排序。','White routes follow streets. Tags are ranked by shared games / games in either tag.')+'</p>'+
      '<div class="atlas-relations">'+t.links.map(([id,n],index)=>'<div><button class="'+(intersect===id?'picked':'')+'" data-related="'+id+'"><span><b class="atlas-route-number">'+String(index+1)+'</b>'+esc(byId.get(id).tag)+'</span> <small>'+num(n)+'</small></button>'+action('visit','↗','data-to="'+id+'" aria-label="'+esc(say('定位 ','Locate ')+byId.get(id).tag)+'"')+'</div>').join('')+'</div>'+
      '<div class="atlas-library"></div>';
    library();
  }
  async function library(){
    const token=++epoch,id=selected,rel=intersect,dest=el('.atlas-library');if(!dest)return;
    dest.innerHTML='<p class="atlas-key">'+say('加载游戏…','Loading games…')+'</p>';
    try{
      const [,all,other]=await Promise.all([getGames(),group(id),rel?group(rel):null]);if(token!==epoch||!active)return;
      const membership=other && new Set(other);
      let ids=membership?all.filter(i=>membership.has(i)):all;
      if(metric!==3)ids=[...ids].sort((a,b)=>rows[b][metric]-rows[a][metric]||rows[a][0]-rows[b][0]);
      page=Math.max(0,Math.min(page,Math.ceil(ids.length/12)-1));
      const slice=ids.slice(page*12,page*12+12);
      const pieces=coverLayout(slice.map(i=>({i,weight:rows[i][metric]})).filter(g=>g.weight>0),300,175);
      const cards=pieces.map(p=>{
        const r=rows[p.i],name=esc(r[1]),tip=esc(r[1]+' · '+num(p.weight));
        return '<button data-game="'+p.i+'" title="'+tip+'" aria-label="'+tip+'" style="left:'+p.x/3+'%;top:'+p.y/1.75+'%;width:'+p.w/3+'%;height:'+p.h/1.75+'%"><img alt="" loading="lazy" src="'+cover(r)+'"><span>'+name+'</span></button>';
      }).join('');
      dest.innerHTML='<div class="atlas-lib-head"><h3>'+say('游戏封面','Game covers')+'</h3><span>'+num(ids.length)+'</span></div>'+
        (rel?'<button class="atlas-inter" data-do="unrel">'+esc(byId.get(rel).tag)+' ×</button>':'')+
        '<label class="atlas-key">'+say('面积按','Area by')+' <select aria-label="'+say('封面面积指标','Cover area metric')+'"><option value="3">'+say('评论数','Total reviews')+'</option><option value="4">'+say('好评数','Positive reviews')+'</option></select></label>'+
        (cards?'<div class="atlas-covers">'+cards+'</div>':'')+
        '<details class="atlas-game-list" '+(!cards?'open':'')+'><summary>'+say('本页游戏与数值','Titles and values on this page')+'</summary>'+slice.map(i=>'<button data-game="'+i+'">'+esc(rows[i][1])+' <small>'+num(rows[i][metric])+'</small></button>').join('')+'</details>'+
        '<div class="atlas-pages">'+action('prev','←','aria-label="'+say('上一页','Previous page')+'" '+(page===0?'disabled':''))+'<span>'+(page+1)+' / '+Math.max(1,Math.ceil(ids.length/12))+'</span>'+action('next','→','aria-label="'+say('下一页','Next page')+'" '+((page+1)*12>=ids.length?'disabled':''))+'</div>';
      dest.querySelector('select').value=metric;
    }catch(e){if(token===epoch)dest.innerHTML=action('retry-games',say('重新加载游戏','Retry loading games'));}
  }
  function gamePanel(i){
    if(!rows?.[i])return;epoch++;game=i;root.dataset.view='game';
    const r=rows[i];panel.innerHTML=action('back-tag',say('← 返回类别','← Back to tag'),'class="atlas-back"')+'<img class="atlas-game-hero" src="'+cover(r)+'" alt=""><h2>'+esc(r[1])+'</h2><p class="atlas-desc">'+r[2]+say(' 年发行',' release')+' · '+num(r[3])+say(' 条评论',' reviews')+' · '+num(r[4])+say(' 条好评',' positive')+'</p><a class="atlas-store" target="_blank" rel="noopener" href="https://store.steampowered.com/app/'+r[0]+'/">'+say('在 Steam 查看 ↗','View on Steam ↗')+'</a>';
  }
  async function suggest(){
    const v=q.value.trim().toLowerCase();results.innerHTML='';if(!v||!atlas)return;
    const found=atlas.tags.filter(t=>(t.name+' '+(t.tagZh||'')+' '+t.tag+' '+t.id).toLowerCase().includes(v)).slice(0,7);
    const tagsHtml=found.map(t=>'<button data-tag="'+t.id+'"><span>'+esc(title(t))+'</span><small>'+esc(lang==='zh'?t.tag:t.id)+'</small></button>').join('');
    results.innerHTML=tagsHtml; if(v.length<2 && found.length)return;
    try{await getGames();}catch(e){return;} if(q.value.trim().toLowerCase()!==v||!active)return;
    if(!gameOrder)gameOrder=rows.map((_,i)=>i).sort((a,b)=>rows[b][3]-rows[a][3]);
    const extra=[];for(const i of gameOrder){if(rows[i][1].toLowerCase().includes(v)){extra.push(i);if(extra.length===4)break;}}
    results.innerHTML=tagsHtml+extra.map(i=>'<button data-found="'+i+'"><span>'+esc(rows[i][1])+'</span><small>'+say('游戏','Game')+'</small></button>').join('')||'<p>'+say('没有匹配结果','No matches')+'</p>';
  }
  function closeSearch(){q.value='';results.replaceChildren();}
  q.addEventListener('input',suggest);q.addEventListener('focus',suggest);
  q.addEventListener('keydown',e=>{if(e.key==='Enter'){results.querySelector('button')?.click();q.blur();}if(e.key==='Escape'){closeSearch();q.blur();}});
  root.addEventListener('focusout',e=>{if(!e.relatedTarget?.closest('.atlas-search'))results.replaceChildren();});
  panel.addEventListener('change',e=>{if(e.target.matches('.atlas-library select')){metric=+e.target.value;page=0;library();}});
  root.addEventListener('pointerover',e=>{const tag=e.target.closest('[data-tag]');if(tag)view?.hover(tag.dataset.tag);});
  root.addEventListener('pointerout',e=>{if(e.target.closest('[data-tag]')&&!e.relatedTarget?.closest?.('[data-tag]'))view?.hover(null);});
  root.addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.hidden=true;},true);
  root.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b){if(!e.target.closest('.atlas-search'))results.replaceChildren();return;}
    if(b.dataset.tag){closeSearch();showTag(b.dataset.tag);return;}
    if(b.dataset.trace){trace(b.dataset.trace);return;}
    if(b.dataset.related){intersect=intersect===b.dataset.related?null:b.dataset.related;page=0;setHash();tagPanel();return;}
    if(b.dataset.found){const i=+b.dataset.found;closeSearch();showTag(rows[i][5]);gamePanel(i);return;}
    if(b.hasAttribute('data-game')){gamePanel(+b.dataset.game);return;}
    switch(b.dataset.do){
      case 'clear-block':clearBlock();break;
      case 'motion':motionLabel(view?.toggleMotion()??false);break;
      case 'dismiss-choices':roadChoice([]);canvas.focus();break;
      case 'exit': onExit();break;
      case 'legacy': onLegacy();break;
      case 'language': document.querySelector('#lang [data-lang="'+(lang==='zh'?'en':'zh')+'"]').click();break;
      case 'home': if(view){overview();view.reset();}break;
      case 'dense':showDense();break;
      case 'block':{const blk=byId.get(selected).block;showDense(atlas.tags.filter(t=>t.block===blk),blk);break;}
      case 'plus':view?.magnify(1.5);break;
      case 'minus':view?.magnify(1/1.5);break;
      case 'back-tag': game=null;root.dataset.view='tag';tagPanel();break;
      case 'visit':showTag(b.dataset.to);break;
      case 'network':view.fitRoutes();break;
      case 'unrel':intersect=null;page=0;setHash();tagPanel();break;
      case 'prev':case 'next':page+=b.dataset.do==='next'?1:-1;library();break;
      case 'retry-games':library();break;
      case 'retry':enter();break;
    }
  });
  document.addEventListener('keydown',e=>{if(active&&e.key==='Escape' && e.target!==q){if(!el('.atlas-route-choices').hidden){roadChoice([]);canvas.focus();}else if(activeBlock){clearBlock();}else if(game!==null){game=null;root.dataset.view='tag';tagPanel();}else if(view){overview();view.reset();}}});
  async function enter(){
    const params=new URLSearchParams(location.hash.split('?')[1]||'');
    active=true;root.hidden=false;document.body.classList.add('tag-mode');chrome();note(say('展开地图…','Unfolding the map…'));
    try{
      catalogRequest ||= Promise.all([read('atlas.json'),read('navigation.json')]);[atlas,nav]=await catalogRequest;if(!active)return;
      if(!view){
        byId=new Map(atlas.tags.map(t=>[t.id,t]));blockById=new Map(atlas.terrain.blocks.map(b=>[b.id,b]));major=atlas.majorTags.map(id=>byId.get(id));const ordered=[...atlas.tags].sort((a,b)=>a.rate-b.rate);extrema=[ordered[0],ordered.at(-1)];
        dense=atlas.tags.filter(t=>t.rate>=12.5&&t.rate<15&&t.recent>=60&&t.recent<65);
        view=createMapView(canvas,atlas,nav,{onMotion:motionLabel,onClearBlock:clearBlock,onChoices:roadChoice,isZh:()=>lang==='zh',onTag:showTag,onHover:hoverStatus,onBlockHover:peekBlock,onBlock:id=>showDense(atlas.tags.filter(t=>t.block===id),id),onCluster:ids=>showDense(ids.map(id=>byId.get(id))),onLink:trace,onZoom:z=>{el('.atlas-zoom-level').textContent=z.toFixed(1)+'×';}});
      }
      view.start();view.reset();
      if(byId.has(params.get('tag')))showTag(params.get('tag'),true,params.get('with'));
      else if(params.get('area')==='dense')showDense();
      else if(blockById.has(params.get('area')))showDense(atlas.tags.filter(t=>t.block===params.get('area')),params.get('area'));
      else {
        const nearby=[...new Set((params.get('area')||'').split(','))].map(id=>byId.get(id)).filter(Boolean);
        if(nearby.length>1)showDense(nearby);else overview();
      }
    }catch(e){catalogRequest=null;note(say('地图数据暂时无法读取。','The atlas data could not be loaded.'));panel.insertAdjacentHTML('beforeend',action('retry',say('重试','Retry')));console.error(e);}
  }
  function stop(){peekBlock(null);active=false;epoch++;view?.stop();root.hidden=true;closeSearch();document.body.classList.remove('tag-mode');}
  function relang(){if(!active)return;chrome();if(!view){note(status);return;}if(game!==null)gamePanel(game);else if(selected)tagPanel();else if(district)showDense(district,activeBlock);else overview();view.request();if(q.value)suggest();}
  return {enter,stop,relang};
}

