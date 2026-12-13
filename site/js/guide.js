import { lang } from './draw.js';

export function createGuide(navigate, currentScene) {
  const dialog = document.getElementById('tour');
  const start = document.getElementById('startGuide');
  const help = document.getElementById('showGuide');
  const text = (zh, en) => lang === 'zh' ? zh : en;

  // The title opens the route chooser. The persistent help button explains the current scene.
  function display(html, page) {
    dialog.dataset.page = page;
    dialog.innerHTML = `<div class="tour-page">
      <button type="button" class="tour-close" aria-label="${text('关闭引导', 'Close guide')}">×</button>
      ${html}</div>`;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('.tour-close').focus({ preventScroll: true });
    dialog.scrollTop = 0;
  }

  function showScene() {
    const scene = currentScene();
    const directions = {
      story: [
        text('01　序章', '01　Opening'), text('跟着热气球看城市生长', 'Follow the balloon'),
        [
          [text('滚动时间', 'Move through time'), text('向下滚动，回到 1997 年。继续滚动，看每年发行的游戏盖起新楼。', 'Scroll down to rewind to 1997. Keep scrolling to see each year\'s releases build new towers.')],
          [text('读懂窗户', 'Read the windows'), text('每扇窗代表 10 款游戏。灯亮代表游戏至少有 10 条评价，金色代表评价数排在前 1%。', 'One window represents ten games. Lit windows mark games with at least ten reviews. Gold marks the top 1% by review count.')],
          [text('看看代表作', 'Explore a game'), text('点击楼顶的游戏广告牌看详情，或直接前往天际线看全景。', 'Click a rooftop billboard for game details or skip to the skyline for the full view.')],
        ],
        [['skyline', text('看天际线 →', 'See the skyline →')]],
      ],
      skyline: [
        text('01　天际线', '01　Skyline'), text('在天际线里找一款游戏', 'Find a game in the skyline'),
        [
          [text('按年份看楼群', 'Compare years'), text('每组楼对应一个发行年份，每扇窗代表 10 款游戏。悬停在楼上查看当年的游戏数。', 'Each group of buildings is a release year. Each window represents ten games. Hover over a tower to see the year’s total.')],
          [text('定位游戏', 'Locate a title'), text('在下方搜索框输入游戏名，选中结果，找到它的窗户。', 'Search for a game at the bottom and select a result to locate its window.')],
          [text('看最受关注的游戏', 'Look for gold'), text('点「只看金色的 1%」，突出评价数排在前 1% 的游戏。再点一次恢复。', 'Show only the golden 1% to highlight the most reviewed games. Click again to restore every window.')],
        ],
        [['map', text('进入标签地图 →', 'Explore the map →')]],
      ],
      map: [
        text('02　标签地图', '02　Tag map'), text('从一座建筑开始逛', 'Start with a building'),
        [
          [text('点建筑或街坊', 'Choose a building or block'), text('每座建筑代表一个 Steam 标签。点建筑进馆，或点街坊放大后挑一座。拖动时间轴或点选年份。建筑越大，当年带这个标签的新作越多。≈ 表示年份间的估算值。', 'Each building is a Steam tag. Click one to enter or zoom into a block first. Drag the timeline or pick a year. Bigger buildings mean more releases. ≈ marks estimates between years.')],
          [text('点封面看游戏', 'Open a game'), text('展馆里都是带这个标签的游戏。点击封面看详情，点「返回类别」继续逛。', 'Every game in the pavilion has that tag. Click a cover for details, then choose Back to tag to keep browsing.')],
          [text('点 ♡ 收藏', 'Save with ♡'), text('建筑卡片上的 ♡ 收藏整个游戏类别，封面上的 ♡ 只收藏这款游戏。两者都收进「我喜欢的」。', 'The heart on a building saves its tag. The heart on a cover saves just that game. Both go into Liked.')],
          [text('带着收藏进入下一幕', 'Use your likes'), text('选「做游戏」研究标签组合，或选「找游戏」用喜欢的游戏和标签获取推荐。', 'Choose Plan to explore tag combinations, or Find to get picks based on your games and tags.')],
        ],
        [['dev', text('做游戏 →', 'Plan →')], ['player', text('找游戏 →', 'Find →')]],
      ],
      dev: [
        text('03　做游戏', '03　Plan a game'), text('从标签到发行方案', 'From tags to a launch plan'),
        [
          [text('选标签', 'Pick a tag'), text('搜索标签，或点「我喜欢的」中的标签。点 × 移除标签。点喜欢的游戏可以把它设为对标。', 'Search or click a tag in Liked. Remove tags with ×. Click a liked game to use it as a benchmark.')],
          [text('比较组合', 'Try another tag'), text('试试在「农场模拟」上加「温馨舒适」。看达标率相对大盘的倍数和 95% 区间。1× 代表大盘平均水平。', 'Try adding Cozy to Farming Sim. Check the success ratio and its 95% range. 1× is the market average.')],
          [text('比较方案', 'Compare plans'), text('分别设置各方案的价格和语言数，再比较同类游戏的历史表现。注意样本量和区间。', 'Set prices and language counts for each plan. Compare historical success rates, sample sizes and ranges.')],
        ],
        [['map', text('回地图选标签 →', 'Browse tags →')]],
      ],
      player: [
        text('03　找游戏', '03　Find a game'), text('从喜欢的游戏找下一款', 'Find your next game'),
        [
          [text('选喜欢的游戏', 'Choose favorites'), text('搜索或从「我喜欢的」中选择最多五款游戏。添加标签后，推荐至少匹配其中一个标签。', 'Search or use up to five games from Liked. Add tags to require at least one matching tag.')],
          [text('设置偏好', 'Set preferences'), text('点选玩法、口碑、价格等偏好，下面会自动更新最多六款推荐。', 'Choose gameplay, ratings, price or other preferences. Up to six picks update below.')],
          [text('看推荐理由', 'Compare a pick'), text('点卡片和原来的游戏逐项对比。喜欢就点 ♡，点「返回推荐」再看另一款。', 'Open a card for a side-by-side comparison. Tap ♡ to keep it, then go back to see another pick.')],
        ],
        [['map', text('回地图逛逛 →', 'Back to the map →')]],
      ],
    };
    const [label, title, steps, next] = directions[scene];
    display(`<header><span class="tour-label">${label}</span><h2 id="tourHeading">${title}</h2></header>
      <ol class="tour-steps">${steps.map(([what, how]) => `<li><strong>${what}</strong><p>${how}</p></li>`).join('')}</ol>
      <footer><button type="button" data-page="overview">${text('所有路线', 'All routes')}</button>
        <button type="button" class="tour-resume">${text('继续本幕', 'Stay here')}</button>
        ${next.map(([target, name]) => `<button type="button" data-target="${target}">${name}</button>`).join('')}
      </footer>`, scene);
  }

  function showOverview() {
    const route = (target, sprite, label, title, instructions) =>
      `<button type="button" data-target="${target}">
        <img src="data/tag-atlas/sprites/${sprite}.webp" alt="">
        <span class="tour-label">${label}</span><strong>${title} <span aria-hidden="true">→</span></strong>
        <span class="tour-copy">${instructions}</span></button>`;
    display(`<h2 id="tourHeading">${text('从哪里开始？', 'Where would you like to start?')}</h2>
      <p>${text('按顺序探索蒸汽之城，或直接选择你的目标。', 'Follow the three stages or jump straight to your goal.')}</p>
      <div class="tour-grid">
        ${route('story', 'B052', text('01　序章', '01　Opening'), text('看城市生长', 'Watch Steam grow'),
          text('向下滚动，看 1997 到 2026 年的游戏如何建起整座城。点「天际线」看全景。', 'Scroll through 30 years of games, from 1997 to 2026. Choose Skyline for the full view.'))}
        ${route('map', 'B019', text('02　标签地图', '02　Tag map'), text('逛展馆，选游戏', 'Explore the map'),
          text('拖动平移，滚轮缩放。点建筑打开展馆，再点 ♡ 收藏标签或游戏。', 'Drag to pan and scroll to zoom. Open a building and tap ♡ to save tags or games.'))}
      </div>
      <h3>${text('03　做游戏，还是找游戏？', '03　Plan or find a game')}</h3>
      <div class="tour-grid">
        ${route('dev', 'B104', text('开发者', 'Developers'), text('做游戏', 'Plan a game'),
          text('从「农场模拟」等标签开始，加上「温馨舒适」看成功率和区间，再设置价格和语言数比较方案。', 'Start with a tag like Farming Sim. Add Cozy to see the success rate and range. Compare prices and languages.'))}
        ${route('player', 'B153', text('玩家', 'Players'), text('找游戏', 'Find a game'),
          text('选喜欢的游戏，如 Stardew Valley 和 Hollow Knight。勾选偏好，从六款推荐中点一款看对比。', 'Choose favorites like Stardew Valley and Hollow Knight. Set your preferences and open one of six picks to see why it fits.'))}
      </div>
      <footer><button type="button" data-page="scene">${text('本幕操作说明', 'How to use this scene')}</button></footer>`, 'overview');
  }
  start.onclick = showOverview;
  help.onclick = showScene;
  dialog.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button && e.target !== dialog) return;
    if (button?.dataset.page === 'overview') return showOverview();
    if (button?.dataset.page === 'scene') return showScene();
    dialog.close();
    if (button?.dataset.target) navigate(button.dataset.target);
  });
  // Keep Escape inside the modal so it doesn't also deselect a pavilion or close the likes drawer.
  window.addEventListener('keydown', e => {
    if (dialog.open && e.key === 'Escape') e.stopImmediatePropagation();
  }, true);
  return () => {
    start.textContent = text('查看操作引导 →', 'How to explore →');
    help.innerHTML = `<span aria-hidden="true">?</span> <span>${text('操作引导', 'Guide')}</span>`;
    help.setAttribute('aria-label', text('操作引导', 'Guide'));
  };
}
