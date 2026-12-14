import {chartHelp} from './chart-ui.js?v=2';
// A side chart for a group of tags (a block, or an open tag with its white-line neighbours) that the timeline drives.
// Two rank axes over all tags frame the group's rows: release rank on the left, for the year shown, and success rank
// on the right, by the 2018–2024 share reaching 500 reviews (the map's horizontal axis). The rows keep the group in
// release order with the year's releases as bars. Between years each row slides from one year's place to the next, so
// swaps play out as the timeline moves; the right axis stays put, so its links re-route as the rows move. The chart is
// read for opportunity: a tag linked low on the left and high on the right (a steep climb) has few new rivals and
// often succeeds.
import {annualValue,annualText} from './tag-time.js?v=labels-70';

const PAD=9;
// Whether the reading notes under the chart's tip are open; it carries over as the panel changes.
let notesOpen=false;
// Each row is tinted by its slope, release rank minus success rank: pale blue as it climbs (few new games, high
// success, leaning blue ocean), pale red as it falls (crowded, low success, leaning red ocean), clear near level. The
// hues follow Plan's blue / red ocean badges; the tint deepens with the gap up to half the ranks and is only a rough
// reading, not Plan's peer-group ocean call.
const PAPER=[248,240,221],BLUE=[208,228,237],RED=[244,212,197];
function tint(gap,total){
  const k=Math.max(-1,Math.min(1,gap/(total/2))),end=k>0?BLUE:RED;
  return 'rgb('+PAPER.map((c,i)=>Math.round(c+(end[i]-c)*Math.abs(k))).join(',')+')';
}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);

export function rankChart(box,{items,chosen=null,annual,success,say,label,heading,note=''}){
  const total=Object.keys(annual.ranks).length,years=annual.years,last=years.length-1;
  // A narrow panel puts the ranks and bar under the name; a wide one keeps each tag on one line. A tight one also
  // slims the two axes and leaves the release count to the row's tooltip.
  const width=box.clientWidth,narrow=width<380,tight=width<270,ROW=narrow?36:26,height=Math.max(items.length,6)*ROW;
  const STRIP=tight?36:50,LEFT=STRIP-(tight?14:24),RIGHT=tight?14:24;
  const peak=Math.max(1,...items.flatMap(t=>annual.releases[t.id]));
  const y=rank=>PAD+(rank-1)/Math.max(1,total-1)*(height-2*PAD);
  // Each year's order within the group: release rank, then more releases, then name.
  const orders=years.map((_,k)=>new Map([...items].sort((a,b)=>annual.ranks[a.id][k]-annual.ranks[b.id][k]||
    annual.releases[b.id][k]-annual.releases[a.id][k]||label(a).localeCompare(label(b))).map((t,i)=>[t.id,i])));
  const ticks=[...new Set([1,100,200,total])].filter(r=>r<=total);
  const drawn=[...items].sort((a,b)=>(a.id===chosen)-(b.id===chosen));   // the open tag paints last, on top
  const mark=t=>t.id===chosen?' class="chosen"':'';
  const axis=(x,side)=>'<line class="rc-axis" x1="'+x+'" x2="'+x+'" y1="'+PAD+'" y2="'+(height-PAD)+'"/>'+
    ticks.map(r=>'<line class="rc-axis" x1="'+x+'" x2="'+(x+3*side)+'" y1="'+y(r)+'" y2="'+y(r)+'"/><text x="'+(x+5*side)+'" y="'+(y(r)+3)+'">#'+r+'</text>').join('');
  box.classList.toggle('narrow',narrow);box.classList.toggle('tight',tight);
  box.style.setProperty('--row',ROW+'px');box.style.setProperty('--strip',STRIP+'px');
  box.innerHTML='<h3>'+heading+'<span class="rc-year"></span></h3>'+
    chartHelp(say('向右上升，表示成功率排名高于新作数排名。','A rising line means success outranks release count.'),
      '<p>'+note+say('左轴是当年新作数在 '+total+' 个标签中的排名，右轴按达到 500 条评价的游戏比例排名。条长表示当年新作数。','The left axis ranks annual releases across '+total+' tags. The right ranks the share reaching 500 reviews. Bars show annual releases.')+'</p>'+
      '<p>'+say('向右上升的行偏蓝，下降的偏红。名次差越大，颜色越深，到 '+Math.round(total/2)+' 名封顶。播放时左轴排名变化，右轴固定。「做游戏」里的蓝海和红海按同类标签另行比较。','Rising rows are blue and falling rows red. Larger gaps deepen the tint up to '+Math.round(total/2)+' places. Only the left ranks change during playback. Plan compares tags within a category to judge blue and red oceans.')+'</p>', 'rc-notes')+
    '<div class="rc-head" aria-hidden="true"><span class="rc-cap">'+say('新作数名次','Release rank')+'</span><span class="rc-cols"><span></span><span>'+say('标签','Tag')+'</span>'+
      '<span class="rc-c-bar">'+say('当年新作','Releases')+'</span><span></span></span><span class="rc-cap">'+say('成功率名次','Success rank')+'</span></div>'+
    '<div class="rc-body" style="height:'+height+'px">'+
      '<svg class="rc-strip" width="'+STRIP+'" height="'+height+'" aria-hidden="true">'+axis(LEFT,-1)+
        drawn.map(t=>'<path data-id="'+t.id+'"'+mark(t)+'/>').join('')+
        drawn.map(t=>'<circle data-id="'+t.id+'" cx="'+LEFT+'" r="'+(t.id===chosen?5.5:3.8)+'"'+mark(t)+'/>').join('')+'</svg>'+
      '<svg class="rc-strip rc-right" width="'+STRIP+'" height="'+height+'" aria-hidden="true">'+axis(RIGHT,1)+
        drawn.map(t=>'<path data-id="'+t.id+'"'+mark(t)+'/>').join('')+
        drawn.map(t=>'<circle data-id="'+t.id+'" cx="'+RIGHT+'" cy="'+y(success.get(t.id)).toFixed(1)+'" r="'+(t.id===chosen?5.5:3.8)+'"'+mark(t)+'/>').join('')+'</svg>'+
      '<ol class="rc-rows">'+items.map(t=>{
        const own=t.id===chosen,tag=own?'div':'button';
        return '<li data-id="'+t.id+'"><'+tag+' class="rc-item'+(own?' chosen" aria-current="true"':'" type="button" data-tag="'+t.id+'"')+'>'+
          '<strong class="rc-rank"></strong><span class="rc-name">'+esc(label(t))+'</span><span class="rc-bar"><i></i><em></em></span>'+
          '<strong class="rc-success">#'+success.get(t.id)+'</strong></'+tag+'></li>';
      }).join('')+'</ol></div>';
  box.querySelector('.rc-notes details').open=notesOpen;
  box.querySelector('.rc-notes details').addEventListener('toggle',e=>{notesOpen=e.target.open;});
  const year=box.querySelector('.rc-year'),[left,right]=box.querySelectorAll('.rc-strip');
  const parts=new Map(items.map(t=>{
    const li=box.querySelector('li[data-id="'+t.id+'"]'),pick=(svg,kind)=>svg.querySelector(kind+'[data-id="'+t.id+'"]');
    return [t.id,{li,item:li.firstChild,bar:li.querySelector('.rc-bar'),count:li.querySelector('em'),rank:li.querySelector('.rc-rank'),
      dot:pick(left,'circle'),link:pick(left,'path'),dotRight:pick(right,'circle'),linkRight:pick(right,'path'),name:label(t),best:y(success.get(t.id))}];
  }));
  const write=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
  function update(position){
    const low=Math.floor(position),high=Math.min(last,low+1),fraction=position-low,exact=Number.isInteger(position);
    write(year,exact?String(years[position]):years[low]+'–'+years[high]);
    const shown=new Map(items.map(t=>[t.id,Math.round(annualValue(annual.ranks[t.id],position))]));
    for(const t of items){
      const p=parts.get(t.id),rank=annualValue(annual.ranks[t.id],position),count=annualValue(annual.releases[t.id],position);
      const top=(orders[low].get(t.id)*(1-fraction)+orders[high].get(t.id)*fraction)*ROW,cy=y(rank),ry=(top+ROW/2).toFixed(1);
      const place=1+items.filter(o=>shown.get(o.id)<shown.get(t.id)).length,overall=(exact?'':'≈')+'#'+shown.get(t.id),releases=annualText(annual.releases[t.id],position);
      p.li.style.transform='translateY('+top.toFixed(1)+'px)';
      write(p.count,releases);write(p.rank,overall);
      const shade=tint(shown.get(t.id)-success.get(t.id),total);
      if(p.shade!==shade){p.shade=shade;p.item.style.setProperty('--tint',shade);}
      p.bar.style.setProperty('--k',(count/peak).toFixed(4));
      p.dot.setAttribute('cy',cy.toFixed(1));
      p.link.setAttribute('d','M'+LEFT+' '+cy.toFixed(1)+'C'+(LEFT+16)+' '+cy.toFixed(1)+' '+(STRIP-12)+' '+ry+' '+STRIP+' '+ry);
      p.linkRight.setAttribute('d','M0 '+ry+'C12 '+ry+' '+(RIGHT-16)+' '+p.best.toFixed(1)+' '+RIGHT+' '+p.best.toFixed(1));
      if(exact)p.item.title=p.name+say('：'+years[position]+' 年 '+releases+' 款新作，新作数名次第 '+shown.get(t.id)+'，组内第 '+place+'，成功率 '+t.rate.toFixed(1)+'%，名次第 '+success.get(t.id),
        ': '+releases+' releases in '+years[position]+', release rank '+overall+', '+place+' in the group, '+t.rate.toFixed(1)+'% success, rank #'+success.get(t.id));
    }
  }
  // A row under the pointer or keyboard focus, or its building under the pointer on the map, lights its row and its
  // dots and links on both rank axes and fades the rest. The lit marks move to the top of their axis; letting go puts
  // the open tag's marks back on top.
  let pointed=null;
  function point(id){
    id=parts.has(id)?id:null;
    if(id===pointed)return;
    pointed=id;box.classList.toggle('pointing',!!id);
    for(const [key,p] of parts){const on=key===id;for(const n of [p.li,p.dot,p.link,p.dotRight,p.linkRight])n.classList.toggle('pointed',on);}
    const top=parts.get(id??chosen);
    if(top)for(const n of [top.link,top.dot,top.linkRight,top.dotRight])n.parentNode.appendChild(n);
  }
  const rows=box.querySelector('.rc-rows');
  rows.addEventListener('pointerover',e=>point(e.target.closest('li')?.dataset.id));
  rows.addEventListener('pointerleave',()=>point(null));
  rows.addEventListener('focusin',e=>point(e.target.closest('li')?.dataset.id));
  rows.addEventListener('focusout',()=>point(null));
  return {update,point,get connected(){return box.isConnected;}};
}
