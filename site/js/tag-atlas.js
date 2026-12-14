import {chartName,chartHelp} from './chart-ui.js?v=2';
import {mapGround} from './tag-projection.js';
import {lang} from './draw.js';
import {esc} from './explore.js?v=20261114a';
import {createMapView} from './tag-map-view.js?v=labels-70';
import {createTimeline,releaseRanks,rankArrow,releaseStories,storyLead} from './tag-time.js?v=labels-70';
import {rankChart} from './tag-rank-chart.js?v=labels-72';
import {createStudio} from './studio.js?v=guides-57';

const base='data/tag-atlas/';
const say=(zh,en)=>lang==='zh'?zh:en;
const num=n=>n.toLocaleString(lang==='zh'?'zh-CN':'en-US');
const pct=n=>n.toFixed(2)+'%';
const title=t=>lang==='zh'?t.name:t.tag;
// game titles compared without case, accents, spaces or punctuation: "baldurs gate" finds Baldur's Gate 3
const fold=s=>s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}]+/gu,'');
const roadName=k=>({dirt:say('沙土路','dirt'),gravel:say('碎石路','gravel'),concrete:say('水泥路','concrete'),asphalt:say('沥青路','asphalt'),viaduct:say('高架路','viaduct')})[k];
const majorZh={Casual:'休闲',Action:'动作',Adventure:'冒险',Simulation:'模拟',Strategy:'策略',Puzzle:'解谜'};
async function read(file){const r=await fetch(base+file);if(!r.ok)throw Error(file+' '+r.status);return r.json();}

// Squarified treemap, the Galaxy's (scripts/template.html squarify): areas in proportion to vals, rows kept near square.
function squarify(vals,w,h){
  const total=vals.reduce((a,v)=>a+v,0),areas=vals.map(v=>v*w*h/total),out=[];
  const worst=(row,side)=>{const s2=row.reduce((a,v)=>a+v,0);return Math.max(side*side*Math.max(...row)/(s2*s2),s2*s2/(side*side*Math.min(...row)));};
  let x=0,y=0,rw=w,rh=h,i=0;
  while(i<areas.length){
    const side=Math.min(rw,rh);let row=[areas[i]],j=i+1,bw=worst(row,side);
    while(j<areas.length){const nr=[...row,areas[j]],nw=worst(nr,side);if(nw>bw)break;row=nr;bw=nw;j++;}
    const s2=row.reduce((a,v)=>a+v,0);
    if(rw>=rh){const cw=s2/rh;let yy=y;row.forEach(a=>{out.push({x,y:yy,w:cw,h:a/cw});yy+=a/cw;});x+=cw;rw-=cw;}
    else{const ch=s2/rw;let xx=x;row.forEach(a=>{out.push({x:xx,y,w:a/ch,h:ch});xx+=a/ch;});y+=ch;rh-=ch;}
    i=j;
  }
  return out;
}

// Tile size, as in the Galaxy's Stargaze mosaic: every metric is compressed and offset, so small games stay visible.
// Stroll prints no values; the figures belong to Plan a game and Find a game.
const TILES=[
  ['r',()=>say('评价数','Reviews'),g=>Math.pow(g.rv+1,.6)],
  ['p',()=>say('好评率','Rating'),g=>Math.pow(Math.max(.04,(g.p??0)-.4),2.4)],
  ['c',()=>say('原价','List price'),g=>Math.pow(g.c+1.5,1.2)],
  ['h',()=>say('游玩时长','Playtime'),g=>Math.pow((g.h??0)+.4,.8)],
  ['o',()=>say('持有量','Owners'),g=>Math.pow((g.ow??0)+2e4,.55)],
  ['g',()=>say('流水估算','Est. gross'),g=>Math.pow((g.g??0)+5e4,.5)],
];

export function createTagAtlas({onExit,onMode}){
  const root=document.querySelector('#tag-atlas'), el=s=>root.querySelector(s);
  const canvas=el('.atlas-canvas'), panel=el('.atlas-panel'), q=el('.atlas-query'), results=el('.atlas-results');
  // The cover shelf: a pavilion's games as large covers, the second level of choosing (pavilion, then game). On a wide
  // screen it rises over the lower map; on a phone it follows the details in the bottom panel.
  // The cover wall, the second level of choosing (pavilion, then game). As in the Galaxy: one page of a pavilion's
  // best-known games (up to 48, every year), sized by the chosen metric; a game whose share would leave its cover too
  // small to recognise is left out and the rest re-packed. It sits under the details in the side panel, which widens
  // while a pavilion is open (tag-atlas.css, #tag-atlas.shelf-open), so the map stays clear.
  const shelf=document.createElement('section'), narrow=matchMedia('(max-width:720px)'), SHELF_MAX=48, MIN_AREA=2000, ASPECT=460/215;
  shelf.className='atlas-shelf';shelf.hidden=true;
  let shelfEpoch=0, shelfKey=null, shelfPick=[], shelfSize=new Map();
  const shelfFit=new ResizeObserver(()=>layoutShelf());
  let atlas, view, studio, timeline, active=false, selected=null, intersect=null, district=false, game=null, page=0, metric='r';
  let nav, annual, catalogRequest, gamesRequest, rows, coverCache, status='', epoch=0;
  // the tagged entries no pavilion holds (none of their tags has one), so search can still explain them
  let offRequest, offRows, mapFold, offFold, offGame=null;
  let byId=new Map(), blockById=new Map(), activeBlock=null, dense=[], extrema=[],major=[];const groups=new Map();
  const action=(key,label,extra='')=>'<button type="button" data-do="'+key+'" '+extra+'>'+label+'</button>';
  const peek=el('.atlas-peek');
  const streetOrder=(a,b)=>mapGround(a.cell)[1]-mapGround(b.cell)[1]||a.cell[0]-b.cell[0];
  // a pavilion in a list: its tag as the map labels it, then its building (the Chinese pavilion names stay in the zh headings)
  const label=t=>lang==='zh'?(t.tagZh||t.tag):t.tag;
  function namePair(t){
    return '<span>'+esc(label(t))+'</span>'+(image(t.id,'atlas-row-icon')||'<i class="atlas-row-icon" aria-hidden="true"></i>');
  }
  let closePeek;
  const clearPeekTimer=()=>clearTimeout(closePeek);
  peek.addEventListener('pointerenter',clearPeekTimer);
  peek.addEventListener('pointerleave',()=>peekBlock(null));
  function peekBlock(id,departing=false){
    // Only the overview peeks at a block under the pointer; an open pavilion, block or game keeps the panel.
    if(id&&(root.dataset.view!=='overview'||root.classList.contains('guiding')))return;
    clearPeekTimer();
    if(departing&&!peek.hidden){closePeek=setTimeout(()=>peekBlock(null),160);return;}
    const block=blockById.get(id);
    peek.hidden=!block;panel.hidden=Boolean(block);
    if(!block){peek.replaceChildren();return;}
    const items=atlas.tags.filter(t=>t.block===id).sort(streetOrder);
    peek.innerHTML='<header><h2>'+say('街坊 ','Block ')+block.id.slice(1)+'</h2><span>'+items.length+say(' 座展馆',' pavilions')+'</span></header>'+
      '<p class="atlas-key">'+say('这是由相邻展馆组成的街坊。点街坊放大，或选下方标签进馆。','A block groups nearby buildings. Click it to zoom in or choose a tag below to enter.')+'</p>'+
      '<ul>'+items.map((t,i)=>'<li><button type="button" data-tag="'+t.id+'" data-pavilion="'+t.id+'"><b>'+String(i+1)+'</b>'+namePair(t)+'</button></li>').join('')+'</ul>';
    peek.scrollTop=0;
  }
  function roadChoice(ids,kind){
    const box=el('.atlas-route-choices');box.hidden=!ids.length;
    if(!ids.length){box.replaceChildren();return;}
    box.innerHTML='<header>'+ (kind==='walk'?say('这条小路通往','Pavilions on this path'):say('共用这段道路的关联','Connections along this street'))+
      action('dismiss-choices','×','aria-label="'+say('关闭','Close')+'"')+'</header>'+ids.map(id=>'<button type="button" data-'+(kind==='walk'?'tag':'trace')+'="'+id+'">'+namePair(byId.get(id))+'</button>').join('');
  }
  function motionLabel(enabled){
    timeline?.motion(enabled);
    const button=el('.atlas-motion');button.textContent=enabled?say('Ⅱ 暂停动态','Ⅱ Pause motion'):say('▷ 开启动态','▷ Play motion');
    button.title=say('太阳方位 · 暂停或恢复地图动态','Sun position · Pause or resume map motion');
    button.setAttribute('aria-pressed',String(enabled));
  }
  // The map's top-left ×: leaves an open block or lets go of the open pavilion, keeping the camera where it is.
  function blockControl(){
    timeline?.select(byId.get(selected));
    const button=el('.atlas-exit-block'),t=!activeBlock&&byId.get(selected);button.hidden=!activeBlock&&!t;
    if(activeBlock)button.innerHTML='<b aria-hidden="true">×</b><span>'+say('退出街坊 ','Leave block ')+activeBlock.slice(1)+'</span><kbd>Esc</kbd>';
    else if(t)button.innerHTML='<b aria-hidden="true">×</b><span>'+say('取消选中 ','Deselect ')+esc(label(t))+'</span><kbd>Esc</kbd>';
  }
  function clearBlock(){
    overview();canvas.focus({preventScroll:true});
  }
  function trace(id){
    intersect=id;page=0;game=null;roadChoice([]);root.dataset.view='tag';setHash();tagPanel();
  }
  function hoverStatus(tag,actionHint){
    const tip=el('.atlas-help');
    const hint={
      overview: say('拖动平移 · 滚轮缩放 · 点建筑或街坊','Drag to pan · Scroll to zoom · Click a building or block'),
      dense: say('点一座建筑，浏览这类游戏','Choose a building to browse its games'),
      tag: say('点 ♡ 收藏类别 · 点封面看游戏','♡ saves the tag · Click a game cover'),
      game: say('收藏游戏后，去「做游戏」或「找游戏」','Save a favorite, then choose Plan or Find'),
    }[root.dataset.view];
    tip.classList.toggle('active',Boolean(tag||actionHint));
    tip.textContent=actionHint||(tag?label(tag)+' · '+say('点击浏览','Click to browse'):hint||'');
  }
  const card=document.createElement('div');card.className='atlas-hovercard';card.hidden=true;card.setAttribute('aria-hidden','true');root.appendChild(card);
  let stats, statsRequest, cardTag=null, overMap=false, pointer=[0,0];
  const count=n=>n.toLocaleString('en-US');
  function loadStats(){
    statsRequest||=read('stats.json').then(d=>{stats=new Map(Object.entries(d.tags).map(([id,v])=>[id,Object.fromEntries(d.fields.map((f,i)=>[f,v[i]]))]));if(cardTag)hoverCard(cardTag);}).catch(()=>{statsRequest=null;});
    return statsRequest;
  }
  function hoverCard(tag){
    pointTag=tag||null;
    if(chart?.connected)chart.point(tag?.id);
    if(hold?.armed){card.hidden=true;return;}   // a building is being carried
    cardTag=tag&&overMap&&!root.classList.contains('guiding')?tag:null;card.hidden=!cardTag;if(!cardTag)return;loadStats();
    const s=stats?.get(tag.id),block=blockById.get(tag.block);
    const lines=[
      [say('当年发行','Selected year'),timeline.reading(tag),'reading'],
      [say('2018–24 新作','2018–24 releases'),count(tag.count)+'<small>'+say(' 款','')+'</small>'],
      [say('新作数排名 · 较 2018','Release rank vs 2018'),timeline.rankText(tag),'rank'],
      [say('游戏','Games'),s?count(s.games)+'<small>'+say(' 款 · 全部年份',' · every year')+'</small>':'…'],
      [say('新游戏占比*','New releases*'),pct(tag.recent)+'<small>'+say(' · 2022–24 年',' · 2022–24')+'</small>'],
      [say('500 评价达标率*','Reach 500 reviews*'),pct(tag.rate)],
      [say('平均好评率*','Average positive*'),s?(s.positive==null?'–':s.positive.toFixed(1)+'%'):'…'],
      [say('评价数中位数','Median reviews'),s?count(s.medianReviews):'…'],
      [say('原价中位数','Median list price'),s?(s.medianPrice?'$'+s.medianPrice.toFixed(2):say('免费','Free'))+'<small> · '+say('免费 ','free ')+s.free.toFixed(0)+'%</small>':'…'],
      [say('评价最多','Most reviewed'),s?esc(s.top):'…'],
    ];
    card.innerHTML='<header>'+image(tag.id)+'<div><strong>'+esc(label(tag))+'</strong><small>'+(lang==='zh'?esc(tag.name)+' · ':'')+say('街坊 ','Block ')+(block?block.id.slice(1):'')+'</small></div></header>'+
      '<dl>'+lines.map(([k,v,live])=>'<div><dt>'+k+'</dt><dd'+(live?' data-live="'+live+'"':'')+'>'+v+'</dd></div>').join('')+'</dl>'+   // * terms: explained under the map (.atlas-notes)
      (canDrag.matches?'<p class="atlas-card-tip">'+say('⠿ 按住建筑，拖到左侧「♥ 我喜欢的」','⠿ Hold the building and drag it to ♥ Liked')+'</p>':'');
    placeCard();
  }
  // Figures that follow the timeline, in the hover card and the open tag's panel.
  function live(box,tag){
    const now={reading:timeline.reading(tag),rank:timeline.rankText(tag)};
    for(const n of box.querySelectorAll('[data-live]')){const text=now[n.dataset.live];if(text!=null&&n.textContent!==text)n.textContent=text;}
  }
  function placeCard(){
    if(card.hidden)return;
    const box=root.getBoundingClientRect(),w=card.offsetWidth,h=card.offsetHeight,gap=18;
    let x=pointer[0]-box.left+gap,y=pointer[1]-box.top+gap;
    if(x+w>box.width-8)x=pointer[0]-box.left-w-gap;
    if(y+h>box.height-8)y=Math.max(8,box.height-8-h);
    card.style.transform='translate('+Math.round(Math.max(8,x))+'px,'+Math.round(y)+'px)';
  }
  canvas.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;overMap=true;pointer=[e.clientX,e.clientY];if(cardTag)placeCard();});
  canvas.addEventListener('pointerleave',()=>{overMap=false;hoverCard(null);});
  canvas.addEventListener('pointerdown',()=>{card.hidden=true;});
  // Hold a building, then drag: it lifts off the map as its card and drops onto the Liked list (studio.js pickStart).
  // A quick drag still pans and a click still opens it: the map lets go of the press only once the card moves.
  // Each tag's success rank among all tags, by its year-adjusted 500-review rate; ties share a rank.
  let successRanks=null;
  function successRank(){
    return successRanks??=new Map(atlas.tags.map(t=>[t.id,1+atlas.tags.filter(o=>o.rate>t.rate).length]));
  }
  let pointTag=null, hold=null, chart=null;   // chart: the release-rank chart in the open block's or tag's panel
  const HOLD_MS=260;
  canvas.addEventListener('pointerdown',e=>{
    if(!canDrag.matches||e.button!==0||e.pointerType==='touch'||!pointTag||!studio||hold)return;
    const h={id:e.pointerId,x:e.clientX,y:e.clientY,at:[e.clientX,e.clientY],tag:pointTag,armed:false,taken:false};
    h.timer=setTimeout(()=>{if(hold!==h)return;h.armed=studio.pickStart('tags:'+h.tag.tag,...h.at);if(!h.armed){endHold();return;}card.hidden=true;root.classList.add('carrying');},HOLD_MS);
    hold=h;
  });
  canvas.addEventListener('pointermove',e=>{
    const h=hold;if(!h||e.pointerId!==h.id)return;h.at=[e.clientX,e.clientY];
    if(!h.armed){if(Math.hypot(e.clientX-h.x,e.clientY-h.y)>4)endHold();return;}   // it moved before the hold: a pan
    if(!h.taken&&Math.hypot(e.clientX-h.x,e.clientY-h.y)>=3){h.taken=true;view.dropGesture(e.pointerId);}
    studio.pickMove(e.clientX,e.clientY);
  });
  const letGo=e=>{const h=hold;if(!h||e.pointerId!==h.id)return;if(h.armed)studio.pickEnd(h.taken&&e.type==='pointerup'?e.clientX:null,e.clientY);endHold();};
  canvas.addEventListener('pointerup',letGo);canvas.addEventListener('pointercancel',letGo);
  addEventListener('keydown',e=>{if(e.key==='Escape'&&hold?.armed){e.stopImmediatePropagation();studio.pickEnd(null);if(!hold.taken)view.dropGesture(hold.id);endHold();}},true);
  function endHold(){if(hold)clearTimeout(hold.timer);hold=null;root.classList.remove('carrying');}
  const short=v=>v>=1e6?(v/1e6).toFixed(v>=1e7?0:1)+'M':v>=1e3?Math.round(v/1e3)+'k':String(Math.round(v));
  function gameCard(i){
    if(root.classList.contains('guiding'))return;
    const r=rows?.[i];cardTag=null;if(!r){card.hidden=true;return;}
    const g=tileGame(i),none='<small>'+say('无数据','no data')+'</small>';
    const values={
      r:count(r[3]),
      p:r[3]>=10?Math.round(100*r[4]/r[3])+'%':'<small>'+say('评价不足 10 条','under 10 reviews')+'</small>',
      c:r[6]==null?none:r[6]?'$'+r[6].toFixed(2):say('免费','Free'),
      h:g.h==null?none:g.h<1?Math.round(g.h*60)+say(' 分钟',' min'):g.h.toFixed(1)+say(' 小时',' h'),
      o:g.ow==null?none:'≤ '+short(g.ow),
      g:g.g==null?none:g.g?'≤ $'+short(g.g):'$0',
    };
    const lines=TILES.map(([k,name])=>[name()+(k==='h'||k==='o'||k==='g'?'*':''),values[k],k===metric]);
    card.innerHTML='<header class="atlas-card-game"><img alt="" src="'+cover(r)+'"><div><strong>'+esc(r[1])+'</strong><small>'+r[2]+say(' 年发行',' release')+'</small></div></header>'+
      '<dl>'+lines.map(([k,v,on])=>'<div'+(on?' class="on" title="'+esc(say('封面面积按它分配','Cover size follows this'))+'"':'')+'><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>';
    card.hidden=false;placeCard();
  }
  shelf.addEventListener('pointerover',e=>{if(e.pointerType==='touch')return;const t=e.target.closest('.atlas-tile');if(t){pointer=[e.clientX,e.clientY];gameCard(+t.dataset.i);}});
  shelf.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||card.hidden)return;pointer=[e.clientX,e.clientY];placeCard();});
  shelf.addEventListener('pointerout',e=>{if(e.target.closest('.atlas-tile')&&!e.relatedTarget?.closest?.('.atlas-tile'))card.hidden=true;});
  shelf.addEventListener('pointerdown',()=>{card.hidden=true;});
  // a pavilion card, a cover or a game's picture can be dragged to the Liked list (studio.js startDrag / drop)
  root.addEventListener('dragstart',e=>{const s=e.target.closest?.('[data-drag-like]');if(!s||!studio)return;card.hidden=true;studio.startDrag(e,s.dataset.dragLike);});
  let rowByApp=null, likesWaiting=false;
  const image=(id,cls='')=>atlas?.sprites[id]?'<img class="'+cls+'" alt="" draggable="false" src="'+base+'sprites/'+id+'.webp">':'';
  const canDrag=matchMedia('(hover:hover) and (pointer:fine)');   // dragging to the Liked list needs a mouse; touch keeps the ♡
  const coach=()=>{try{return canDrag.matches&&!localStorage.getItem('city-dragged');}catch(e){return false;}};   // until a first drag lands (studio.js drop)
  function getGames(){
    if(!gamesRequest)gamesRequest=read('games.json').then(d=>{rows=d.rows;coverCache=new Set(d.cached);return rows;}).catch(e=>{gamesRequest=null;throw e;});
    return gamesRequest;
  }
  function getOffmap(){
    if(!offRequest)offRequest=fetch('data/studio/offmap.json').then(r=>{if(!r.ok)throw Error('offmap '+r.status);return r.json();}).then(d=>offRows=d).catch(e=>{offRequest=null;throw e;});
    return offRequest;
  }
  function group(id){
    if(!groups.has(id))groups.set(id,read('groups/'+id+'.json').catch(e=>{groups.delete(id);throw e;}));
    return groups.get(id);
  }
  function cover(game){
    return coverCache.has(game[0])?base+'covers/'+game[0]+'.webp':'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/'+game[0]+'/header.jpg';
  }
  function setHash(){
    if(!active||studio?.isOpen())return;
    const query=new URLSearchParams();if(selected)query.set('tag',selected);if(intersect)query.set('with',intersect);
    if(district)query.set('area',activeBlock|| (district===dense?'dense':district.map(t=>t.id).join(',')));
    history.replaceState(null,'',location.pathname+location.search+'#map'+(query.size?'?'+query:''));
  }
  function note(s){status=s;panel.innerHTML='<p class="atlas-status" role="status">'+esc(s)+'</p>';}
  // The two map axes, each with what it stands for in brackets.
  function chartControl(){
    el('.atlas-y').textContent=say('↑  2022–2024 年发行占比（竞争趋势）','↑  Released in 2022–2024 (competition trend)');
    el('.atlas-x').textContent=say('500 评价达标率（成功）→','Reach 500 reviews (success) →');
    el('.atlas-canvas').setAttribute('aria-label',say('城市地图，可拖动、滚轮缩放、用方向键浏览。也可通过搜索选择标签。','City map. Drag to pan, scroll to zoom, or use arrow keys. Search to select a tag.'));
    hoverStatus(null);
  }
  function chrome(){
    root.dataset.lang=lang;
    el('[data-do="exit"]').textContent=say('← 年代长卷','← Timeline');
    el('.atlas-heading').textContent=say('游戏标签地图','Game Tag Atlas');
    el('.atlas-period').textContent=say('02　逛展馆 · 2018–2024 年发行数据','02　Explore · 2018–2024 releases');
    q.placeholder=say('搜索标签、馆名或游戏','Find a tag, pavilion or game');q.setAttribute('aria-label',q.placeholder);
    el('[data-do="language"]').textContent=say('English','中文');
    el('.atlas-glossary summary').innerHTML=say('指标说明','Metrics')+'<span class="q-icon" aria-hidden="true">?</span>';
    el('.atlas-notes').innerHTML=[
      say('<b>新作数排名升降</b>　按当年新作数给 285 个标签排名，数量相同则并列。2018 年建筑等大。此后，排名比 2018 年上升的变大，下降的变小。箭头数字表示变动的名次。排名只衡量发行量，不代表销量或人气。','<b>Release rank change</b> ranks all 285 tags by annual release count, with ties sharing a rank. Buildings start equal in 2018. They grow for gains and shrink for losses against 2018. Arrows show places gained or lost. This measures releases, not sales or popularity.'),
      say('<b>新作数</b>　建筑按当年新作数用对数刻度缩放；选中或指向的标签显示当年新作数和 2018–24 年总数，时间轴读数下方也给出总数。两种模式的时间轴柱高都表示新作数，全城按游戏去重；选中展馆时，「新作数排名升降」模式下右侧读数改为名次。≈ 表示在相邻年份的数量或排名之间分别做线性插值。坐标固定，馆内游戏涵盖所有年份。全城视图只写出六个新作数故事（排名升降最多、新作增减最多、总数最多和最少）和成功率两端，放大后才写出其他名字。','<b>Releases</b> scales buildings by annual counts on a logarithmic scale; the open or pointed tag shows the year’s count and its 2018–24 total, also given under the timeline reading. Timeline bars always show release counts; with a pavilion open in Release rank change, the reading beside them shows its rank. City totals count each game once. ≈ marks linear estimates between annual counts or ranks, interpolated separately. Positions stay fixed and pavilions include all years. At city scale the map names only six release stories (biggest rank climb and fall, biggest gain and drop, most and fewest releases) and the two success extremes; other names appear as you zoom in.'),
      say('<b>新游戏占比</b>：2018–2024 年发行的游戏中，2022–2024 年发行的份额，即地图纵轴','<b>New releases</b>: the 2022–24 share of 2018–24 releases, the map\'s vertical axis'),
      say('<b>500 评价达标率</b>：游戏达到 500 条评价的比例，按发行年份校正，即地图横轴','<b>Reach 500 reviews</b>: the share of games reaching 500 reviews, adjusted for release year, the horizontal axis'),
      say('<b>平均好评率</b>：评价满 10 条的游戏，其好评比例的平均值','<b>Average positive</b>: the mean positive-review share of games with 10 or more reviews'),
      say('<b>游玩时长</b>：玩家游玩时长的中位数（SteamSpy）','<b>Playtime</b>: median hours played (SteamSpy)'),
      say('<b>持有量</b>：SteamSpy 持有量区间的上限','<b>Owners</b>: the top of the SteamSpy owner band'),
      say('<b>流水估算</b>：持有量上限 × 原价，未扣平台分成和折扣，是上限','<b>Est. gross</b>: owners (band top) × list price, before Steam\'s cut and discounts, so an upper bound'),
    ].map(t=>'<span>* '+t+'</span>').join('');
    el('.atlas-tools [data-do="home"]').textContent=say('全城','Fit');
    el('[data-do="plus"]').setAttribute('aria-label',say('放大','Zoom in'));el('[data-do="minus"]').setAttribute('aria-label',say('缩小','Zoom out'));
    chartControl();
    hoverStatus(null);blockControl();motionLabel(view?.motionEnabled()??!matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function landmark(t,i){
    return '<button class="landmark" data-tag="'+t.id+'">'+image(t.id)+'<span><small>'+ (i?say('最高达标率','Highest rate'):say('最低达标率','Lowest rate'))+'</small><strong>'+esc(label(t))+'</strong><em>'+pct(t.rate)+'</em></span></button>';
  }
  // One row per tag the city view names (releaseStories), with why it is named above its name.
  function storyRow({kind,id,total}){
    const t=byId.get(id),counts=annual.releases[id],ranks=annual.ranks[id],delta=ranks[0]-ranks.at(-1),n=v=>v.toLocaleString('en-US');
    const sum=kind==='most'||kind==='fewest'?say(' · 共 '+n(total),' · '+n(total)+' total'):'';
    return '<button type="button" data-tag="'+id+'"><span><i>'+storyLead(kind,say)+sum+'</i>'+esc(label(t))+'</span><small>'+n(counts[0])+' → '+n(counts.at(-1))+'</small><b class="'+(delta>0?'gain':delta<0?'loss':'')+'">'+rankArrow(delta)+'</b></button>';
  }
  function overview(){
    peekBlock(null);shelfOn(false);epoch++;selected=null;intersect=null;game=null;offGame=null;district=false;activeBlock=null;root.dataset.view='overview';view?.select(null);blockControl();roadChoice([]);
    const farm=atlas.tags.find(t=>t.tag==='Farming Sim');
    panel.innerHTML=`<section class="atlas-walk">
      <strong>${say('一座建筑，一个游戏标签','One building, one Steam tag')}</strong>
      <ol>
        <li>${say('点建筑进展馆，或点街坊放大，浏览相邻的展馆。','Click a building to enter, or a block to zoom in on nearby buildings.')}</li>
        <li>${say('点馆内游戏封面查看详情。','Open a game cover to see its details.')}</li>
        <li>${say('点类别卡片或封面上的 ♡，收藏类别或游戏。','Tap ♡ on a tag card or cover to save a tag or game.')}</li>
        <li>${say('带着收藏去「做游戏」或「找游戏」。','Use your likes in Plan or Find.')}</li>
      </ol>
      ${farm ? `<div class="atlas-examples">${image(farm.id)}
        <button type="button" class="atlas-start" data-tag="${farm.id}">${say('逛','Visit ')}${esc(label(farm))} →</button>
        <button type="button" data-do="block" data-block="${farm.block}">${say('浏览街坊 ','Browse block ')}${farm.block.slice(1)} ↗</button></div>` : ''}
    </section>`+
      '<h3>'+say('地图上写出名字的标签','Tags named on the map')+'</h3>'+
      chartHelp(say('拖动时间轴，比较新作数和排名。','Drag to compare releases and ranks.'),
        '<p>'+say('排名模式下，建筑大小随排名相对 2018 年的变化而变。全景标出下列标签，放大或指向建筑可看其他名称。','Building size tracks rank changes since 2018 in rank mode. Zoom or hover to see more names.')+'</p>')+
      '<div class="atlas-rank-pair"><div><span>2018 → 2024</span><span>'+say('新作数','Releases')+'</span><span>'+say('排名','Rank')+'</span></div>'+releaseStories(annual,new Set(extrema.map(t=>t.id))).map(storyRow).join('')+'</div>'+
      '<p class="atlas-key">'+(say('越向右，达到 500 条评价的游戏占比越高。越向上，近期新作占比越高。','Farther right, more games reach 500 reviews. Higher up, more are recent releases.'))+'</p>'+
      '<h3>'+say('达标率两端','At the extremes')+'</h3><div class="atlas-landmarks">'+extrema.map(landmark).join('')+'</div>'+
      ('<button class="atlas-dense" data-do="dense"><span>'+say('浏览最密数据区','Densest data region')+'</span><small>'+dense.length+say(' 个标签 · 12.5–15%',' tags · 12.5–15%')+'</small><b aria-hidden="true">↗</b></button>')+
      '<h3>'+say('主要类别','Largest categories')+'</h3><div class="atlas-majors">'+major.map(t=>'<button data-tag="'+t.id+'" title="'+esc(t.tag)+'">'+esc(lang==='zh'?(majorZh[t.tag]||t.tag):t.tag)+'</button>').join('')+'</div>'+
      '<p class="atlas-key">'+say('玩法类别按游戏数取前六。圈内数字为邻近标签数。','Top six gameplay categories by game count. Circles count nearby tags.')+'</p>';
    panel.scrollTop=0;setHash();studio?.selection();hoverStatus(null);
  }
  function showDense(items=dense,blockId=null){
    peekBlock(null);shelfOn(false);selected=null;intersect=null;game=null;offGame=null;district=items;activeBlock=blockId;epoch++;view.select(null);view.setBlock(blockId);root.dataset.view='dense';
    blockControl();roadChoice([]);
    const block=blockById.get(blockId);
    panel.innerHTML=action('home',say('← 全城','← All tags'),'class="atlas-back"')+'<h2>'+(block?say('街坊 ','Block ')+block.id.slice(1):items===dense?say('最密数据区','Densest data region'):say('相邻标签','Nearby tags'))+'</h2>'+
      '<p class="atlas-desc">'+(block?block.count+say(' 座展馆 · ',' pavilions · ')+block.roadTypes.map(roadName).join(' / ')+say('。点下方标签或地图上的建筑进馆，再选游戏封面。',' · Choose a tag below or click a building, then open a game cover.'):items===dense?say('达标率 12.5–15%，近期发行占比 60–65%。','12.5–15% adjusted rate and 60–65% recent releases.'):items.length+say(' 个相邻的数据落点',' neighbouring survey sites'))+'</p>'+
      (block?'<section class="atlas-rankchart"></section>':
        '<div class="atlas-list">'+items.map(t=>'<button data-tag="'+t.id+'"><span>'+esc(title(t))+'</span><small>'+esc(lang==='zh'?t.tag:pct(t.rate))+'</small></button>').join('')+'</div>');
    // A block lists its pavilions as a release-rank chart that follows the timeline.
    chart=block?rankChart(panel.querySelector('.atlas-rankchart'),{items:[...items].sort(streetOrder),annual,success:successRank(),say,label,heading:chartName('block',say)}):null;
    chart?.update(timeline?timeline.position():annual.years.length-1);
    panel.scrollTop=0;
    if(block)view.fitBlock(blockId);else view.district(items.map(t=>t.id));
    setHash();studio?.selection();hoverStatus(null);
  }
  function showTag(id,locate=true,withId=null){
    peekBlock(null);
    const t=byId.get(id);if(!t)return;
    selected=id;intersect=byId.has(withId)&&withId!==id?withId:null;game=null;offGame=null;page=0;district=false;activeBlock=null;root.dataset.view='tag';
    blockControl();roadChoice([]);results.replaceChildren();q.value='';view.select(id);shelfOn(true);if(locate)view.frameSelection();setHash();tagPanel();panel.scrollTop=0;
  }
  function tagPanel(){
    const t=byId.get(selected);if(!t)return;
    view.setTrace(intersect);
    const labels=[say('→ 500 评价达标率','→ Reach 500 reviews'),say('↑ 新游戏占比','↑ New releases')];
    panel.innerHTML=action('home',say('← 全城','← All tags'),'class="atlas-back"')+'<div class="atlas-detail-cols"><div class="atlas-detail-main">'+
      '<header class="atlas-detail-head atlas-tag-card'+(coach()?' coach':'')+'" draggable="true" data-drag-like="tags:'+esc(t.tag)+'"'+(canDrag.matches?' title="'+esc(say('按住拖到左侧「我喜欢的」','Drag to Liked on the left'))+'"':'')+'>'+(canDrag.matches?'<span class="atlas-grip" aria-hidden="true"></span>':'')+image(t.id)+'<div>'+(lang==='zh'?'<small>'+esc((t.tagZh||t.tag)+' · '+t.tag)+'</small>':'')+'<h2>'+esc(title(t))+'</h2></div>'+
        (studio?studio.likeMini('tags',t.tag,label(t)):'')+'</header>'+
      '<p class="atlas-drag-hint'+(coach()?' coach':'')+'">'+(canDrag.matches?'<span class="atlas-drag-arrow" aria-hidden="true">←</span>'+say('拖动收藏类别','Drag to save tag')+'<small>'+say('或点 ♡','or tap ♡')+'</small>':say('点 ♡ 加入「我喜欢的」','Tap ♡ to add it to Liked'))+'</p>'+
      ('<dl class="atlas-coords" title="'+esc(say('展馆在地图上的位置','Where the pavilion stands on the map'))+'">'+[pct(t.rate),pct(t.recent)].map((v,i)=>'<div><dt>'+labels[i]+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>')+
      '<div class="atlas-rank-line"><span>'+say('新作数排名 · 较 2018','Release rank vs 2018')+'</span><b data-live="rank">'+timeline.rankText(t)+'</b></div>'+
      action('covers',say('浏览馆内游戏 ↓','See games below ↓'),'class="atlas-to-games"')+
      '<button type="button" class="atlas-find-like" data-plan-tag="'+esc(t.tag)+'">'+say('用此标签做游戏 →','Plan with this tag →')+'</button>'+
      action('block',say('街坊 ','Block ')+t.block.slice(1)+' · '+blockById.get(t.block).count+say(' 座展馆 ↗',' pavilions ↗'),'class="atlas-block-link"')+
      (atlas.sprites[t.id]?'':'<p class="atlas-desc">'+say('建筑待绘，菱形标在真实坐标附近。','Pavilion art pending. The diamond marks its site.')+'</p>')+
      '</div><div class="atlas-detail-rel"><h3 class="atlas-relation-title">'+say('关联标签','Related tags')+action('network',say('查看沿街路线 ↗','Fit street routes ↗'))+'</h3>'+
      chartHelp(say('点白线或关联标签看共有游戏。','Select a white line or tag to see shared games.'),
        '<p>'+say('白线连接经常一起出现的标签。排名按共有游戏数除以至少带有其中一个标签的游戏数计算。','White lines link tags that often appear together. They rank by the share of games with either tag that carry both.')+'</p>')+
      '<div class="atlas-relations">'+t.links.map(([id],index)=>'<div><button class="'+(intersect===id?'picked':'')+'" data-related="'+id+'"><span><b class="atlas-route-number">'+String(index+1)+'</b>'+esc(label(byId.get(id)))+'</span></button>'+action('visit','↗','data-to="'+id+'" aria-label="'+esc(say('定位 ','Locate ')+byId.get(id).tag)+'"')+'</div>').join('')+'</div>'+
      '</div></div><section class="atlas-rankchart"></section>';
    // The open tag and every tag its white lines reach, ranked by the year's releases; the open tag's row is dark.
    chart=rankChart(panel.querySelector('.atlas-rankchart'),{items:[t,...t.links.map(([id])=>byId.get(id))],chosen:t.id,annual,success:successRank(),say,label,
      heading:chartName('related',say),note:say('深色一行是选中的标签。','The dark row is the open tag. ')});
    chart.update(timeline.position());
    placeShelf();library();studio?.selection();hoverStatus(null);
  }
  // one game's values for the tile metrics: reviews and rating from the atlas's own rows, the rest from the per-game table
  function tileGame(i){
    const r=rows[i],c=r[6]??0,ow=r[8]??null;
    return {rv:r[3],p:r[3]?r[4]/r[3]:null,c,h:r[7]??null,ow,g:ow==null?null:ow*c};
  }

  function placeShelf(){if(panel.lastElementChild!==shelf)panel.appendChild(shelf);}   // after the details just written
  function shelfOn(on){
    shelf.hidden=!on;root.classList.toggle('shelf-open',on);if(!on){shelf.replaceChildren();shelfKey=null;}
    if(on)placeShelf();
  }
  function shelfHead(tile,rel){
    return '<header class="atlas-shelf-head"><h3>'+say('馆内游戏 · 全部年份','Games · All years')+'<small>'+say('点封面看详情 · ♡ 收藏','Open a cover · ♡ to save')+'</small></h3>'+
      (rel?'<button class="atlas-inter" data-do="unrel" title="'+esc(say('只看两座展馆共有的游戏，点击取消','Only games both pavilions hold; select to clear'))+'">∩ '+esc(title(byId.get(rel)))+' ×</button>':'')+
      '<div class="atlas-tiles" role="group" aria-label="'+say('方块大小','Tile size')+'" title="'+esc(say('面积越大，'+tile[1]()+'越高（已压缩，小游戏也看得见）','Bigger tiles mean higher '+tile[1]().toLowerCase()+' (compressed, so small games stay visible)'))+'"><span>'+say('方块大小','Tile size')+'</span>'+
        TILES.map(([k,label])=>'<button type="button" data-tile="'+k+'" class="'+(k===metric?'on':'')+'" aria-pressed="'+(k===metric)+'">'+label()+'</button>').join('')+'</div></header>';
  }
  async function library(){
    const token=++shelfEpoch,id=selected,rel=intersect;if(!id)return;
    const tile=TILES.find(m=>m[0]===metric)||TILES[0],key=id+'|'+(rel||''),drag=canDrag.matches?say('⠿ 拖到收藏','⠿ Drag to Liked'):'';
    const box=shelfKey===key&&shelf.querySelector('.atlas-covers');
    const head=shelf.querySelector('.atlas-shelf-head');
    if(box&&head)head.outerHTML=shelfHead(tile,rel);   // same pavilion: keep the tiles, so a new metric slides them into place
    else{shelfKey=null;shelf.innerHTML=shelfHead(tile,rel)+'<p class="atlas-key atlas-shelf-wait">'+say('加载游戏…','Loading games…')+'</p>';}
    try{
      const [,all,other]=await Promise.all([getGames(),group(id),rel?group(rel):null]);
      if(token!==shelfEpoch||!active||selected!==id)return;
      if(shelfKey!==key){
        const membership=other&&new Set(other);
        shelfPick=(membership?all.filter(i=>membership.has(i)):all).slice(0,SHELF_MAX);   // groups arrive ranked by reviews
        shelfKey=key;shelf.querySelector('.atlas-shelf-wait')?.remove();
        if(!shelfPick.length){shelf.insertAdjacentHTML('beforeend','<p class="atlas-key">'+say('两座展馆没有共同的游戏。','These two pavilions share no games.')+'</p>');return;}
        shelf.insertAdjacentHTML('beforeend','<div class="atlas-covers enter" role="list">'+shelfPick.map((i,k)=>{
          const r=rows[i],name=esc(r[1]);
          return '<div class="atlas-tile" role="listitem" data-i="'+i+'" draggable="true" data-drag-like="games:'+r[0]+'" style="--k:'+Math.min(k,40)+'"><button type="button" data-game="'+i+'" aria-label="'+name+', '+r[2]+'"><img alt="" loading="lazy" draggable="false" src="'+cover(r)+'"><span class="nm">'+name+'<small>'+r[2]+'</small></span></button>'+
            (drag?'<span class="atlas-drag-pill" aria-hidden="true">'+drag+'</span>':'')+(studio?studio.likeMini('games',r[0],r[1]):'')+'</div>';
        }).join('')+'</div>');
        const fresh=shelf.querySelector('.atlas-covers');shelfFit.disconnect();shelfFit.observe(fresh);
        setTimeout(()=>fresh.classList.remove('enter'),900);
      }
      shelfSize=new Map(shelfPick.map(i=>[i,tile[2](tileGame(i))]));
      shelf.querySelectorAll('.atlas-drag-pill').forEach(n=>{n.textContent=drag;});   // kept tiles follow a language switch
      layoutShelf();
    }catch(e){if(token===shelfEpoch){shelfKey=null;shelf.innerHTML=shelfHead(tile,rel)+action('retry-games',say('重新加载游戏','Retry loading games'));}}
  }
  function layoutShelf(){
    const box=shelf.querySelector('.atlas-covers');if(!box||!shelfPick.length||shelf.hidden)return;
    const W=box.clientWidth,H=box.clientHeight;if(!W||!H)return;
    let list=[...shelfPick].sort((a,b)=>shelfSize.get(b)-shelfSize.get(a)||rows[a][0]-rows[b][0]);
    // drop the smallest share until every cover left keeps a recognisable size
    while(list.length>6){const total=list.reduce((v,i)=>v+shelfSize.get(i),0);if(shelfSize.get(list.at(-1))/total*W*H>=MIN_AREA)break;list.pop();}
    const rects=squarify(list.map(i=>shelfSize.get(i)),W/ASPECT,H),at=new Map(list.map((i,k)=>[i,rects[k]])),gap=2;
    box.classList.toggle('has',game!==null);
    for(const n of box.children){
      const r=at.get(+n.dataset.i);n.classList.toggle('gone',!r);if(!r)continue;
      const w=r.w*ASPECT-gap,h=r.h-gap;
      n.style.cssText+=';left:'+r.x*ASPECT+'px;top:'+r.y+'px;width:'+w+'px;height:'+h+'px';
      n.classList.toggle('small',w<=120||h<=50);n.classList.toggle('tiny',w<64||h<30);n.classList.toggle('sel',game===+n.dataset.i);
    }
  }
  function gamePanel(i){
    if(!rows?.[i])return;epoch++;game=i;offGame=null;root.dataset.view='game';
    shelf.querySelectorAll('.atlas-tile').forEach(t=>t.classList.toggle('sel',+t.dataset.i===i));shelf.querySelector('.atlas-covers')?.classList.add('has');
    const r=rows[i];panel.innerHTML=action('back-tag',say('← 返回类别','← Back to tag'),'class="atlas-back"')+'<div class="atlas-game-cols"><img class="atlas-game-hero" src="'+cover(r)+'" alt="" draggable="true" data-drag-like="games:'+r[0]+'"><div><h2>'+esc(r[1])+'</h2><p class="atlas-game-year">'+r[2]+say(' 年发行',' release')+(selected?' · '+esc(lang==='zh'?byId.get(selected).name:byId.get(selected).tag):'')+'</p>'+
      (studio?studio.likeButton('games',r[0]):'')+' <button type="button" class="atlas-find-like" data-find-like="'+r[0]+'">'+say('找类似的游戏 →','Find similar games →')+'</button><p><a class="atlas-store" target="_blank" rel="noopener" href="https://store.steampowered.com/app/'+r[0]+'/">'+say('在 Steam 查看 ↗','View on Steam ↗')+'</a></p></div></div>';
    placeShelf();panel.scrollTop=0;studio?.selection();hoverStatus(null);
  }
  // a game the map leaves out: why, the pavilions its tags lead to, and the ways on (like it, find games like it)
  function offPanel(k){
    const g=offRows?.[k];if(!g)return;
    const [appid,name,year,,pavilions]=g,places=pavilions.filter(id=>byId.has(id));
    peekBlock(null);shelfOn(false);epoch++;selected=null;intersect=null;game=null;offGame=k;district=false;activeBlock=null;root.dataset.view='game';
    view?.select(null);blockControl();roadChoice([]);setHash();
    const why=say('它的标签在地图上都没有展馆，所以不在任何展馆里。这类条目多是软件、工具，或只带少见标签的游戏。','None of its tags has a pavilion on the map, so no pavilion holds it. Most such entries are software, tools or games with only rare tags.');
    panel.innerHTML=action('home',say('← 全城','← All tags'),'class="atlas-back"')+
      '<img class="atlas-game-hero" src="https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/'+appid+'/header.jpg" alt=""><h2>'+esc(name)+'</h2>'+
      '<p class="atlas-game-year">'+year+say(' 年发行 · 不在地图上',' release · not on the map')+'</p><p class="atlas-off-note">'+why+'</p>'+
      (places.length?'<h3 class="atlas-relation-title">'+say('它的标签所在的展馆','Where its tags stand')+'</h3><p class="atlas-key">'+say('这些展馆里有同类的游戏。','These pavilions hold games like it.')+'</p>'+
        '<div class="atlas-list">'+places.map(id=>'<button data-tag="'+id+'">'+namePair(byId.get(id))+'</button>').join('')+'</div>':'')+
      '<div class="atlas-off-actions">'+(studio?studio.likeButton('games',appid):'')+'<button type="button" class="atlas-find-like" data-find-like="'+appid+'">'+say('找类似的游戏 →','Find games like it →')+'</button></div>'+
      '<p><a class="atlas-store" target="_blank" rel="noopener" href="https://store.steampowered.com/app/'+appid+'/">'+say('在 Steam 查看 ↗','View on Steam ↗')+'</a></p>';
    studio?.selection();hoverStatus(null);
  }
  async function openOffmap(appid){try{await getOffmap();}catch(e){return;}const k=offRows.findIndex(r=>r[0]===appid);if(k>=0&&active){closeSearch();offPanel(k);}}
  async function suggest(){
    const v=q.value.trim().toLowerCase();results.innerHTML='';if(!v||!atlas)return;
    const found=atlas.tags.filter(t=>(t.name+' '+(t.tagZh||'')+' '+t.tag+' '+t.id).toLowerCase().includes(v)).slice(0,7);
    const tagsHtml=found.map(t=>'<button data-tag="'+t.id+'"><span>'+esc(title(t))+'</span><small>'+esc(lang==='zh'?t.tag:t.id)+'</small></button>').join('');
    results.innerHTML=tagsHtml; if(v.length<2 && found.length)return;
    try{await Promise.all([getGames(),getOffmap().catch(()=>null)]);}catch(e){return;} if(q.value.trim().toLowerCase()!==v||!active)return;
    // Games on the map and the few it leaves out (no tag with a pavilion, mostly software) are ranked together, so a
    // search for one of those still finds it and says why it has no pavilion, instead of nothing or a near-namesake.
    const f=fold(v),hits=[];
    if(f){
      mapFold||=rows.map(r=>fold(r[1]));
      mapFold.forEach((s,i)=>{if(s.includes(f))hits.push([s===f,rows[i][3],i,false]);});
      if(offRows){offFold||=offRows.map(r=>fold(r[1]));offFold.forEach((s,k)=>{if(s.includes(f))hits.push([s===f,offRows[k][3],k,true]);});}
      hits.sort((a,b)=>(b[0]-a[0])||(b[1]-a[1]));   // the exact title first, then the best known
    }
    const gamesHtml=hits.slice(0,5).map(([,,i,off])=>off
      ?'<button class="atlas-off" data-offmap="'+i+'"><span>'+esc(offRows[i][1])+'</span><small>'+offRows[i][2]+say(' · 不在地图上',' · not on the map')+'</small></button>'
      :'<button data-found="'+i+'"><span>'+esc(rows[i][1])+'</span><small>'+say('游戏','Game')+' · '+rows[i][2]+'</small></button>').join('');
    results.innerHTML=tagsHtml+gamesHtml||'<p>'+say('没有找到。地图收录带标签的 Steam 游戏；可以试试英文原名。','Nothing matches. The map holds tagged Steam games; try the English title.')+'</p>';
  }
  function closeSearch(){q.value='';results.replaceChildren();}
  q.addEventListener('input',suggest);q.addEventListener('focus',suggest);
  q.addEventListener('keydown',e=>{if(e.key==='Enter'){results.querySelector('button')?.click();q.blur();}if(e.key==='Escape'){closeSearch();q.blur();}});
  root.addEventListener('focusout',e=>{if(!e.relatedTarget?.closest('.atlas-search'))results.replaceChildren();});
  // A pavilion row in the panel, including a related tag, lights its building on the map.
  const pavilionRow='[data-tag],[data-related]';
  root.addEventListener('pointerover',e=>{const row=e.target.closest(pavilionRow);if(row)view?.hover(row.dataset.tag||row.dataset.related);});
  root.addEventListener('pointerout',e=>{if(e.target.closest(pavilionRow)&&!e.relatedTarget?.closest?.(pavilionRow))view?.hover(null);});
  root.addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.hidden=true;},true);
  root.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b){
      if(!e.target.closest('.atlas-search'))results.replaceChildren();return;
    }
    if(b.dataset.tag){closeSearch();showTag(b.dataset.tag);return;}
    if(b.dataset.trace){trace(b.dataset.trace);return;}
    if(b.dataset.related){intersect=intersect===b.dataset.related?null:b.dataset.related;page=0;setHash();tagPanel();return;}
    if(b.dataset.found){const i=+b.dataset.found;closeSearch();showTag(rows[i][5]);gamePanel(i);return;}
    if(b.dataset.offmap){closeSearch();offPanel(+b.dataset.offmap);return;}
    if(b.dataset.planTag){studio?.open({view:'lane',combo:[b.dataset.planTag]});return;}
    if(b.dataset.findLike){studio?.open({view:'player',seedAppids:[b.dataset.findLike],ptags:[]});return;}
    if(b.hasAttribute('data-game')){gamePanel(+b.dataset.game);return;}
    if(b.dataset.like){studio?.toggleLike(b.dataset.like);return;}
    if(b.dataset.tile){metric=b.dataset.tile;library();return;}
    switch(b.dataset.do){
      case 'clear-block':clearBlock();break;
      case 'motion':motionLabel(view?.toggleMotion()??false);break;
      case 'dismiss-choices':roadChoice([]);canvas.focus();break;
      case 'exit': onExit();break;
      case 'language': document.querySelector('#lang [data-lang="'+(lang==='zh'?'en':'zh')+'"]').click();break;
      case 'home': if(view){overview();view.reset();}break;
      case 'dense':showDense();break;
      case 'covers':shelf.scrollIntoView({block:'start'});shelf.querySelector('[data-game]')?.focus({preventScroll:true});break;
      case 'block':{const blk=b.dataset.block||byId.get(selected).block;showDense(atlas.tags.filter(t=>t.block===blk),blk);break;}
      case 'plus':view?.magnify(1.5);break;
      case 'minus':view?.magnify(1/1.5);break;
      case 'back-tag': game=null;root.dataset.view='tag';tagPanel();break;
      case 'visit':showTag(b.dataset.to);break;
      case 'network':view.fitRoutes();break;
      case 'unrel':intersect=null;page=0;setHash();tagPanel();break;
      case 'retry-games':library();break;
      case 'retry':enter();break;
    }
  });
  document.addEventListener('keydown',e=>{if(active&&e.key==='Escape' && e.target!==q && !studio?.isOpen() && !e.target.closest?.('#likeSide,#cityTop')){if(!el('.atlas-route-choices').hidden){roadChoice([]);canvas.focus();}else if(activeBlock){clearBlock();}else if(game!==null){game=null;root.dataset.view='tag';tagPanel();}else if(selected){clearBlock();}else if(view){overview();view.reset();}}});
  async function enter(){
    const params=new URLSearchParams(location.hash.split('?')[1]||'');
    active=true;root.hidden=false;document.body.classList.add('tag-mode');chrome();note(say('展开地图…','Unfolding the map…'));
    try{
      catalogRequest ||= Promise.all([read('atlas.json'),read('navigation.json'),read('annual.json')]);
      const [data,navigation,counts]=await catalogRequest;if(!active)return;
      atlas=data;nav=navigation;
      loadStats();   // small (16 KB): the hover card's figures, ready before the first hover
      if(!view){
        annual={...counts,ranks:releaseRanks(counts)};
        byId=new Map(atlas.tags.map(t=>[t.id,t]));blockById=new Map(atlas.terrain.blocks.map(b=>[b.id,b]));major=atlas.majorTags.map(id=>byId.get(id));const ordered=[...atlas.tags].sort((a,b)=>a.rate-b.rate);extrema=[ordered[0],ordered.at(-1)];
        dense=atlas.tags.filter(t=>t.rate>=12.5&&t.rate<15&&t.recent>=60&&t.recent<65);
        studio=createStudio({tags:atlas.tags,onMode,
          openTag:name=>{const t=atlas.tags.find(x=>x.tag===name);if(t)showTag(t.id);},
          openGame:async(appid,name)=>{const t=atlas.tags.find(x=>x.tag===name);if(!t)return;showTag(t.id);try{await getGames();}catch(e){return;}const i=rows.findIndex(r=>r[0]===appid);if(i>=0&&selected===t.id&&active)gamePanel(i);},
          current:()=>({tag:selected?byId.get(selected).tag:null,game:game!==null&&rows?rows[game][0]:offGame!==null&&offRows?offRows[offGame][0]:null}),
          openOffmap,
          tagIcon:name=>{const t=atlas.tags.find(x=>x.tag===name);return t&&atlas.sprites[t.id]?base+'sprites/'+t.id+'.webp':null;},
          gameInfo:appid=>{
            if(!rows){if(!likesWaiting){likesWaiting=true;getGames().then(()=>studio?.refreshLikes()).catch(()=>{}).finally(()=>{likesWaiting=false;});}return undefined;}
            rowByApp||=new Map(rows.map((r,i)=>[r[0],i]));const i=rowByApp.get(appid);if(i==null)return null;
            const r=rows[i];return {n:r[1],y:r[2],src:cover(r),tag:byId.get(r[5])?.tag||null};
          },
          restoreHash:()=>setHash(),onStudio:open=>{if(!view)return;timeline?.setActive(!open&&active);if(open)view.stop();else if(active){view.start();canvas.focus({preventScroll:true});}}});
        view=createMapView(canvas,atlas,nav,annual,{onMotion:motionLabel,onClearBlock:clearBlock,onDeselect:clearBlock,onChoices:roadChoice,isZh:()=>lang==='zh',onTag:showTag,onHover:hoverStatus,onPoint:hoverCard,onBlockHover:peekBlock,onBlock:id=>showDense(atlas.tags.filter(t=>t.block===id),id),onCluster:ids=>showDense(ids.map(id=>byId.get(id))),onLink:trace,onZoom:z=>{el('.atlas-zoom-level').textContent=z.toFixed(1)+'×';}});
        timeline=createTimeline(el('.atlas-years'),annual,view,say,label,()=>{
          if(!timeline)return;
          if(cardTag)live(card,cardTag);
          if(selected&&root.dataset.view==='tag')live(panel,byId.get(selected));
          if(chart?.connected)chart.update(timeline.position());
        });
      }
      chartControl();
      const studioHash=location.hash.startsWith('#map/studio/')?location.hash:null;
      timeline.setActive(!studioHash&&!document.getElementById('tour').open);
      if(!studioHash&&studio.isOpen())studio.close(true);
      if(!studio.isOpen())view.start();
      view.opening();studio.sync();   // Stroll opens close in (2.9×); Fit and Escape still show the whole city
      if(studioHash){studio.route(studioHash);overview();}
      else if(byId.has(params.get('tag')))showTag(params.get('tag'),true,params.get('with'));
      else if(params.get('area')==='dense')showDense();
      else if(blockById.has(params.get('area')))showDense(atlas.tags.filter(t=>t.block===params.get('area')),params.get('area'));
      else {
        const nearby=[...new Set((params.get('area')||'').split(','))].map(id=>byId.get(id)).filter(Boolean);
        if(nearby.length>1)showDense(nearby);else overview();
      }
    }catch(e){catalogRequest=null;note(say('地图数据暂时无法读取。','The atlas data could not be loaded.'));panel.insertAdjacentHTML('beforeend',action('retry',say('重试','Retry')));console.error(e);}
  }
  function stop(){peekBlock(null);active=false;timeline?.setActive(false);studio?.hide();epoch++;view?.stop();root.hidden=true;closeSearch();document.body.classList.remove('tag-mode');}
  function relang(){if(!active)return;chrome();studio?.relang();if(!view){note(status);return;}if(offGame!==null)offPanel(offGame);else if(game!==null){gamePanel(game);library();}else if(selected)tagPanel();else if(district)showDense(district,activeBlock);else overview();view.request();if(q.value)suggest();}
  function mode(m){
    if(!active)return;
    if(studio){studio.setMode(m);return;}
    // The user may change destinations while the first map data is in flight.
    history.replaceState(null,'',m==='map'?'#map':m==='player'?'#map/studio/player':'#map/studio/lane');
  }
  // The explanation previews real selections. Closing it returns to the
  // visitor's original pavilion, filter, scroll position and camera.
  function beginGuide(explain,scene){
    if(!view||!active)return;
    if(scene!=='map')return studio?.beginGuide(explain,scene);
    if(studio?.isOpen())return;
    const saved={selected,intersect,game,offGame,district,activeBlock,scroll:panel.scrollTop,camera:view.camera()};
    const sample=(explain&&byId.get(selected))||atlas.tags.find(t=>t.tag==='Farming Sim');
    const block=id=>showDense(atlas.tags.filter(t=>t.block===id),id);
    closeSearch();peekBlock(null);el('.atlas-glossary').open=false;card.hidden=true;cardTag=null;
    root.classList.add('guiding');
    return {
      prepare(step){
        if(step==='overview'){overview();view.opening();}
        if(step==='block'&&!activeBlock)block(sample.block);
        if(['tag','links','covers','game'].includes(step)){
          if(!selected||(game!==null&&step!=='game')){
            const tag=selected||byId.get(panel.querySelector('.atlas-rankchart [data-tag],.atlas-list [data-tag]')?.dataset.tag)?.id||sample.id;
            showTag(step==='links'?sample.id:tag,true,intersect);
          }
          if(step==='links')view.fitRoutes();
          if(step==='covers'&&!intersect&&byId.get(selected)?.links.length)trace(byId.get(selected).links[0][0]);
          if(step==='game'&&game===null&&shelfPick.length&&shelfKey)gamePanel(shelfPick[0]);
        }
      },
      finish(restore){
        root.classList.remove('guiding');
        if(!restore||!active||studio?.isOpen())return;
        if(saved.selected){
          showTag(saved.selected,false,saved.intersect);
          if(saved.game!==null)gamePanel(saved.game);
        }else if(saved.offGame!==null)offPanel(saved.offGame);
        else if(saved.district)showDense(saved.district,saved.activeBlock);
        else overview();
        view.restoreCamera(saved.camera);panel.scrollTop=saved.scroll;
      }
    };
  }
  function pauseForGuide(paused){
    if(active&&!studio?.isOpen())timeline?.setActive(!paused);
  }
  return {enter,stop,relang,mode,beginGuide,pauseForGuide};
}

