import { chartHelp, enablePlotKeys } from './chart-ui.js?v=2';
// 蒸汽之城 — the dashboard. One filter row scopes everything below it: the headline figures, the niche
// chart, the distributions and the game list. All numbers are computed in the browser from the same
// columns and the same stats() the map uses (lens.js), so the two can never disagree.
import { $, fmt, lang, setLang } from './draw.js';
import { loadExt, createLens, readCols, RATED, PRICES, GEM_CAPS, wilson } from './lens.js?v=20261114a';
import { x, esc, pc, money, langName, genreName, LANG_PICK } from './explore.js?v=20261114a';

const MIN_TAG = 30;   // a niche needs this many matching games to be drawn or listed
const D = {
  en: {
    doc: 'City of Steam · Dashboard', home: '← The city', tomap: 'This selection on the map', wait: 'Counting 124,146 games…',
    h1: 'Dashboard', lede: 'Pick a slice of Steam with the filters. Every figure, chart and table below follows it.',
    ask: 'Start from a question:', p1: 'How crowded is each niche?', p2: 'Hidden gems under $10', p3: 'Rivals of a game I know',
    genre: 'Genre', adult: 'Adult-only games', tagq: 'Add a tag…', gameq: 'Start from a game…', reset: 'Clear all', copy: 'Copy link', copied: 'Copied',
    sum: (n, all) => `${n} of ${all} games`, noNames: 'Loading game names…', revs: (n) => `${n} reviews`,
    s1: 'Overview', s2: 'Niches', s3: 'Distributions', s4: 'Games', s5: 'Whole-Steam context and methods',
    kN: 'games match', kLit: 'have 10+ reviews', k100: 'have 100+ reviews', kMed: 'median reviews', kPrice: 'median list price', kPos: 'median positive share',
    vs: (v) => `all of Steam: ${v}`, shareOf: (p) => `${p} of Steam`,
    counted: (c, rest) => (rest ? `Review figures cover the ${c} matching games released by May 2025. The dataset has no review counts for the ${rest} newer ones, so they are left out of those figures rather than counted as zero.` : ''),
    nicheH: (n) => `Niche visibility scatter plot · ${n} tags`,
    nicheX: 'games carrying the tag (log scale) →', nicheY: 'share with 100+ reviews', nicheRef: (v) => `this selection: ${v}`,
    nicheTip: (r) => `<b>${esc(r.name)}</b>${fmt(r.n)} games · 100+ reviews: ${pc(r.r100)}<br>median reviews ${r.medRev === null ? '–' : fmt(r.medRev)} · median price ${money(r.medPrice)}`,
    nicheEmpty: `Fewer than three tags have ${MIN_TAG} matching games. Loosen the filters to compare niches.`,
    nicheD: (pct, a, b) => `A game counts under each of its eight most-voted tags, so niches overlap. Only tags with at least ${MIN_TAG} matching games are shown. Tags exist for ${pct}% of games, and tagged games are the better-known ones (${a}% have 10+ reviews against ${b}% of all games): compare niches with each other, not with the whole-Steam figures.`,
    tagH: 'The same niches as a table', find: 'Find a tag…', showing: (a, b) => `Showing ${a} of ${b} niches. Click a column to sort, a name to filter.`,
    cols: { name: 'Tag', n: 'Games', lit: '10+ reviews', r100: '100+ reviews', r1000: '1,000+ reviews', medRev: 'Median reviews', medPrice: 'Median price', medPos: 'Median positive' },
    d1: 'Annual releases bar chart', d2: '10+ review share trend chart', d3: 'List price distribution chart', d4: 'Review count distribution chart',
    d2n: 'Older games have had longer to collect reviews: compare neighbouring years. 2025 covers January to May only.', d4n: 'Games released by May 2025.',
    early: '≤2005', games: 'games', partial: 'Jan only', of: (c, n) => `${c} of ${n} games`,
    bands: ['Free', '< $5', '$5–10', '$10–20', '$20–30', '$30+'], buckets: ['0', '1–9', '10–99', '100–999', '1k–10k', '10k+'], yearCol: 'Year', bandCol: 'Price', bucketCol: 'Reviews',
    table: 'Show table', hide: 'Hide table', csv: 'Download CSV',
    listH: (n) => `${n} games`, listq: 'Filter by name…', mode: { att: 'All', rating: 'Well rated', gem: 'Hidden gems' }, capOpt: (n) => `up to ${n} reviews`,
    modeNote: { att: '', rating: `Well rated: at least ${RATED.minReviews} reviews and a positive share whose 95% lower bound is ${RATED.wilson * 100}% or more.`, gem: (cap) => `Hidden gems: well rated (at least ${RATED.minReviews} reviews, 95% lower bound on the positive share ${RATED.wilson * 100}% or more) with no more than ${fmt(cap)} reviews.` },
    gcols: { name: 'Game', year: 'Released', price: 'List price', rev: 'Reviews', pos: 'Positive' }, posNote: 'Sorting by Positive ranks by the lower bound of the positive share, so 98% of 5,000 reviews beats 100% of 12.',
    more: (n) => `Show ${n} more`, none: 'No games match. Loosen the filters.', pin: 'Compare',
    cmpH: 'Side by side', cmpS: (n, on) => `Each figure is followed by the share of ${on ? `the ${n} matching games` : 'all games'} that sit below it.`, above: (p) => `above ${p}%`, remove: 'Remove',
    by: 'by', pub: 'published by', langs: (n) => `${n} languages`, zh: 'Chinese supported', noZh: 'no Chinese', cutoff: 'Released after May 2025: the dataset has no review count for it.',
    stand: (n, on) => (on ? `Among the ${n} matching games` : `Among all ${n} games`), sRev: (p) => `more reviews than <b class="n">${p}%</b>`, sPos: (p) => `better rated than <b class="n">${p}%</b>`, sPrice: (p) => `priced above <b class="n">${p}%</b>`,
    similar: 'Similar games', simNote: 'By shared tags; rare and leading tags count for more.', noTags: 'No tags in the dataset for this game.', steam: 'Steam page ↗', onMap: 'Find it in the city ↗', niche: 'Show its niche', close: 'Close',
    concH: (p) => `Review concentration chart · Top 1% hold ${p}% of reviews`, concS: 'Share of all reviews held by the most-reviewed games. Not affected by the filters.', top: (p) => `Top ${p}% of games`,
    cav: 'What this data can and cannot tell you',
    caveats: (s, e) => [
      `<b>Reviews stop in May 2025.</b> Review counts, owner estimates, playtime and peak players were collected around ${s.reviewCutoff} and not refreshed. The ${fmt(s.afterReviewCutoff)} games released later appear with zero reviews; every review-based figure leaves them out.`,
      `<b>The store data stops in January 2026.</b> Releases are complete up to ${s.storeCutoff}. The dataset does not state its collection dates; both were read from the data (the share of new releases with 10+ reviews falls from ${Math.round(s.litBefore * 100)}% to ${Math.round(s.litAfter * 100)}% between May and June 2025).`,
      '<b>Reviews are not players.</b> They measure attention, not sales. Owner counts exist only as wide ranges and are not used for any figure.',
      '<b>Prices are list prices, rebuilt.</b> A third of the games were on sale on the crawl day. The list price is price ÷ (1 − discount), rounded to the usual .99 ending; a game that was 100% off cannot be rebuilt and counts as free.',
      '<b>Removed games are missing.</b> The snapshot holds what was on the store when it was taken, so early years look smaller than they were.',
      `<b>Genres and tags overlap.</b> A game usually has several genres and up to eight tags here, so rows in a table do not add up to the total. Tags cover ${Math.round((100 * e.coverage.tagged) / e.n)}% of games and thin out for recent releases.`,
      `<b>Adult-only games</b> (age rating 18+, or tagged Sexual Content, Nudity, Hentai, NSFW or Mature; ${fmt(e.coverage.adult)} games) are left out unless you tick the box in the filter row.`,
    ],
    foot: 'Data: FronkonGames / steam-games-dataset (MIT). Unofficial fan project.',
  },
  zh: {
    doc: '蒸汽之城 · 数据看板', home: '← 城市', tomap: '在地图上看这组游戏', wait: '正在统计 124,146 款游戏…',
    h1: '数据看板', lede: '用筛选选出 Steam 的一部分，下面所有的数字、图表和表格都随之变化。',
    ask: '从一个问题开始：', p1: '每个品类有多挤？', p2: '$10 以内的小众佳作', p3: '找一款游戏的竞品',
    genre: '类型', adult: '仅限成人的游戏', tagq: '加一个标签…', gameq: '从一款游戏开始…', reset: '全部清除', copy: '复制链接', copied: '已复制',
    sum: (n, all) => `${all} 款中的 ${n} 款`, noNames: '正在加载游戏名称…', revs: (n) => `${n} 条评论`,
    s1: '概览', s2: '品类', s3: '分布', s4: '游戏', s5: '全站背景与口径',
    kN: '款游戏符合', kLit: '评论达到 10 条', k100: '评论达到 100 条', kMed: '评论中位数', kPrice: '原价中位数', kPos: '好评率中位数',
    vs: (v) => `整个 Steam：${v}`, shareOf: (p) => `占 Steam 的 ${p}`,
    counted: (c, rest) => (rest ? `评论相关的数字只统计 2025 年 5 月前发售的 ${c} 款。之后发售的 ${rest} 款在数据集里没有评论数，所以不计入这些数字，而不是按 0 计。` : ''),
    nicheH: (n) => `品类关注度散点图 · ${n} 个标签`,
    nicheX: '带这个标签的游戏数（对数刻度）→', nicheY: '评论达到 100 条的比例', nicheRef: (v) => `这组游戏整体：${v}`,
    nicheTip: (r) => `<b>${esc(r.name)}</b>${fmt(r.n)} 款 · 评论 ≥ 100：${pc(r.r100)}<br>评论中位数 ${r.medRev === null ? '–' : fmt(r.medRev)} · 价格中位数 ${money(r.medPrice)}`,
    nicheEmpty: `符合条件的游戏达到 ${MIN_TAG} 款的标签不足三个。放宽筛选后才能比较品类。`,
    nicheD: (pct, a, b) => `一款游戏计入它得票最多的八个标签，所以品类之间有重叠。只显示符合条件的游戏不少于 ${MIN_TAG} 款的标签。只有 ${pct}% 的游戏有标签，而且有标签的游戏本身更受关注（其中 ${a}% 的评论达到 10 条，全部游戏是 ${b}%）：品类之间可以互相比较，但不要和全站数字比。`,
    tagH: '同样的品类，表格形式', find: '找一个标签…', showing: (a, b) => `显示 ${b} 个品类中的 ${a} 个。点列名排序，点名称筛选。`,
    cols: { name: '标签', n: '游戏数', lit: '评论 ≥ 10', r100: '评论 ≥ 100', r1000: '评论 ≥ 1,000', medRev: '评论中位数', medPrice: '价格中位数', medPos: '好评率中位数' },
    d1: '年度发售量柱状图', d2: '评论达 10 条占比趋势图', d3: '原价分布图', d4: '评论数分布图',
    d2n: '老游戏积累评论的时间更长，应比较相邻年份。2025 年只含 1 至 5 月。', d4n: '只统计 2025 年 5 月前发售的游戏。',
    early: '≤2005', games: '款', partial: '仅 1 月', of: (c, n) => `${n} 款中的 ${c} 款`,
    bands: ['免费', '< $5', '$5–10', '$10–20', '$20–30', '$30+'], buckets: ['0', '1–9', '10–99', '100–999', '1千–1万', '1万+'], yearCol: '年份', bandCol: '价格', bucketCol: '评论数',
    table: '显示表格', hide: '收起表格', csv: '下载 CSV',
    listH: (n) => `${n} 款游戏`, listq: '按名称过滤…', mode: { att: '全部', rating: '口碑有据', gem: '小众佳作' }, capOpt: (n) => `评论不超过 ${n} 条`,
    modeNote: { att: '', rating: `口碑有据：评论不少于 ${RATED.minReviews} 条，且好评率的 95% 置信下限不低于 ${RATED.wilson * 100}%。`, gem: (cap) => `小众佳作：口碑有据（评论不少于 ${RATED.minReviews} 条，好评率的 95% 置信下限不低于 ${RATED.wilson * 100}%），且评论不超过 ${fmt(cap)} 条。` },
    gcols: { name: '游戏', year: '发售', price: '原价', rev: '评论数', pos: '好评率' }, posNote: '按好评率排序时，用的是好评率的置信下限，所以 5,000 条评论里 98% 好评排在 12 条评论全好评之前。',
    more: (n) => `再显示 ${n} 款`, none: '没有符合条件的游戏，请放宽筛选。', pin: '比较',
    cmpH: '并排比较', cmpS: (n, on) => `每个数字后面是${on ? `符合条件的 ${n} 款游戏` : '全部游戏'}中低于它的比例。`, above: (p) => `高于 ${p}%`, remove: '移除',
    by: '开发', pub: '发行', langs: (n) => `${n} 种语言`, zh: '支持中文', noZh: '无中文', cutoff: '2025 年 5 月之后发售：数据集里没有它的评论数。',
    stand: (n, on) => (on ? `在符合条件的 ${n} 款游戏中` : `在全部 ${n} 款游戏中`), sRev: (p) => `评论数高于 <b class="n">${p}%</b>`, sPos: (p) => `好评率高于 <b class="n">${p}%</b>`, sPrice: (p) => `价格高于 <b class="n">${p}%</b>`,
    similar: '相似游戏', simNote: '按共同标签排序，稀有和靠前的标签权重更高。', noTags: '数据集里这款游戏没有标签。', steam: 'Steam 页面 ↗', onMap: '在城市里找到它 ↗', niche: '看它的品类', close: '关闭',
    concH: (p) => `评论集中度条形图 · 前 1% 的游戏占 ${p}% 的评论`, concS: '评论最多的那部分游戏占全部评论的比例。不受筛选影响。', top: (p) => `前 ${p}% 的游戏`,
    cav: '这份数据能回答什么，不能回答什么',
    caveats: (s, e) => [
      `<b>评论数停在 2025 年 5 月。</b>评论数、拥有量估计、游玩时长和最高在线都在 ${s.reviewCutoff} 前后采集，之后没有更新。此后发售的 ${fmt(s.afterReviewCutoff)} 款游戏显示为 0 条评论；所有与评论有关的数字都不统计它们。`,
      `<b>商店数据停在 2026 年 1 月。</b>发售记录完整到 ${s.storeCutoff}。数据集没有说明采集日期，这两个日期都是从数据里读出来的（2025 年 5 月到 6 月，新发售游戏里评论达到 10 条的比例从 ${Math.round(s.litBefore * 100)}% 掉到 ${Math.round(s.litAfter * 100)}%）。`,
      '<b>评论不等于玩家。</b>评论数衡量的是关注度，不是销量。拥有量只有很宽的区间，任何数字都没有用它。',
      '<b>价格是还原出来的原价。</b>采集当天有三分之一的游戏在打折。原价按 折后价 ÷ (1 − 折扣) 还原，并取整到常见的 .99 结尾；当天 100% 折扣的游戏无法还原，按免费计。',
      '<b>已下架的游戏不在里面。</b>快照只包含采集时还在商店里的游戏，所以早年的数量比实际少。',
      `<b>类型和标签有重叠。</b>一款游戏通常有多个类型，在这里最多计入八个标签，所以表格各行加起来不等于总数。只有 ${Math.round((100 * e.coverage.tagged) / e.n)}% 的游戏有标签，越新的越缺。`,
      `<b>仅限成人的游戏</b>（年龄分级 18+，或带有 Sexual Content、Nudity、Hentai、NSFW、Mature 标签，共 ${fmt(e.coverage.adult)} 款）默认不计入，在筛选行勾选后才计入。`,
    ],
    foot: '数据：FronkonGames / steam-games-dataset（MIT）。非官方作品。',
  },
};
const t = () => D[lang], pc1 = (v) => (v * 100).toFixed(1) + '%';
let d, ext, lens, F, names = null, hdr = {}, lower = null, sel = null, tagRows = [], yrs = [], bands = [], buckets = [], conc = null, taggedLit = 0, listCache = null;
const ui = { sort: 'rev', dir: -1, q: '', page: 50, tagSort: 'n', tagQ: '', open: -1 }, pins = [], csvs = {}, baseCache = {}, keyCache = {}, shards = new Map();

// ------------------------------------------------------------ the numbers
function baseStats() { // the comparison column: every game, with the same adult-content setting as the selection
  const k = F.adult ? 1 : 0; if (!baseCache[k]) { const a = []; for (let i = 0; i < ext.n; i++) if (F.adult || !lens.adult(i)) a.push(i); baseCache[k] = lens.stats(a); } return baseCache[k];
}
function compute() {
  lens.recompute(); const ids = lens.matched(), by = new Map(), ym = new Map(), edges = [0, 1, 500, 1000, 2000, 3000, Infinity], cut = [0, 1, 10, 100, 1000, 10000, Infinity];
  sel = lens.stats(ids); sel.ids = ids; bands = edges.slice(0, -1).map(() => 0); buckets = cut.slice(0, -1).map(() => 0); listCache = null;
  for (let y = 2005; y <= 2026; y++) ym.set(y, { y, n: 0, counted: 0, lit: 0 });
  for (const i of ids) {
    for (const tg of lens.tagsOf(i)) { let a = by.get(tg); if (!a) by.set(tg, (a = [])); a.push(i); }
    const r = ym.get(Math.max(2005, Math.floor(d.yearf[i]))), p = d.price[i]; r.n++; let k = 0; while (p >= edges[k + 1]) k++; bands[k]++;
    if (lens.fresh(i)) { r.counted++; if (d.rev[i] >= 10) r.lit++; let b = 0; while (d.rev[i] >= cut[b + 1]) b++; buckets[b]++; }
  }
  yrs = [...ym.values()];
  tagRows = [...by].filter(([, a]) => a.length >= MIN_TAG).map(([id, a]) => { const s = lens.stats(a); return { id, name: ext.tags[id], n: s.n, counted: s.counted, lit: s.lit, r100: s.r100, r1000: s.r1000, medRev: s.medRev, medPrice: s.medPrice, medPos: s.medPos }; });
}
function wholeSteam() { // two figures that ignore the filters: concentration of reviews, and how much better known tagged games are
  const n = ext.n, rev = Float64Array.from(d.rev).sort().reverse(); let total = 0; for (const v of rev) total += v;
  conc = [0.1, 1, 10, 50].map((p) => { const k = Math.round((n * p) / 100); let s = 0; for (let i = 0; i < k; i++) s += rev[i]; return { p, share: s / total, k }; });
  let c = 0, l = 0; for (let i = 0; i < n; i++) if (ext.d.tags[i * ext.tagsPerGame] !== 65535 && lens.fresh(i)) { c++; if (d.rev[i] >= 10) l++; } taggedLit = l / c;
}
// a game's niche: its two rarest tags among the five most voted
const nicheTags = (i) => lens.tagsOf(i).slice(0, 5).sort((p, q) => ext.tagCounts[p] - ext.tagCounts[q]).slice(0, 2);
const cover = (i) => { const h = hdr[i], CDN = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/'; return h ? (h.startsWith('http') ? h : CDN + h) : `${CDN}${d.appid[i]}/header.jpg`; };
const detail = (i) => { const k = i >> 9; if (!shards.has(k)) shards.set(k, fetch(`data/detail/${String(k).padStart(3, '0')}.json`).then((r) => r.json())); return shards.get(k).then((a) => a[i & 511]); };
const revOf = (i) => (lens.fresh(i) ? fmt(d.rev[i]) : '–'), posOf = (i) => (lens.fresh(i) && d.rev[i] >= 10 ? d.pos[i] + '%' : '–');
const tagLine = (i) => lens.tagsOf(i).slice(0, 4).map((tg) => esc(ext.tags[tg])).join(' · ');

// ------------------------------------------------------------ chart builders (inline SVG, one series, the whole band is the hover target)
const niceMax = (v) => { const p = 10 ** Math.floor(Math.log10(v)), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
function columns(rows, { id, w = 520, h = 240, max, fmtV, labels = [], every = 1 }) { // rows: {x, v, off, tip, label}
  const L = 48, R = 10, T = 22, B = 28, pw = w - L - R, ph = h - T - B, bw = pw / rows.length, cw = Math.min(26, bw - 3), top = max || niceMax(Math.max(1, ...rows.map((r) => r.v)));
  const Y = (v) => T + ph - (v / top) * ph; let s = `<svg class="viz" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="chart-${id}">`;
  for (let k = 0; k <= 4; k++) { const v = (top * k) / 4, y = Math.round(Y(v)) + 0.5; s += `<line class="${k ? 'grid' : 'base'}" x1="${L}" x2="${w - R}" y1="${y}" y2="${y}"/><text x="${L - 7}" y="${y + 4}" text-anchor="end">${fmtV(v)}</text>`; }
  rows.forEach((r, k) => {
    const cx = L + bw * (k + 0.5), y = Y(r.v), hh = T + ph - y, rr = Math.min(4, hh / 2, cw / 2);
    s += `<g data-tip="${esc(r.tip)}"><rect class="hit" x="${L + bw * k}" y="${T}" width="${bw}" height="${ph + B}"/>${hh > 0.5 ? `<path class="bar${r.off ? ' off' : ''}" d="M${cx - cw / 2},${T + ph}V${y + rr}q0,${-rr} ${rr},${-rr}h${cw - 2 * rr}q${rr},0 ${rr},${rr}V${T + ph}z"/>` : ''}</g>`;
    if (every === 1 || k % every === every - 1) s += `<text x="${cx}" y="${h - 8}" text-anchor="middle">${r.x}</text>`;
    if (labels.includes(k) && r.v > 0) s += `<text class="lab" x="${cx}" y="${y - 6}" text-anchor="middle">${r.label || fmtV(r.v)}</text>`;
  });
  return s + '</svg>';
}
function line(rows, { id, w = 520, h = 240, fmtV, labels = [], every = 2 }) { // rows: {x, v (0..1), off, tip}
  const L = 48, R = 30, T = 22, B = 28, pw = w - L - R, ph = h - T - B, X = (k) => L + (pw * k) / Math.max(1, rows.length - 1), Y = (v) => T + ph - v * ph, bw = pw / Math.max(1, rows.length - 1);
  let s = `<svg class="viz" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="chart-${id}">`;
  for (let k = 0; k <= 4; k++) { const y = Math.round(Y(k / 4)) + 0.5; s += `<line class="${k ? 'grid' : 'base'}" x1="${L}" x2="${w - R}" y1="${y}" y2="${y}"/><text x="${L - 7}" y="${y + 4}" text-anchor="end">${fmtV(k / 4)}</text>`; }
  s += `<path class="line" d="${rows.map((r, k) => `${k ? 'L' : 'M'}${X(k).toFixed(1)},${Y(r.v).toFixed(1)}`).join('')}"/>`;
  rows.forEach((r, k) => {
    s += `<g data-tip="${esc(r.tip)}"><rect class="hit" x="${X(k) - bw / 2}" y="${T}" width="${bw}" height="${ph + B}"/><circle class="dot${r.off ? ' off' : ''}" cx="${X(k)}" cy="${Y(r.v)}" r="4"/></g>`;
    if (k % every === 0 || k === rows.length - 1) s += `<text x="${X(k)}" y="${h - 8}" text-anchor="middle">${r.x}</text>`;
    if (labels.includes(k)) s += `<text class="lab" x="${X(k)}" y="${Y(r.v) - 10}" text-anchor="middle">${fmtV(r.v)}</text>`;
  });
  return s + '</svg>';
}
// The niche chart: crowding against the chance of being noticed. Labels go to the dots that matter and fit; the rest answer on hover.
function nicheChart() {
  const s = t(), rows = tagRows.filter((r) => r.counted >= 20); if (rows.length < 3) return `<p class="empty">${s.nicheEmpty}</p>`;
  const w = 1000, h = 460, L = 54, R = 20, T = 30, B = 46, pw = w - L - R, ph = h - T - B, nmax = Math.max(...rows.map((r) => r.n));
  const x0 = Math.log10(MIN_TAG * 0.85), x1 = Math.log10(nmax * 1.25), ytop = Math.min(1, niceMax(Math.max(0.08, ...rows.map((r) => r.r100)) * 1.05));
  const X = (n) => L + ((Math.log10(n) - x0) / (x1 - x0)) * pw, Y = (v) => T + ph - (v / ytop) * ph;
  let o = `<svg class="viz" viewBox="0 0 ${w} ${h}" role="group" aria-labelledby="nicheTitle">`;
  for (let k = 0; k <= 4; k++) { const v = (ytop * k) / 4, y = Math.round(Y(v)) + 0.5; o += `<line class="${k ? 'grid' : 'base'}" x1="${L}" x2="${w - R}" y1="${y}" y2="${y}"/><text x="${L - 7}" y="${y + 4}" text-anchor="end">${pc(v)}</text>`; }
  for (const v of [30, 100, 300, 1000, 3000, 10000, 30000, 100000]) if (Math.log10(v) >= x0 && Math.log10(v) <= x1) o += `<line class="grid" x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${T + ph}"/><text x="${X(v)}" y="${T + ph + 16}" text-anchor="middle">${fmt(v)}</text>`;
  o += `<text class="axis" x="${w - R}" y="${h - 8}" text-anchor="end">${s.nicheX}</text><text class="axis" x="${L - 40}" y="${T - 14}">${s.nicheY}</text>`;
  if (sel.r100 <= ytop) { const y = Math.round(Y(sel.r100)) + 0.5; o += `<line class="ref" x1="${L}" x2="${w - R}" y1="${y}" y2="${y}"/><text class="axis" x="${w - R - 4}" y="${y - 5}" text-anchor="end">${s.nicheRef(pc(sel.r100))}</text>`; }
  const pts = rows.map((r) => ({ r, px: X(r.n), py: Y(r.r100), on: F.tags.includes(r.id) })).sort((a, b) => b.r.n - a.r.n);
  for (const p of pts) o += `<g role="button" tabindex="-1" aria-label="${esc(p.r.name)}, ${fmt(p.r.n)} ${s.games}, ${s.cols.r100} ${pc(p.r.r100)}" data-tip="${esc(s.nicheTip(p.r))}" data-tag="${p.r.id}"><circle class="hit" cx="${p.px}" cy="${p.py}" r="13"/><circle class="pt${p.on ? ' sel' : ''}" cx="${p.px}" cy="${p.py}" r="${p.on ? 7 : 5}"/></g>`;
  // label order: the chosen tags, then the most crowded, the most noticed, the least noticed, then whatever still fits
  const byY = [...pts].sort((a, b) => b.r.r100 - a.r.r100), want = [...new Set([...pts.filter((p) => p.on), ...pts.slice(0, 8), ...byY.slice(0, 8), ...byY.slice(-4), ...pts])], boxes = [];
  const hits = (b) => boxes.some((q) => b[0] < q[0] + q[2] && q[0] < b[0] + b[2] && b[1] < q[1] + q[3] && q[1] < b[1] + b[3]), dotIn = (b, self) => pts.some((p) => p !== self && p.px > b[0] - 5 && p.px < b[0] + b[2] + 5 && p.py > b[1] - 4 && p.py < b[1] + b[3] + 4);
  let placed = 0;
  for (const p of want) {
    if (placed >= 34) break; const tw = p.r.name.length * 6.4 + 4;
    for (const side of [1, -1]) { const b = [side > 0 ? p.px + 9 : p.px - 9 - tw, p.py - 8, tw, 15]; if (b[0] < L + 2 || b[0] + tw > w - R || hits(b) || dotIn(b, p)) continue; boxes.push(b); placed++; o += `<text class="plab" x="${side > 0 ? b[0] : b[0] + tw}" y="${p.py + 4}" text-anchor="${side > 0 ? 'start' : 'end'}">${esc(p.r.name)}</text>`; break; }
  }
  return o + '</svg>';
}
const twin = (id, head, rows) => { csvs[id] = [head, ...rows]; return `<div class="twin scroll" id="tw-${id}"><table class="t"><thead><tr>${head.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; };
const tools = (id, withTable) => `<div class="tools">${withTable ? `<button class="tool" data-twin="${id}">${t().table}</button>` : ''}<button class="tool" data-csv="${id}">${t().csv}</button></div>`;

// ------------------------------------------------------------ sections
function fillFilters() {
  const s = t(), X = x(), opt = (v, label, cur) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${esc(label)}</option>`, years = []; for (let y = 2026; y >= 2006; y--) years.push(y);
  $('#filters').innerHTML = `<div class="frow">
      <label>${s.genre}<select data-f="genre">${opt(-1, X.any, F.genre)}${ext.genres.map((g, k) => opt(k, genreName(g), F.genre)).join('')}</select></label>
      <label>${X.years}<select data-f="y0">${opt(0, X.from + ' …', F.y0)}${years.map((y) => opt(y, y, F.y0)).join('')}</select><select data-f="y1">${opt(0, X.to + ' …', F.y1)}${years.map((y) => opt(y, y, F.y1)).join('')}</select></label>
      <label>${X.price}<select data-f="price">${opt(-1, X.any, F.price)}${PRICES.map((p) => opt(p, p ? X.upTo(p) : X.free, F.price)).join('')}</select></label>
      <label>${X.play}<select data-f="play">${opt('', X.any, F.play)}${['single', 'multi', 'coop', 'local'].map((k) => opt(k, X[k], F.play)).join('')}</select></label>
      <label>${X.language}<select data-f="lang">${opt(-1, X.any, F.lang)}${LANG_PICK.map((n) => opt(ext.langs.indexOf(n), langName(n), F.lang)).join('')}</select></label>
      <label><input type="checkbox" data-f="adult"${F.adult ? ' checked' : ''}>${s.adult}</label>
    </div><div class="frow">
      ${F.tags.map((id, k) => `<button class="chip set" data-untag="${k}">${esc(ext.tags[id])} ×</button>`).join('')}
      ${F.tags.length < 3 ? `<span class="pick"><input id="tagq" type="search" placeholder="${s.tagq}" autocomplete="off" spellcheck="false"><ul id="tagsug"></ul></span>` : ''}
      <span class="pick"><input id="gameq" type="search" placeholder="${s.gameq}" autocomplete="off" spellcheck="false"><ul id="gamesug"></ul></span>
      ${lens.active() ? `<button class="chip clear" data-reset>${s.reset}</button>` : ''}<button class="chip" id="share">${s.copy}</button>
      <span class="sum">${s.sum(fmt(sel.n), fmt(baseStats().n))}</span>
    </div>`;
}
function fillOverview() {
  const s = t(), b = baseStats(), on = lens.active(), tile = (v, label, ref) => `<div class="tile"><b>${v}</b><span>${label}</span>${on ? `<em>${ref}</em>` : ''}</div>`;
  $('#ov').innerHTML = `<div class="tiles">${tile(fmt(sel.n), s.kN, s.shareOf(pc1(sel.n / b.n)))}${tile(pc(sel.lit), s.kLit, s.vs(pc(b.lit)))}${tile(pc(sel.r100), s.k100, s.vs(pc(b.r100)))}${tile(sel.medRev === null ? '–' : fmt(sel.medRev), s.kMed, s.vs(fmt(b.medRev)))}${tile(money(sel.medPrice), s.kPrice, s.vs(money(b.medPrice)))}${tile(sel.medPos === null ? '–' : sel.medPos + '%', s.kPos, s.vs(b.medPos + '%'))}</div>
    <p class="def">${s.counted(fmt(sel.counted), sel.n > sel.counted ? fmt(sel.n - sel.counted) : '')}</p>`;
}
function tagTable() {
  const s = t(), keys = ['name', 'n', 'lit', 'r100', 'r1000', 'medRev', 'medPrice', 'medPos'], k = ui.tagSort, q = ui.tagQ.trim().toLowerCase();
  const sorted = [...tagRows].sort((a, b) => (k === 'name' ? a.name.localeCompare(b.name) : (b[k] ?? -1) - (a[k] ?? -1))), rows = (q ? sorted.filter((r) => r.name.toLowerCase().includes(q)) : sorted).slice(0, 40);
  const cell = (r, c) => (c === 'name' ? `<button class="chip${F.tags.includes(r.id) ? ' set' : ''}" data-tag="${r.id}">${esc(r.name)}</button>` : c === 'n' ? fmt(r.n) : c === 'lit' ? pc(r.lit) : c === 'r100' ? `<i class="cellbar" style="width:${Math.round(r.r100 * 70)}px"></i>${pc(r.r100)}` : c === 'r1000' ? pc1(r.r1000) : c === 'medRev' ? (r.medRev === null ? '–' : fmt(r.medRev)) : c === 'medPrice' ? money(r.medPrice) : r.medPos === null ? '–' : r.medPos + '%');
  csvs.tags = [keys.map((c) => s.cols[c]), ...sorted.map((r) => [r.name, r.n, r.lit.toFixed(4), r.r100.toFixed(4), r.r1000.toFixed(4), r.medRev ?? '', r.medPrice ?? '', r.medPos ?? ''])];
  return `<table class="t"><thead><tr>${keys.map((c) => `<th data-tsort="${c}"${c === k ? ' class="on"' : ''}>${s.cols[c]}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${keys.map((c) => `<td>${cell(r, c)}</td>`).join('')}</tr>`).join('')}</tbody></table><p class="def">${s.showing(rows.length, tagRows.length)}</p>`;
}
function fillNiche() {
  const s = t();
  const brief = lang === 'zh' ? '越往右游戏越多，越往上达到 100 条评论的比例越高。点选标签筛选。' : 'Right means more games. Higher means a larger share reached 100 reviews. Select a dot to filter.';
  const detail = s.nicheD(Math.round((100 * ext.coverage.tagged) / ext.n), Math.round(taggedLit * 100), Math.round(baseStats().lit * 100));
  $('#niche').innerHTML = `<h2 id="nicheTitle">${s.nicheH(fmt(tagRows.filter((r) => r.counted >= 20).length))}</h2>${chartHelp(brief, `<p>${detail}</p>`)}${nicheChart()}`;
  const plot = $('#niche svg');
  if (plot) enablePlotKeys(plot, '[data-tag]');
  $('#tagsec').innerHTML = `<h3>${s.tagH}</h3><div class="tools" style="margin:.5rem 0 .8rem"><input id="tagfind" type="search" placeholder="${s.find}" value="${esc(ui.tagQ)}"></div><div class="scroll" id="tb-tags">${tagRows.length ? tagTable() : `<p class="empty">${s.nicheEmpty}</p>`}</div>${tools('tags', false)}`;
}
function fillDist() {
  const s = t(), yl = (r) => (r.y === 2005 ? s.early : r.y), lit = yrs.filter((r) => r.y >= 2006 && r.counted >= 5), peak = yrs.reduce((a, b) => (b.n > a.n ? b : a), yrs[0]), counted = Math.max(1, sel.counted);
  const card = (id, title, body, note, head, rows) => `<section class="fig"><h3 id="chart-${id}">${title}</h3>${body}${note ? `<p class="def">${note}</p>` : ''}${twin(id, head, rows)}${tools(id, true)}</section>`;
  $('#dist').innerHTML =
    card('years', s.d1, columns(yrs.map((r) => ({ x: yl(r), v: r.n, off: r.y === 2026, tip: `<b>${yl(r)}</b>${fmt(r.n)} ${s.games}${r.y === 2026 ? ' · ' + s.partial : ''}` })), { id: 'years', fmtV: (v) => fmt(v), labels: [yrs.indexOf(peak)], every: 3 }), '', [s.yearCol, s.cols.n], yrs.map((r) => [yl(r), r.n])) +
    card('lit', s.d2, lit.length > 1 ? line(lit.map((r) => ({ x: r.y, v: r.lit / r.counted, off: r.y === 2025, tip: `<b>${r.y}</b>${pc(r.lit / r.counted)} · ${s.of(fmt(r.lit), fmt(r.counted))}` })), { id: 'lit', fmtV: (v) => pc(v), labels: [0, lit.length - 1], every: 3 }) : `<p class="empty">${s.none}</p>`, s.d2n, [s.yearCol, s.cols.n, s.cols.lit], lit.map((r) => [r.y, r.counted, (r.lit / r.counted).toFixed(4)])) +
    card('price', s.d3, columns(bands.map((v, k) => ({ x: s.bands[k], v, tip: `<b>${s.bands[k]}</b>${fmt(v)} ${s.games} · ${pc(v / Math.max(1, sel.n))}` })), { id: 'price', fmtV: (v) => fmt(v), labels: [0, 1, 2, 3, 4, 5] }), '', [s.bandCol, s.cols.n], bands.map((v, k) => [s.bands[k], v])) +
    card('revs', s.d4, columns(buckets.map((v, k) => ({ x: s.buckets[k], v, tip: `<b>${s.buckets[k]}</b>${fmt(v)} ${s.games} · ${pc(v / counted)}`, label: pc(v / counted) })), { id: 'revs', fmtV: (v) => fmt(v), labels: [0, 1, 2, 3, 4, 5] }), s.d4n, [s.bucketCol, s.cols.n], buckets.map((v, k) => [s.buckets[k], v]));
}
// the game list: the matching games (or the well-rated / hidden-gem ones among them), sorted, filtered by name
function listIds() {
  if (listCache) return listCache; const q = ui.q.trim().toLowerCase(), k = ui.sort, dir = ui.dir;
  let a = F.lens === 'att' ? sel.ids : sel.ids.filter((i) => lens.hit(i)); if (q && lower) a = a.filter((i) => lower[i].includes(q));
  if (k === 'name') { a = [...a]; if (lower) a.sort((p, r) => (lower[p] < lower[r] ? -dir : lower[p] > lower[r] ? dir : 0)); return (listCache = a); }
  if (!keyCache[k]) { const kv = new Float64Array(ext.n); for (let i = 0; i < ext.n; i++) kv[i] = k === 'rev' ? (lens.fresh(i) ? d.rev[i] : -1) : k === 'pos' ? (lens.fresh(i) && d.rev[i] >= 10 ? wilson(d.pos[i], d.rev[i]) : -1) : k === 'price' ? d.price[i] : d.yearf[i]; keyCache[k] = kv; }
  const kv = keyCache[k]; // games with no value for the sort key always go last
  return (listCache = [...a].sort((p, r) => ((kv[p] < 0) !== (kv[r] < 0) ? (kv[p] < 0 ? 1 : -1) : dir * (kv[p] - kv[r]) || d.rev[r] - d.rev[p])));
}
function listBody() {
  const s = t(); if (!names) return `<p class="empty">${s.noNames}</p>`; const ids = listIds(), shown = ids.slice(0, ui.page), cols = ['name', 'year', 'price', 'rev', 'pos'];
  if (!ids.length) return `<p class="empty">${s.none}</p>`;
  return `<table class="t games"><thead><tr><th>${s.pin}</th>${cols.map((c) => `<th data-gsort="${c}" class="${c === 'name' ? 'g ' : ''}${c === ui.sort ? 'on' : ''}">${s.gcols[c]}</th>`).join('')}</tr></thead><tbody>${shown.map((i) => `<tr data-i="${i}"><td class="pin"><input type="checkbox" data-pin="${i}"${pins.includes(i) ? ' checked' : ''} aria-label="${s.pin}"></td><td class="g"><div><img loading="lazy" src="${esc(cover(i))}" alt=""><span><b>${esc(names[i])}</b><small>${tagLine(i)}</small></span></div></td><td>${Math.floor(d.yearf[i])}</td><td>${money(d.price[i] / 100)}</td><td>${revOf(i)}</td><td>${posOf(i)}</td></tr>`).join('')}</tbody></table>
    ${ids.length > shown.length ? `<div class="tools"><button class="tool" data-more>${s.more(fmt(Math.min(50, ids.length - shown.length)))}</button></div>` : ''}`;
}
function fillList() { $('#listhead').textContent = t().listH(names ? fmt(listIds().length) : '…'); $('#tb-games').innerHTML = listBody(); }
function fillGames() {
  const s = t(), note = F.lens === 'gem' ? s.modeNote.gem(F.gemCap) : s.modeNote[F.lens];
  $('#games').innerHTML = `<h2 id="listhead"></h2><div class="tools" style="margin:.5rem 0 .8rem"><div class="seg" role="group">${['att', 'rating', 'gem'].map((k) => `<button data-mode="${k}"${F.lens === k ? ' class="on"' : ''}>${s.mode[k]}</button>`).join('')}</div>
    ${F.lens === 'gem' ? `<select data-f="gemCap" class="tool">${GEM_CAPS.map((c) => `<option value="${c}"${c === F.gemCap ? ' selected' : ''}>${s.capOpt(fmt(c))}</option>`).join('')}</select>` : ''}<input id="listq" type="search" placeholder="${s.listq}" value="${esc(ui.q)}"></div>
    ${note ? `<p class="sub">${note}</p>` : ''}<div class="scroll" id="tb-games"></div><p class="def">${s.posNote}</p>${tools('games', false)}`;
  fillList();
}
function fillCompare() {
  const s = t(), el = $('#cmp'), on = lens.active(); if (!pins.length || !names) { el.innerHTML = ''; return; }
  const cell = (v, p) => `<td>${v}${p === null ? '' : `<small>${s.above(Math.round(p * 100))}</small>`}</td>`;
  el.innerHTML = `<section class="fig"><h2>${s.cmpH}</h2><p class="sub">${s.cmpS(fmt(sel.n), on)}</p><div class="scroll"><table class="t games"><thead><tr><th class="g">${s.gcols.name}</th><th>${s.gcols.year}</th><th>${s.gcols.price}</th><th>${s.gcols.rev}</th><th>${s.gcols.pos}</th><th></th></tr></thead><tbody>${pins.map((i, k) => { const sd = lens.standing(i, sel); return `<tr data-i="${i}"><td class="g"><div><img loading="lazy" src="${esc(cover(i))}" alt=""><span><b><i class="pn">${k + 1}</i>${esc(names[i])}</b><small>${tagLine(i)}</small></span></div></td><td>${Math.floor(d.yearf[i])}</td>${cell(money(d.price[i] / 100), sd.price)}${cell(revOf(i), sd.rev)}${cell(posOf(i), sd.pos)}<td><button class="chip" data-unpin="${i}">${s.remove}</button></td></tr>`; }).join('')}</tbody></table></div></section>`;
}
function fillDrawer() {
  const el = $('#drawer'), i = ui.open, s = t(); if (i < 0 || !names) { el.classList.remove('on'); return; }
  const f = ext.d.feat[i], FB = lens.FB, tags = lens.tagsOf(i), sd = lens.standing(i, sel), lb = (n) => (ext.d.lang[i] & (2 ** ext.langs.indexOf(n))) !== 0, lines = [], r = (v) => Math.round(v * 100);
  if (sd.rev !== null) lines.push(s.sRev(r(sd.rev))); if (sd.pos !== null) lines.push(s.sPos(r(sd.pos))); if (sd.price !== null) lines.push(s.sPrice(r(sd.price)));
  const plats = [f & FB.windows ? 'Windows' : '', f & FB.mac ? 'macOS' : '', f & FB.linux ? 'Linux' : ''].filter(Boolean).join(' / '), sim = tags.length ? lens.similar(i, 10) : [];
  el.innerHTML = `<button class="chip x" data-close>${s.close} ×</button><img class="cover" src="${esc(cover(i))}" alt=""><h3>${esc(names[i])}</h3>
    <p class="meta">${[Math.floor(d.yearf[i]), money(d.price[i] / 100), lens.fresh(i) ? s.revs(fmt(d.rev[i])) : '', posOf(i) !== '–' ? posOf(i) : ''].filter(Boolean).join(' · ')}</p>
    ${lens.fresh(i) ? '' : `<p class="warn">${s.cutoff}</p>`}<p class="desc"></p><p class="by"></p>
    <div class="chips">${tags.map((tg) => `<button class="chip${F.tags.includes(tg) ? ' set' : ''}" data-tag="${tg}">${esc(ext.tags[tg])}</button>`).join('')}</div>
    <p class="meta">${[plats, s.langs(ext.d.nlang[i]), lb('Simplified Chinese') || lb('Traditional Chinese') ? s.zh : s.noZh].filter(Boolean).join(' · ')}</p>
    <h4>${s.stand(fmt(sel.n), lens.active())}</h4><ul>${lines.map((l) => `<li>${l}</li>`).join('')}</ul>
    <div class="acts"><label class="tool"><input type="checkbox" data-pin="${i}"${pins.includes(i) ? ' checked' : ''}> ${s.pin}</label>${tags.length ? `<button class="tool" data-niche="${i}">${s.niche}</button>` : ''}<a class="tool" target="_blank" rel="noopener" href="https://store.steampowered.com/app/${d.appid[i]}">${s.steam}</a><a class="tool" href="index.html#map?g=${d.appid[i]}">${s.onMap}</a></div>
    <h4>${s.similar}</h4>${sim.length ? `<p class="meta">${s.simNote}</p><div class="sim">${sim.map((q) => `<button data-open="${q.i}"><span style="color:var(--ink)">${esc(names[q.i])}</span><span>${Math.floor(d.yearf[q.i])} · ${revOf(q.i)}</span></button>`).join('')}</div>` : `<p class="meta">${s.noTags}</p>`}`;
  el.classList.add('on'); el.scrollTop = 0;
  detail(i).then(([desc, devs, pubs]) => { if (ui.open !== i) return; el.querySelector('.desc').textContent = desc; el.querySelector('.by').textContent = [devs.length ? `${s.by} ${devs.join(', ')}` : '', pubs && pubs.length ? `${s.pub} ${pubs.join(', ')}` : ''].filter(Boolean).join(' · '); }).catch(() => {});
}
function shell() {
  const s = t();
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'; document.title = s.doc; $('#home').textContent = s.home; $('#tomap').textContent = s.tomap;
  for (const b of document.querySelectorAll('#lang button')) b.classList.toggle('on', b.dataset.lang === lang);
  csvs.conc = [['', s.cols.n, '%'], ...conc.map((c) => [s.top(c.p), c.k, c.share.toFixed(4)])];
  $('#page').innerHTML = `<h1>${s.h1}</h1><p class="lede">${s.lede}</p>
    <div class="presets"><span>${s.ask}</span><button data-preset="crowd">${s.p1}</button><button data-preset="gems">${s.p2}</button><button data-preset="rivals">${s.p3}</button></div>
    <div id="filters"></div>
    <h2 class="sec">${s.s1}</h2><div id="ov"></div>
    <h2 class="sec" id="sec-niche">${s.s2}</h2><section class="fig" id="niche"></section><section class="fig" id="tagsec"></section>
    <h2 class="sec">${s.s3}</h2><div class="grid2" id="dist"></div>
    <h2 class="sec" id="sec-games">${s.s4}</h2><div id="cmp"></div><section class="fig" id="games"></section>
    <h2 class="sec">${s.s5}</h2>
    <section class="fig"><h2>${s.concH(Math.round(conc[1].share * 100))}</h2><p class="sub">${s.concS}</p><div class="hb">${conc.map((c) => `<span>${s.top(c.p)}</span><div class="track" data-tip="<b>${s.top(c.p)}</b>${fmt(c.k)} ${s.games} · ${pc1(c.share)}"><div class="fill" style="width:${(c.share * 100).toFixed(1)}%"></div></div><span class="v">${pc1(c.share)}</span>`).join('')}</div>${tools('conc', false)}</section>
    <section class="fig"><h2>${s.cav}</h2><ul class="caveats">${s.caveats(ext.snapshot, ext).map((c) => `<li>${c}</li>`).join('')}</ul></section>
    <footer>${s.foot}</footer>`;
}
function sync() {
  const fq = lens.toQuery(), q = [...fq]; if (ui.sort !== 'rev' || ui.dir !== -1) q.push(`sort=${ui.sort}${ui.dir > 0 ? '+' : '-'}`);
  if (pins.length) q.push('pins=' + pins.map((i) => d.appid[i]).join(',')); if (ui.open >= 0) q.push('g=' + d.appid[ui.open]);
  history.replaceState(null, '', location.pathname + (q.length ? '#' + q.join('&') : '')); $('#tomap').href = 'index.html#map' + (fq.length ? '?' + fq.join('&') : '');
}
function update() { compute(); ui.page = 50; fillFilters(); fillOverview(); fillNiche(); fillDist(); fillCompare(); fillGames(); fillDrawer(); sync(); }
const toggleTag = (id) => { const k = F.tags.indexOf(id); if (k >= 0) F.tags.splice(k, 1); else { if (F.tags.length >= 3) F.tags.shift(); F.tags.push(id); } update(); };
const togglePin = (i) => { const k = pins.indexOf(i); if (k >= 0) pins.splice(k, 1); else { if (pins.length >= 6) pins.shift(); pins.push(i); } fillCompare(); fillList(); fillDrawer(); sync(); };
function nicheOf(i) { // filter down to a game's niche; if two tags leave too few games to compare, keep the more common one
  lens.reset(); F.tags = nicheTags(i); lens.recompute(); if (lens.matched().length < MIN_TAG && F.tags.length > 1) F.tags = [F.tags[1]];
  if (!pins.includes(i)) { if (pins.length >= 6) pins.shift(); pins.push(i); } ui.open = i; update();
}

async function main() {
  $('#wait').textContent = t().wait;
  const [meta, buf, e] = await Promise.all([fetch('data/meta.json').then((r) => r.json()), fetch('data/cols.bin').then((r) => r.arrayBuffer()), loadExt()]);
  ext = e; d = readCols(meta, buf); lens = createLens(d, ext); F = lens.F;
  const idxOf = new Map(); for (let i = 0; i < ext.n; i++) idxOf.set(d.appid[i], i);
  const p = new URLSearchParams(location.hash.slice(1)); lens.fromQuery(p);
  const so = /^(name|year|price|rev|pos)([+-])$/.exec(p.get('sort') || ''); if (so) { ui.sort = so[1]; ui.dir = so[2] === '+' ? 1 : -1; }
  for (const a of (p.get('pins') || '').split(',')) { const i = idxOf.get(+a); if (i !== undefined && pins.length < 6) pins.push(i); }
  const g = idxOf.get(+p.get('g')); if (g !== undefined) ui.open = g;
  wholeSteam(); shell(); update();
  fetch('data/names.json').then((r) => r.json()).then((nm) => { names = nm.names; hdr = nm.hdr; lower = names.map((s) => s.toLowerCase()); listCache = null; fillCompare(); fillList(); fillDrawer(); });

  for (const b of document.querySelectorAll('#lang button')) b.addEventListener('click', () => { setLang(b.dataset.lang); shell(); update(); });
  const tt = $('#tt');
  document.addEventListener('pointermove', (ev) => { const el = ev.target.closest('[data-tip]'); if (!el) { tt.style.opacity = 0; return; } tt.innerHTML = el.dataset.tip; tt.style.opacity = 1; tt.style.transform = `translate(${Math.min(ev.clientX + 14, innerWidth - 300)}px,${ev.clientY + 16}px)`; });
  document.addEventListener('change', (ev) => {
    const el = ev.target, k = el.dataset.f; if (el.dataset.pin) return togglePin(+el.dataset.pin); if (!k) return;
    if (k === 'adult') F.adult = el.checked; else if (k === 'plat' || k === 'play') F[k] = el.value; else F[k] = +el.value;
    if (F.y0 && F.y1 && F.y0 > F.y1) [F.y0, F.y1] = [F.y1, F.y0]; update();
  });
  const gameOrder = () => keyCache.order || (keyCache.order = Array.from({ length: ext.n }, (_, i) => i).sort((a, b) => d.rev[b] - d.rev[a]));
  document.addEventListener('input', (ev) => {
    const el = ev.target, v = el.value.trim().toLowerCase();
    if (el.id === 'tagfind') { ui.tagQ = el.value; $('#tb-tags').innerHTML = tagTable(); }
    else if (el.id === 'listq') { ui.q = el.value; ui.page = 50; listCache = null; fillList(); }
    else if (el.id === 'tagq') { const out = []; for (let k = 0; v && k < ext.tags.length && out.length < 8; k++) if (!F.tags.includes(k) && ext.tags[k].toLowerCase().includes(v)) out.push(`<li data-tag="${k}"><b>${esc(ext.tags[k])}</b><span>${fmt(ext.tagCounts[k])}</span></li>`); $('#tagsug').innerHTML = out.join(''); }
    else if (el.id === 'gameq') { const out = []; if (lower && v.length >= 2) for (const i of gameOrder()) { if (!lower[i].includes(v) || (!F.adult && lens.adult(i))) continue; out.push(`<li data-game="${i}"><b>${esc(names[i])}</b><span>${Math.floor(d.yearf[i])}</span></li>`); if (out.length === 7) break; } $('#gamesug').innerHTML = out.join(''); }
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && ui.open >= 0) { ui.open = -1; fillDrawer(); sync(); } if (ev.key === 'Enter' && (ev.target.id === 'tagq' || ev.target.id === 'gameq')) { const li = ev.target.parentElement.querySelector('li'); if (li) li.click(); } });
  document.addEventListener('click', (ev) => {
    if (ev.target.matches('input[type=checkbox]') || ev.target.closest('label')) return; // boxes report through "change"
    const el = ev.target.closest('[data-preset],[data-reset],[data-untag],[data-tag],[data-game],[data-tsort],[data-gsort],[data-more],[data-mode],[data-unpin],[data-open],[data-close],[data-niche],[data-csv],[data-twin],#share,tr[data-i]'); if (!el) return;
    const ds = el.dataset;
    if (ds.preset === 'crowd') { lens.reset(); F.lens = 'att'; update(); $('#sec-niche').scrollIntoView({ behavior: 'smooth' }); }
    else if (ds.preset === 'gems') { lens.reset(); F.price = 10; F.lens = 'gem'; ui.sort = 'pos'; ui.dir = -1; update(); $('#sec-games').scrollIntoView({ behavior: 'smooth' }); }
    else if (ds.preset === 'rivals') { scrollTo({ top: 0, behavior: 'smooth' }); $('#gameq').focus(); }
    else if ('reset' in ds) { lens.reset(); update(); }
    else if (ds.untag) { F.tags.splice(+ds.untag, 1); update(); }
    else if (ds.tag) toggleTag(+ds.tag);
    else if (ds.game) nicheOf(+ds.game);
    else if (ds.niche) nicheOf(+ds.niche);
    else if (ds.tsort) { ui.tagSort = ds.tsort; $('#tb-tags').innerHTML = tagTable(); }
    else if (ds.gsort) { if (ui.sort === ds.gsort) ui.dir = -ui.dir; else { ui.sort = ds.gsort; ui.dir = ds.gsort === 'name' || ds.gsort === 'price' ? 1 : -1; } ui.page = 50; listCache = null; fillList(); sync(); }
    else if ('more' in ds) { ui.page += 50; $('#tb-games').innerHTML = listBody(); }
    else if (ds.mode) { F.lens = ds.mode; listCache = null; ui.page = 50; fillGames(); sync(); }
    else if (ds.unpin) togglePin(+ds.unpin);
    else if (ds.open) { ui.open = +ds.open; fillDrawer(); sync(); }
    else if ('close' in ds) { ui.open = -1; fillDrawer(); sync(); }
    else if (ds.twin) { const on = $('#tw-' + ds.twin).classList.toggle('on'); el.textContent = on ? t().hide : t().table; }
    else if (ds.csv) {
      if (ds.csv === 'games') { const s = t().gcols; csvs.games = [['appid', s.name, s.year, s.price, s.rev, s.pos, t().cols.name], ...listIds().map((i) => [d.appid[i], names ? names[i] : '', Math.floor(d.yearf[i]), (d.price[i] / 100).toFixed(2), lens.fresh(i) ? d.rev[i] : '', lens.fresh(i) && d.rev[i] >= 10 ? d.pos[i] : '', lens.tagsOf(i).map((tg) => ext.tags[tg]).join('; ')])]; }
      const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csvs[ds.csv].map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv' })); a.download = `city-of-steam-${ds.csv}.csv`; a.click();
    }
    else if (el.id === 'share') { navigator.clipboard.writeText(location.href).then(() => { el.textContent = t().copied; setTimeout(() => { el.textContent = t().copy; }, 1500); }, () => prompt(t().copy, location.href)); }
    else if (el.matches('tr[data-i]')) { ui.open = +ds.i; fillDrawer(); sync(); }
  });
}
main().catch((e) => { console.error(e); $('#page').textContent = 'Failed to load: ' + e.message; });
