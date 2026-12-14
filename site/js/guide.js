import { lang } from './draw.js';

import { walkThrough } from './walkthrough.js?v=59';

const guidedScenes = ['map', 'dev', 'player'];

export function createGuide(currentScene, atlas) {
  const dialog = document.getElementById('tour');
  const start = document.getElementById('startGuide');
  const help = document.getElementById('showGuide');
  const text = (zh, en) => lang === 'zh' ? zh : en;

  // The goal list is informational. The other guides highlight the live controls.
  function display(html, page) {
    dialog.dataset.page = page;
    dialog.innerHTML = `<div class="tour-page">
      <button type="button" class="tour-close" aria-label="${text('关闭引导', 'Close guide')}">×</button>
      ${html}</div>`;
    if (!dialog.open) {
      dialog.showModal();
      atlas.pauseForGuide(true);
    }
    dialog.querySelector('.tour-close').focus({ preventScroll: true });
    dialog.scrollTop = 0;
  }

  function showMenu(){
    const scene=currentScene();
    if(!guidedScenes.includes(scene))return showOverview();
    const [label,practice,visual]={
      map:[text('02　标签地图','02　Tag map'),
        text('逛街坊、点建筑、筛选游戏和收藏。','Open a block, select a tag, filter games and save favorites.'),
        text('逐处读懂坐标轴、街坊、白线、建筑大小和时间轴。','Read the axes, blocks, white links, building sizes and the timeline.')],
      dev:[text('03　做游戏','03　Plan a game'),
        text('从标签机会环选起点，在散点图上再加一个标签，比较成功率和样本量。','Start on the tag opportunity ring. Add one more tag on the scatter plot and compare success rates and sample sizes.'),
        text('读懂大盘倍数、标签散点、趋势和方案的估计区间。','Read market ratios, tag combinations, trends and plan estimates.')],
      player:[text('03　找游戏','03　Find a game'),
        text('选择参考游戏、调整偏好，打开推荐理由并收藏。','Pick favorites, adjust preferences, compare a recommendation and save it.'),
        text('读懂推荐卡片、偏好得分和两款游戏的对比图。','Read recommendation cards, preference scores and comparison charts.')],
    }[scene];
    const item=(page,icon,name,copy)=>`<button type="button" data-page="${page}"><img src="data/tag-atlas/sprites/${icon}.webp" alt=""><span><strong>${name}</strong><span>${copy}</span></span><b aria-hidden="true">→</b></button>`;
    display(`<header><span class="tour-label">${label}</span>
      <h2 id="tourHeading">${text('想了解什么？','How can we help?')}</h2></header>
      <div class="tour-menu">
      ${item('overview','B052',text('目标引导','Goal guide'),text('预览做游戏和找游戏两条路线，留在当前页面。','Preview the steps to plan or find a game without leaving this page.'))}
      ${item('practice','B104',text('操作引导','Hands-on guide'),practice)}
      ${item('visual','B019',text('可视化图解','Visual guide'),visual)}
      </div>`,'menu');
  }
  function showOverview() {
    const scene = currentScene();
    const goals = [
      ['dev', 'B104', text('做游戏', 'Plan a game'),
        text('计划一款游戏，比较发行方案', 'Plan a game and compare launch options'),
        text('了解同类游戏的表现，看看不同标签组合、价格和语言支持对应的历史结果。', 'See how similar games performed across tag combinations, prices and language options.'),
        [
          text('在「标签地图」找感兴趣的玩法，用 ♡ 收藏标签和对标游戏。', 'Explore the Tag Map and save promising tags and games with ♡.'),
          text('在「做游戏」选核心标签，设定成功标准。试着再加一个标签，比较样本量和相对大盘的成功率。', 'In Plan, choose a core tag and define success. Add a second tag to compare sample sizes and success relative to the market.'),
          text('为方案 A、B 分别设置价格和语言数，结合 95% 区间和同类作品判断差异。', 'Set a price and language count for Plans A and B. Compare the 95% intervals and check similar games.'),
        ]],
      ['player', 'B137', text('找游戏', 'Find a game'),
        text('从喜欢的游戏找到下一款', 'Find your next favorite'),
        text('获得最多六款推荐，逐项比较玩法、口碑和价格，挑出想玩的游戏。', 'Get up to six picks and compare gameplay, ratings and price to make a shortlist.'),
        [
          text('在「标签地图」浏览游戏，点 ♡ 保存喜欢的作品，或直接在「找游戏」里搜索。', 'Save favorites on the Tag Map with ♡ or search directly in Find.'),
          text('选最多五款游戏作参考。可用标签限定类型，再勾选在意的偏好。', 'Choose up to five games. Narrow the search with tags and choose what matters to you.'),
          text('打开推荐卡片看推荐理由，与参考游戏对比，再收藏想玩的作品。', 'Open a pick to see why it fits, compare it with your favorites and save it with ♡.'),
        ]],
    ];
    if (scene === 'player') goals.reverse();
    const items = goals.map(([id, sprite, where, title, result, steps], i) =>
      `<details name="city-goals" data-goal="${id}"${i === 0 ? ' open' : ''}>
        <summary><img src="data/tag-atlas/sprites/${sprite}.webp" alt="">
          <span><span class="tour-label">${where}</span><strong>${title}</strong></span>
        </summary>
        <div class="goal-body"><p>${result}</p>
          <ol>${steps.map(step => `<li>${step}</li>`).join('')}</ol>
        </div>
      </details>`).join('');
    display(`<span class="tour-label">${text('目标引导','Goal guide')}</span>
      <h2 id="tourHeading">${text('想完成什么？', 'What would you like to do?')}</h2>
      <p>${text('展开目标查看步骤。阅读期间会留在当前页面。', 'Expand a goal to preview its steps without leaving this page.')}</p>
      <div class="goal-list">${items}</div>
      <footer>${guidedScenes.includes(scene) ? `<button type="button" data-page="menu">${text('← 三种引导','← All guides')}</button>` : ''}
        <button type="button" class="tour-resume">${text('继续浏览', 'Continue exploring')}</button></footer>`, 'overview');
    for (const goal of dialog.querySelectorAll('details')) {
      goal.addEventListener('toggle', () => {
        if (!goal.open || !goal.isConnected) return;
        const box = goal.getBoundingClientRect(), viewport = dialog.getBoundingClientRect();
        if (box.top < viewport.top || box.bottom > viewport.bottom) {
          dialog.scrollTop += box.top - viewport.top - 10;
        }
      });
    }
  }
  dialog.addEventListener('close', () => {
    if (!dialog.open) atlas.pauseForGuide(false);
  });
  start.onclick = showOverview;
  help.onclick = showMenu;
  dialog.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button && e.target !== dialog) return;
    if (button?.dataset.page === 'menu') return showMenu();
    if (['practice','visual'].includes(button?.dataset.page)) {
      dialog.close();
      const guide=walkThrough(button.dataset.page,currentScene(),atlas,text,()=>help.focus({preventScroll:true}));
      if(!guide){
        showMenu();
        dialog.querySelector('.tour-menu').insertAdjacentHTML('beforebegin',`<p role="status">${text('数据加载完成后即可开始引导。','Please wait for the data to load and try again.')}</p>`);
      }
      return;
    }
    if (button?.dataset.page === 'overview') return showOverview();
    dialog.close();
  });
  // Keep Escape inside the modal so it doesn't also deselect a pavilion or close the likes drawer.
  window.addEventListener('keydown', e => {
    if (dialog.open && e.key === 'Escape') e.stopImmediatePropagation();
  }, true);
  return () => {
    start.textContent = text('查看目标引导 →', 'Choose a goal →');
    help.innerHTML = `<span aria-hidden="true">?</span> <span>${text('引导', 'Guide')}</span>`;
    help.setAttribute('aria-label', text('引导', 'Guide'));
  };
}
