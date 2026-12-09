// 蒸汽之城 — the map's toolbar: game search, the three lenses, the filter sheet, share link.
// It only edits the filter state in lens.js and tells districts.js that something changed.
import { $, fmt, lang } from './draw.js';
import { RATED, GEM_CAPS, PRICES } from './lens.js?v=20261114a';

export const X = {
  en: {
    lens: { att: 'Attention', rating: 'Well rated', gem: 'Hidden gems' },
    lensNote: {
      att: 'Height and gold lights follow review counts, as before.',
      rating: `Ringed buildings hold <b>well-rated</b> games: at least ${RATED.minReviews} reviews, and a positive share whose 95% lower bound is ${RATED.wilson * 100}% or more (about 92% positive at ${RATED.minReviews} reviews, 83% at 1,000).`,
      gem: (cap) => `Ringed buildings hold <b>hidden gems</b>: well rated by the same test, with no more than ${fmt(cap)} reviews.`,
    },
    filters: 'Filters', filtersN: (n) => `Filters · ${n}`, compare: 'Compare', compareN: (n) => `Compare · ${n}`, share: 'Copy link', copied: 'Link copied', data: 'Dashboard', genre: 'Genre', inDash: 'Its niche on the dashboard ↗',
    search: 'Find a game on the map', none: 'No match found',
    price: 'Price', any: 'Any', free: 'Free', upTo: (p) => `Up to $${p}`, years: 'Released', from: 'from', to: 'to',
    tags: 'Tags', tagHint: 'Add up to three, e.g. Rogue-like or Deckbuilding', tagNote: (pc) => `Tags are voted by players and exist for ${pc}% of games; recent releases are the least covered.`,
    language: 'Language', platform: 'Platform', play: 'Ways to play', single: 'Single-player', multi: 'Multiplayer', coop: 'Co-op', local: 'Shared screen',
    adult: 'Include adult-only games', gemCap: 'A hidden gem has at most', revs: (n) => `${fmt(n)} reviews`, reset: 'Clear filters', done: 'Done',
    group: (n) => `${n} games match`, groupIn: (m, n) => `${m} of ${n} here match`, lensIn: (h, name) => `${h} of them: ${name}`, all: 'All of Steam',
    sLit: '10+ reviews', sMed: 'Median reviews', s100: '100+ reviews', s1000: '1,000+ reviews', sPrice: 'Median price', sFree: 'Free', sPos: 'Median positive',
    counted: (c, rest) => (rest ? `Review figures cover the ${c} released by May 2025; the dataset has no review counts for the ${rest} newer ones.` : `Review figures cover all ${c}.`),
    cutoffNote: 'Released after May 2025: the dataset has no review count for it.',
    tagBias: 'A tag filter keeps only games that have tags, and those are the better-known ones. Read these figures against other tags, not against all of Steam.',
    matchTip: (m, n) => `${m} of ${n} match`, lensTip: (h, name) => `${h} ${name.toLowerCase()}`,
    showAll: (n) => `Show all ${n} residents`, showMatch: (n) => `Show only the ${n} that match`,
    deal: { pop: 'Best known', gem: 'Hidden gems', rand: 'Anything' },
    dealNote: { pop: 'Eight of the most-reviewed games here; the more reviews, the likelier.', gem: 'Eight hidden gems picked at random, every one equally likely.', rand: 'Eight games picked at random, every one equally likely.' },
    dealEmpty: 'Nothing here fits. Loosen the filters or try another deal.',
    similar: 'Find similar', pin: 'Add to compare', unpin: 'Remove from compare', locate: 'Show on map', asGroup: 'Compare with games like it',
    similarHead: (n) => `Games like ${n}`, similarNote: 'Ranked by shared tags. Rare tags count for more than common ones, and a game’s leading tags for more than its trailing ones.', noTags: 'This game has no tags in the dataset, so there is nothing to match on.',
    by: 'by', published: 'published by', langs: (n) => `${n} languages`, zh: 'Chinese supported', noZh: 'no Chinese',
    standHead: (label, n) => `Among ${label} (${n} games)`, peersLabel: (g, a, b) => `${g} games released ${a}–${b}`, groupLabel: 'the games matching your filters',
    standRev: (p) => `more reviews than <b>${p}%</b>`, standPrice: (p) => `priced above <b>${p}%</b>`, standPos: (p) => `better rated than <b>${p}%</b>`,
    cmpHead: 'Compare', cmpSub: 'A reference group, and where your chosen games sit inside it.', cmpGroup: 'Reference group', cmpNoFilter: 'No filters set, so the group is every game on Steam. Use Filters, or “Compare with games like it” on a game card, to narrow it.',
    cmpChart: 'Price against reviews', cmpChartNote: (shown, n) => `One dot per game with review data${shown < n ? ` (${fmt(shown)} of ${fmt(n)} drawn)` : ''}. Reviews on a log scale; prices above $60 sit at the right edge. Click a dot for its card.`,
    cmpPinned: 'Your games', cmpEmpty: 'Nothing pinned yet. Open a game card and choose “Add to compare”.', cmpCols: ['Game', 'Price', 'Reviews', 'Positive'], pct: (p) => `above ${p}%`,
    typical: 'Tags that set this group apart', times: (x) => `${x}× the Steam average`,
    axisPrice: 'price, US$', axisRev: 'reviews',
    direct: 'Go to the map', dataShort: 'Dashboard',
  },
  zh: {
    lens: { att: '关注度', rating: '口碑', gem: '小众佳作' },
    lensNote: {
      att: '楼高和金灯仍然按评论数来。',
      rating: `画圈的楼里住着<b>口碑有据</b>的游戏：评论不少于 ${RATED.minReviews} 条，且好评率的 95% 置信下限不低于 ${RATED.wilson * 100}%（${RATED.minReviews} 条评论时大约要 92% 好评，1,000 条时约 83%）。`,
      gem: (cap) => `画圈的楼里住着<b>小众佳作</b>：按同样的标准口碑有据，且评论不超过 ${fmt(cap)} 条。`,
    },
    filters: '筛选', filtersN: (n) => `筛选 · ${n}`, compare: '比较', compareN: (n) => `比较 · ${n}`, share: '复制链接', copied: '已复制', data: '数据看板', genre: '类型', inDash: '在看板里看它的品类 ↗',
    search: '在地图上找一款游戏', none: '没有找到，换个英文名试试',
    price: '价格', any: '不限', free: '免费', upTo: (p) => `不超过 $${p}`, years: '发售年份', from: '从', to: '到',
    tags: '标签', tagHint: '最多三个，例如 Rogue-like、Deckbuilding', tagNote: (pc) => `标签由玩家投票产生，只有 ${pc}% 的游戏有标签，越新的游戏越缺。`,
    language: '语言', platform: '平台', play: '玩法', single: '单人', multi: '多人', coop: '合作', local: '同屏',
    adult: '包含仅限成人的游戏', gemCap: '小众佳作的评论上限', revs: (n) => `${fmt(n)} 条`, reset: '清除筛选', done: '完成',
    group: (n) => `匹配 ${n} 款`, groupIn: (m, n) => `本街区匹配 ${m} / ${n} 款`, lensIn: (h, name) => `其中${name} ${h} 款`, all: '整个 Steam',
    sLit: '评论 ≥ 10 条', sMed: '评论中位数', s100: '评论 ≥ 100 条', s1000: '评论 ≥ 1,000 条', sPrice: '价格中位数', sFree: '免费', sPos: '好评率中位数',
    counted: (c, rest) => (rest ? `评论相关的数字只统计 2025 年 5 月前发售的 ${c} 款；之后发售的 ${rest} 款，数据集里没有评论数。` : `评论相关的数字覆盖全部 ${c} 款。`),
    cutoffNote: '2025 年 5 月之后发售：数据集里没有它的评论数。',
    tagBias: '按标签筛选只会留下有标签的游戏，而它们本身更受关注。这些数字适合和其他标签比，不适合和整个 Steam 比。',
    matchTip: (m, n) => `匹配 ${m} / ${n} 款`, lensTip: (h, name) => `${name} ${h} 款`,
    showAll: (n) => `显示全部 ${n} 款住户`, showMatch: (n) => `只看匹配的 ${n} 款`,
    deal: { pop: '热门', gem: '小众佳作', rand: '随机' },
    dealNote: { pop: '从这里评论最多的游戏里抽八款，评论越多越容易抽中。', gem: '随机抽八款小众佳作，每款机会相同。', rand: '随机抽八款，每款机会相同。' },
    dealEmpty: '这里没有符合条件的游戏。放宽筛选，或者换一种抽法。',
    similar: '找相似游戏', pin: '加入比较', unpin: '移出比较', locate: '在地图上定位', asGroup: '和同类游戏比较',
    similarHead: (n) => `和 ${n} 相似的游戏`, similarNote: '按共同标签排序：稀有标签比常见标签权重高，排在前面的标签比排在后面的权重高。', noTags: '数据集里这款游戏没有标签，无法匹配。',
    by: '开发', published: '发行', langs: (n) => `${n} 种语言`, zh: '支持中文', noZh: '无中文',
    standHead: (label, n) => `在${label}中（${n} 款）`, peersLabel: (g, a, b) => `${a}–${b} 年发售的${g}游戏`, groupLabel: '符合当前筛选的游戏',
    standRev: (p) => `评论数高于 <b>${p}%</b>`, standPrice: (p) => `价格高于 <b>${p}%</b>`, standPos: (p) => `好评率高于 <b>${p}%</b>`,
    cmpHead: '比较', cmpSub: '一个参照组，以及你选中的游戏在组里的位置。', cmpGroup: '参照组', cmpNoFilter: '还没有设筛选，参照组是整个 Steam。用“筛选”，或在游戏卡片上点“和同类游戏比较”来缩小范围。',
    cmpChart: '价格与评论数', cmpChartNote: (shown, n) => `每个点是一款有评论数据的游戏${shown < n ? `（${fmt(n)} 款中画了 ${fmt(shown)} 款）` : ''}。评论数为对数刻度；高于 $60 的价格画在最右边。点一个点看它的卡片。`,
    cmpPinned: '你选的游戏', cmpEmpty: '还没有选游戏。打开一张游戏卡片，点“加入比较”。', cmpCols: ['游戏', '价格', '评论数', '好评率'], pct: (p) => `高于 ${p}%`,
    typical: '这组游戏的特征标签', times: (x) => `是 Steam 平均的 ${x} 倍`,
    axisPrice: '价格（美元）', axisRev: '评论数',
    direct: '直接看地图', dataShort: '数据看板',
  },
};
export const x = () => X[lang];
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const pc = (v) => (v === null || v === undefined ? '–' : Math.round(v * 100) + '%');
export const money = (v) => (v === null ? '–' : v ? '$' + v.toFixed(2) : x().free);
const LANG_ZH = { English: '英语', 'Simplified Chinese': '简体中文', 'Traditional Chinese': '繁体中文', Japanese: '日语', Korean: '韩语', German: '德语', French: '法语', 'Spanish - Spain': '西班牙语', Russian: '俄语', Italian: '意大利语', 'Portuguese - Brazil': '葡萄牙语（巴西）', Polish: '波兰语' };
const GENRE_ZH = { Action: '动作', Adventure: '冒险', RPG: '角色扮演', Strategy: '策略', Simulation: '模拟', Casual: '休闲', Sports: '体育', Racing: '竞速', Indie: '独立', 'Free To Play': '免费游玩', 'Early Access': '抢先体验', 'Massively Multiplayer': '大型多人' };
export const genreName = (n) => (lang === 'zh' && GENRE_ZH[n]) || n;
export const LANG_PICK = ['English', 'Simplified Chinese', 'Traditional Chinese', 'Japanese', 'Korean', 'German', 'French', 'Spanish - Spain', 'Russian', 'Italian', 'Portuguese - Brazil', 'Polish'];
export const langName = (n) => (lang === 'zh' && LANG_ZH[n]) || n;

// The six figures that describe a set of games, used by the side panel and the compare view alike.
export function statsHtml(s, tagged) {
  const t = x(), cell = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  return `<dl class="stats">${cell(t.sLit, pc(s.lit))}${cell(t.sMed, s.medRev === null ? '–' : fmt(s.medRev))}${cell(t.s100, pc(s.r100))}${cell(t.s1000, pc(s.r1000))}${cell(t.sPrice, money(s.medPrice))}${cell(t.sPos, s.medPos === null ? '–' : s.medPos + '%')}</dl><p class="note">${t.counted(fmt(s.counted), s.n > s.counted ? fmt(s.n - s.counted) : '')}${tagged ? ' ' + t.tagBias : ''}</p>`;
}
// One removable chip per active filter.
export function chipsHtml(lens) {
  const F = lens.F, t = x(), c = [], chip = (k, label) => c.push(`<button class="chip" data-clear="${k}">${esc(label)} ×</button>`);
  if (F.genre >= 0) chip('genre', genreName(lens.ext.genres[F.genre]));
  if (F.price >= 0) chip('price', F.price ? t.upTo(F.price) : t.free);
  if (F.y0 || F.y1) chip('y', `${F.y0 || '…'}–${F.y1 || '…'}`);
  F.tags.forEach((id, k) => chip('tag' + k, lens.ext.tags[id]));
  if (F.lang >= 0) chip('lang', langName(lens.ext.langs[F.lang])); if (F.plat) chip('plat', F.plat === 'mac' ? 'macOS' : 'Linux'); if (F.play) chip('play', t[F.play]);
  return c.length ? `<div class="chips">${c.join('')}<button class="chip clear" data-clear="all">${t.reset}</button></div>` : '';
}
export function clearFilter(lens, k) {
  const F = lens.F;
  if (k === 'all') return lens.reset();
  if (k === 'price') F.price = -1; else if (k === 'genre') F.genre = -1; else if (k === 'y') { F.y0 = 0; F.y1 = 0; } else if (k.startsWith('tag')) F.tags.splice(+k.slice(3), 1); else if (k === 'lang') F.lang = -1; else F[k] = '';
  lens.recompute();
}

export function createBar({ lens, getNames, getRev, onChange, onGame, onCompare, pinCount }) {
  const F = lens.F, ext = lens.ext, pop = $('#fpop'), seg = $('#lens'), q = $('#mq'), sug = $('#msug');
  const nFilters = () => (F.genre >= 0) + (F.price >= 0) + (F.y0 || F.y1 ? 1 : 0) + F.tags.length + (F.lang >= 0) + (F.plat !== '') + (F.play !== '');
  const changed = () => { lens.recompute(); relang(); onChange(); };

  function renderPop() {
    const t = x(), opt = (v, label, cur) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${esc(label)}</option>`;
    const years = []; for (let y = 2026; y >= 2006; y--) years.push(y);
    pop.innerHTML = `
      <label>${t.genre}<select data-f="genre">${opt(-1, t.any, F.genre)}${ext.genres.map((g, k) => opt(k, genreName(g), F.genre)).join('')}</select></label>
      <label>${t.price}<select data-f="price">${opt(-1, t.any, F.price)}${PRICES.map((p) => opt(p, p ? t.upTo(p) : t.free, F.price)).join('')}</select></label>
      <label>${t.years}<span class="pair"><select data-f="y0">${opt(0, t.from + ' …', F.y0)}${years.map((y) => opt(y, y, F.y0)).join('')}</select><select data-f="y1">${opt(0, t.to + ' …', F.y1)}${years.map((y) => opt(y, y, F.y1)).join('')}</select></span></label>
      <label>${t.play}<select data-f="play">${opt('', t.any, F.play)}${['single', 'multi', 'coop', 'local'].map((k) => opt(k, t[k], F.play)).join('')}</select></label>
      <label>${t.language}<select data-f="lang">${opt(-1, t.any, F.lang)}${LANG_PICK.map((n) => opt(ext.langs.indexOf(n), langName(n), F.lang)).join('')}</select></label>
      <label>${t.platform}<select data-f="plat">${opt('', t.any, F.plat)}${opt('mac', 'macOS', F.plat)}${opt('linux', 'Linux', F.plat)}</select></label>
      <div class="tagpick"><span>${t.tags}</span><div class="chips">${F.tags.map((id, k) => `<button class="chip" data-untag="${k}">${esc(ext.tags[id])} ×</button>`).join('')}</div>
        ${F.tags.length < 3 ? `<input id="tagq" type="search" placeholder="${esc(t.tagHint)}" autocomplete="off" spellcheck="false"><ul id="tagsug"></ul>` : ''}
        <p class="note">${t.tagNote(Math.round((100 * ext.coverage.tagged) / ext.n))}</p></div>
      ${F.lens === 'gem' ? `<label>${t.gemCap}<select data-f="gemCap">${GEM_CAPS.map((c) => opt(c, t.revs(c), F.gemCap)).join('')}</select></label>` : ''}
      <label class="check"><input type="checkbox" data-f="adult"${F.adult ? ' checked' : ''}>${t.adult}</label>
      <div class="pop-foot"><button class="chip clear" data-reset>${t.reset}</button><button class="paper-btn" data-done>${t.done}</button></div>`;
  }
  pop.addEventListener('change', (e) => {
    const el = e.target, k = el.dataset.f; if (!k) return;
    if (k === 'adult') F.adult = el.checked; else if (k === 'plat' || k === 'play') F[k] = el.value; else F[k] = +el.value;
    if (F.y0 && F.y1 && F.y0 > F.y1) [F.y0, F.y1] = [F.y1, F.y0];
    changed();
  });
  const tagMatches = (v) => { const out = []; for (let k = 0; k < ext.tags.length && out.length < 8; k++) if (!F.tags.includes(k) && ext.tags[k].toLowerCase().includes(v)) out.push(k); return out; };
  pop.addEventListener('input', (e) => {
    if (e.target.id !== 'tagq') return; const v = e.target.value.trim().toLowerCase(), ul = $('#tagsug');
    ul.innerHTML = v ? tagMatches(v).map((k) => `<li data-tag="${k}"><b>${esc(ext.tags[k])}</b><span>${fmt(ext.tagCounts[k])}</span></li>`).join('') : '';
  });
  const addTag = (k) => { if (F.tags.length < 3 && !F.tags.includes(k)) F.tags.push(k); changed(); const i = $('#tagq'); if (i) i.focus(); };
  pop.addEventListener('keydown', (e) => { if (e.target.id === 'tagq' && e.key === 'Enter') { const li = $('#tagsug li'); if (li) addTag(+li.dataset.tag); } });
  pop.addEventListener('pointerdown', (e) => { const li = e.target.closest('#tagsug li'); if (li) { e.preventDefault(); addTag(+li.dataset.tag); } });
  pop.addEventListener('click', (e) => {
    const el = e.target.closest('button'); if (!el) return;
    if (el.dataset.untag) { F.tags.splice(+el.dataset.untag, 1); changed(); } else if ('reset' in el.dataset) { lens.reset(); relang(); onChange(); } else if ('done' in el.dataset) close();
  });
  const close = () => { pop.classList.remove('on'); $('#fbtn').classList.remove('open'); };
  $('#fbtn').addEventListener('click', () => { const on = pop.classList.toggle('on'); $('#fbtn').classList.toggle('open', on); if (on) renderPop(); });
  seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; F.lens = b.dataset.lens; changed(); });
  $('#cmpbtn').addEventListener('click', () => { close(); onCompare(); });
  $('#sharebtn').addEventListener('click', async (e) => {
    const b = e.currentTarget; try { await navigator.clipboard.writeText(location.href); } catch (err) { prompt(x().share, location.href); return; }
    b.textContent = x().copied; setTimeout(() => { b.textContent = x().share; }, 1600);
  });

  // game search: the most-reviewed matches first
  let lower = null, order = null;
  function suggest() {
    sug.innerHTML = ''; const names = getNames(), v = q.value.trim().toLowerCase(); if (!names || v.length < 2) return;
    if (!lower) { lower = names.map((s) => s.toLowerCase()); const rev = getRev(); order = Array.from(names, (_, i) => i).sort((a, b) => rev[b] - rev[a]); }
    let found = 0;
    for (let k = 0; k < order.length && found < 7; k++) { const i = order[k]; if (!lower[i].includes(v)) continue; found++; sug.insertAdjacentHTML('beforeend', `<li data-i="${i}"><b>${esc(names[i])}</b></li>`); }
    if (!found) sug.innerHTML = `<li class="none">${x().none}</li>`;
  }
  q.addEventListener('input', suggest); q.addEventListener('focus', suggest);
  q.addEventListener('blur', () => setTimeout(() => { sug.innerHTML = ''; }, 150));
  const pick = (li) => { if (!li || li.classList.contains('none')) return; q.value = ''; sug.innerHTML = ''; q.blur(); onGame(+li.dataset.i); };
  sug.addEventListener('pointerdown', (e) => { e.preventDefault(); pick(e.target.closest('li')); });
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') pick(sug.firstElementChild); if (e.key === 'Escape') { sug.innerHTML = ''; q.blur(); } });

  function relang() {
    const t = x(), n = nFilters(), p = pinCount();
    seg.innerHTML = ['att', 'rating', 'gem'].map((k) => `<button data-lens="${k}"${F.lens === k ? ' class="on"' : ''}>${t.lens[k]}</button>`).join('');
    $('#fbtn').textContent = n ? t.filtersN(n) : t.filters; $('#fbtn').classList.toggle('set', n > 0);
    $('#cmpbtn').textContent = p ? t.compareN(p) : t.compare; $('#sharebtn').textContent = t.share; $('#datalink').textContent = t.data; q.placeholder = t.search;
    if (pop.classList.contains('on')) { const had = document.activeElement && document.activeElement.id === 'tagq'; renderPop(); if (had && $('#tagq')) $('#tagq').focus(); }
  }
  return { relang, close };
}
