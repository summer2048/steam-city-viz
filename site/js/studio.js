// Plan a game, Find a game and the likes they share, on top of the per-game table (gamedb.js).
// Ported from steam-galaxy-viz scripts/studio.js (local working copy, 2026-12-07): the analysis, the wording and the rules
// are the Galaxy's; the city keeps its own map (the Game Tag Atlas) as the third mode, "Stroll", and its own paper look.
import GameDB from './gamedb.js';
import { lang } from './draw.js';
import { ringChart } from './studio-ring.js?v=10';
import { chartName, chartHelp, enablePlotKeys } from './chart-ui.js?v=2';

const BASE = 'data/studio/';
const tx = (zh, en) => lang === 'zh' ? zh : en;
const chart = id => chartName(id, tx);
const FREE = () => tx('免费', 'Free');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = v => v.toLocaleString('en-US');
const pct = (v, d = 0) => v == null ? '—' : (v * 100).toFixed(d) + '%';
const money = v => v == null ? '—' : '$' + (+v).toFixed(2);
const fmtK = v => v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1000 ? Math.round(v / 1000) + 'k' : String(v);
const row = (k, v) => `<div class="r"><span>${k}</span><span>${v}</span></div>`;
const note = s => `<div class="r note"><span>${s}</span><span></span></div>`;
const $ = id => document.getElementById(id);

// tag families (the Galaxy's "worlds"), from its tag_families.csv; colours chosen for the city's paper
const FAMILIES = [
  { key: 'strategy', zh: '策略与模拟', en: 'Strategy & Simulation', c: '#2e6f86' },
  { key: 'narrative', zh: '叙事与冒险', en: 'Story & Adventure', c: '#b55d36' },
  { key: 'social', zh: '多人与社交', en: 'Multiplayer & Social', c: '#3d8a6f' },
  { key: 'theme', zh: '题材与美术', en: 'Theme & Art', c: '#b08332' },
  { key: 'rpg', zh: 'RPG 与成长', en: 'RPG & Progression', c: '#8e4a6e' },
  { key: 'cozy', zh: '休闲与解谜', en: 'Casual & Puzzle', c: '#6f8f3a' },
  { key: 'dark', zh: '恐怖与黑暗', en: 'Horror & Dark', c: '#5d5a9a' },
  { key: 'action', zh: '动作与竞技', en: 'Action & Competitive', c: '#a23e3e' },
  { key: 'other', zh: '通用', en: 'General', c: '#8b8f86' },
];
const FBY = Object.fromEntries(FAMILIES.map(f => [f.key, f]));
const famName = f => tx(f.zh, f.en);

export function createStudio(host) {
  // T: the tags that stand on the map (one pavilion each), keyed by Steam tag name
  const T = {};
  for (const t of host.tags) T[t.tag] = { id: t.id, n: t.count, zh: t.tagZh, name: t.name };
  let FAM = {}, COVERS = new Set();
  const famOf = t => FBY[FAM[t] || 'other'] || FBY.other;
  const famColor = f => f.c;
  const tagLabel = t => lang === 'zh' && T[t]?.zh ? T[t].zh : t;
  const meta = fetch(BASE + 'meta.json').then(r => { if (!r.ok) throw Error('meta ' + r.status); return r.json(); })
    .then(m => { FAM = m.families || {}; COVERS = new Set(m.covers || []); }).catch(e => console.warn('studio meta', e));

  const DEFS = { r: 'hit', o: 'hit_o', g: 'hit_g' };
  const defTxt = () => ({
    r: tx('拿到 500+ 条评价', 'reach 500+ reviews'), o: tx('持有量区间上限达到 20 万+', 'reach 200k+ owners (top of the owner band)'), g: tx('按上限估算的流水达到 $100 万+', 'gross an estimated $1M+ (upper bound: owner band top × list price)'),
  })[S.sm];
  const ST_SM = () => [
    { k: 'r', t: tx('评价 ≥ 500', 'Reviews ≥ 500'), s: tx('至少 500 条 Steam 评价', 'At least 500 Steam reviews') },
    { k: 'o', t: tx('持有量上限 ≥ 20 万', 'Owners ≥ 200k (band top)'), s: tx('SteamSpy 持有量区间上限 ≥ 20 万', 'Top of the SteamSpy owner band ≥ 200k') },
    { k: 'g', t: tx('估算流水 ≥ $100 万', 'Est. gross ≥ $1M'), s: tx('持有量上限 × 原价 ≥ $100 万（未扣分成与折扣，是上限估计）', "Owner upper bound × list price ≥ $1M (before Steam's cut and discounts, an upper bound)") },
  ];
  const PRESETS = [['Farming Sim'], ['Card Game'], ['Deckbuilding', 'Rogue-lite'], ['Cozy', 'Farming Sim'], ['Survival', 'Open World'], ['Puzzle'], ['Visual Novel']];
  const S = { open: false, mode: 'dev', view: 'lane', combo: ['Farming Sim'], sm: 'r' };
  const comboName = () => S.combo.map(tagLabel).join(' + ');
  // Likes, kept in the browser. localStorage may be missing or throw (private windows); the in-memory copy keeps the session working.
  // The key differs from the Galaxy's, which lives on the same github.io origin, so the two sites keep separate lists.
  const WATCH_KEY = 'city-likes', WATCH_MAX = 30;
  let watchMem = null, onLikes = () => {};
  const watch = {
    get() {
      if (watchMem) return { tags: watchMem.tags.slice(), games: watchMem.games.slice() };
      let v = {}; try { v = JSON.parse(localStorage.getItem(WATCH_KEY) || '{}') || {}; } catch (e) { v = {}; }
      watchMem = { tags: (Array.isArray(v.tags) ? v.tags : []).filter(t => typeof t === 'string'), games: (Array.isArray(v.games) ? v.games : []).map(Number).filter(Number.isFinite) };
      return watch.get();
    },
    has(kind, id) { return watch.get()[kind].includes(id); },
    toggle(kind, id) {
      const v = watch.get(), a = v[kind], i = a.indexOf(id);
      if (i >= 0) a.splice(i, 1); else a.unshift(id);
      v[kind] = a.slice(0, WATCH_MAX); watchMem = v;
      try { localStorage.setItem(WATCH_KEY, JSON.stringify(v)); } catch (e) {}
      onLikes();
      return i < 0;
    },
  };
  // what Studio filled in by itself; only these untouched defaults are replaced by the likes on the next open
  const DEFAULT_COMBO = S.combo.slice();
  let autoDev = null, autoPlayer = '[[],null]';   // null: nothing filled in yet, so the built-in default counts as untouched
  let DB = null, dbLoad = null, root = null, tagList = null, opener = null;
  const DB_TAG_OK = t => !!T[t];

  // The table is 9.5 MB, so it loads on first need: opening Plan or Find, a liked game, a game search, or a cover metric.
  function ensureDB() {
    if (DB) return Promise.resolve(DB);
    return dbLoad || (dbLoad = Promise.all([fetch(BASE + 'games.json').then(r => { if (!r.ok) throw Error('games ' + r.status); return r.json(); }), meta])
      .then(([raw]) => {
        DB = GameDB.open(raw);
        const out = new Set(raw.outcome);
        tagList = DB.tags.filter(t => !out.has(t) && DB.withTags([t]).length >= 30).sort((a, b) => a.localeCompare(b));
        return DB;
      }).catch(e => { dbLoad = null; throw e; }));
  }
  const def = () => DEFS[S.sm];
  const mktCache = {};   // market rate (tagged games, 2018–2024) per definition
  const mkt = () => mktCache[S.sm] ??= DB.rate(DB.where({ scope: true }), def()).rate;
  const times = v => v == null || !isFinite(v) ? '—' : (v >= 10 ? v.toFixed(0) : v.toFixed(2)) + '×';
  const pc = (v, d = 1) => v == null ? '—' : (v * 100).toFixed(v < .01 && v > 0 ? 2 : d) + '%';
  const medianOf = v => !v.length ? null : v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;   // v sorted
  const tagColor = t => T[t] || FAM[t] ? famColor(famOf(t)) : FBY.other.c;
  const coverUrl = appid => COVERS.has(appid) ? 'data/tag-atlas/covers/' + appid + '.webp' : 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/' + appid + '/header.jpg';
  // the atlas's own cover if it ships one, otherwise Steam's store header; the name underneath shows if neither loads
  const coverHtml = g => `<div class="ph">${esc(g.n)}</div><img src="${coverUrl(g.appid)}" alt="" loading="lazy" draggable="false">`;

  // ---------- the shared blue / red ocean rule (Galaxy issue 023): each tag judged only against its own family ----------
  const OCEAN_FAM = t => T[t] && FAM[t] && FAM[t] !== 'other' ? FAM[t] : null;   // generic tags and tags off the map are not judged
  const ocCache = {};
  const oceans = (d = 'hit') => ocCache[d] ??= DB.oceans(d, OCEAN_FAM);
  const OCEAN = { blue: () => tx('蓝海候选', 'Blue-ocean candidate'), red: () => tx('红海风险', 'Red-ocean risk'), busy: () => tx('拥挤但表现强', 'Crowded but strong'),
    quiet: () => tx('关注有限', 'Little attention'), mixed: () => tx('证据混合', 'Mixed evidence'), thin: () => tx('证据不足', 'Not enough evidence') };
  const OCEAN_GOAL = { hit: () => tx('达到 500 条评价', 'reached 500 reviews'), hit_o: () => tx('持有量上限达到 20 万', 'reached 200k owners (band top)'), hit_g: () => tx('估算流水达到 $100 万', 'reached an estimated $1M gross') };
  function oceanWhy(o, d = 'hit') {
    const R = o.ref, f = famName(famOf(o.tag)), per = Math.round(o.rate * 100), goal = (OCEAN_GOAL[d] || OCEAN_GOAL.hit)();
    const count = tx(`${fmt(o.n)} 款中有 ${fmt(o.hits)} 款${goal}（${pct(o.hits / o.n, 1)}）。`, `${fmt(o.hits)} of ${fmt(o.n)} games ${goal} (${pct(o.hits / o.n, 1)}).`);
    const range = tx(`按发行年份校正后约每百款 ${per} 款（95% 区间 ${pct(o.lo, 1)}–${pct(o.hi, 1)}）。`, ` Year-adjusted, about ${per} in 100 (95% range ${pct(o.lo, 1)}–${pct(o.hi, 1)}).`);
    if (o.cls === 'thin') return count + range + (o.n < 40 ? tx('游戏少于 40 款，不做判断。', 'Fewer than 40 games, so no call is made.') : tx(`「${f}」里可比较的标签不到 8 个，没有参照，不做判断。`, `${f} has fewer than 8 comparable tags, so there is nothing to judge it against.`));
    const pos = (v, lo, hi) => v <= lo ? tx('偏低', 'low') : v >= hi ? tx('偏高', 'high') : tx('中等', 'middling');
    return count + tx(`按发行年份校正后，约每百款 ${per} 款（95% 区间 ${pct(o.lo, 1)}–${pct(o.hi, 1)}；「${f}」${R.peers} 个标签的中位 ${pct(R.rateMed, 1)}，上四分位 ${pct(R.rateHi, 1)}）。2022–24 新作份额 ${pct(o.supply, 2)}，在同类中${pos(o.supply, R.supLo, R.supHi)}（四分位 ${pct(R.supLo, 2)}–${pct(R.supHi, 2)}）；典型作品的评价数排在同年游戏的第 ${Math.round(o.attention * 100)} 百分位（同类中位 ${Math.round(R.attMed * 100)}）。`,
      ` Year-adjusted, about ${per} in 100 (95% range ${pct(o.lo, 1)}–${pct(o.hi, 1)}; median of the ${R.peers} ${f} tags ${pct(R.rateMed, 1)}, upper quartile ${pct(R.rateHi, 1)}). Its share of 2022–24 releases, ${pct(o.supply, 2)}, is ${pos(o.supply, R.supLo, R.supHi)} for its kind (quartiles ${pct(R.supLo, 2)}–${pct(R.supHi, 2)}); its typical game ranks at the ${Math.round(o.attention * 100)}th percentile of same-year games by reviews (family median ${Math.round(R.attMed * 100)}).`);
  }

  // ---------- tooltip ----------
  const tip = document.createElement('div'); tip.id = 'stTip'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip);
  function showTip(e, html) {
    tip.innerHTML = html; tip.classList.add('on');
    const r = tip.getBoundingClientRect(), x = e.clientX + 16 + r.width > innerWidth - 8 ? e.clientX - 16 - r.width : e.clientX + 16;
    tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, Math.min(innerHeight - r.height - 8, e.clientY + 14)) + 'px';
  }
  const hideTip = () => tip.classList.remove('on');

  // Notify the shared stage slider only when the destination changes.
  function syncMode(off) {
    const mode = off ? undefined : S.open ? S.mode : 'map';
    if (document.body.dataset.cityMode === mode) return;
    if (mode) document.body.dataset.cityMode = mode;
    else delete document.body.dataset.cityMode;
    host.onMode?.(mode);
  }
  function setMode(m) {
    closeDrawer();
    if (m === 'map') { if (S.open) close(); return; }
    if (!S.open) { open({ view: m === 'player' ? 'player' : 'lane' }); return; }
    if (S.mode !== m) { S.mode = m; syncMode(); if (DB) { watchDefaults(); if (S.mode === 'dev') fixCombo(); render(); } else header(); root.scrollTop = 0; }
  }
  // ---------- shell ----------
  function build() {
    root = document.createElement('div'); root.id = 'studio'; root.setAttribute('role', 'region');
    root.innerHTML = `<header class="st-top"><div class="st-brand"><span class="kicker" id="stKick"></span><b id="stTitle"></b></div>
        <div class="st-smw"><span class="st-seg-l" id="stSML"></span><div class="st-seg" id="stSM" role="group"></div></div></header>
      <div class="st-wrap"><nav class="st-steps" id="stSteps"></nav><div id="stBody"></div></div>`;
    document.body.appendChild(root);
    $('stSM').onclick = e => { const b = e.target.closest('button[data-k]'); if (b) { S.sm = b.dataset.k; render(); root.querySelector(`[data-k="${S.sm}"]`).focus({ preventScroll: true }); } };
    $('stSteps').onclick = e => {
      const b = e.target.closest('button[data-v]');
      if (!b || b.disabled) return;
      const step = b.dataset.v;
      S.view = step === 'plan' || step === 'start' ? step : 'lane';
      render(step);
      root.scrollTop = 0;
      if (step !== 'plan') $('stQ')?.focus({ preventScroll: true });
    };
    root.addEventListener('scroll', hideTip, { passive: true });
    root.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);   // the name underneath shows instead
    root.addEventListener('click', e => { if (e.target.closest('[data-retry]')) open(); });
    root.addEventListener('dragstart', e => { const s = e.target.closest?.('[data-drag-like]'); if (s) startDrag(e, s.dataset.dragLike, s.closest('#stIn') ? 'basis' : 'studio'); });
    root.addEventListener('dragover', e => { const z = e.target.closest?.('#stIn'); if (z) over(e, z); });   // step 1 of Find, or of Plan
    root.addEventListener('dragleave', e => { const z = e.target.closest?.('#stIn'); if (z) leave(e, z); });
    root.addEventListener('drop', e => { const z = e.target.closest?.('#stIn'); if (!z || !carries(e)) return; e.preventDefault(); const spec = e.dataTransfer.getData(DRAG); dragDone(); useDropped(spec); });
    // charts are laid out for the width they were drawn at, so any real width change redraws them
    let lastW = innerWidth, rt = 0;
    addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (Math.abs(innerWidth - lastW) < 24) return; lastW = innerWidth; if (S.open && DB) rerenderKeepingInput(); }, 150); });
    root.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.target.closest('input')) { e.stopPropagation(); close(); } });   // one Esc: back to the map, selection intact
    header();
  }
  function header() {
    if (!root) return;
    $('stKick').textContent = S.mode === 'player' ? tx('03　玩家', '03　Players') : tx('03　开发者', '03　Developers');
    $('stSM').parentElement.hidden = S.mode === 'player';
    $('stTitle').textContent = S.mode === 'player' ? tx('找游戏玩', 'Find a game') : tx('做一款游戏', 'Plan a game');
    $('stSML').textContent = tx('成功 =', 'Success =');
    $('stSM').setAttribute('aria-label', tx('成功的定义', 'What counts as success'));
    $('stSM').innerHTML = ST_SM().map(m => `<button type="button" data-k="${m.k}" aria-pressed="${m.k === S.sm}" title="${esc(m.s)}" class="${m.k === S.sm ? 'on' : ''}">${m.t}</button>`).join('');
    root.setAttribute('aria-label', $('stTitle').textContent);
  }
  function open(opts = {}) {
    if (!root) build();
    if (opts.combo) S.combo = opts.combo.slice();
    if (opts.add && !S.combo.includes(opts.add)) S.combo.push(opts.add);
    if (typeof opts.plans === 'string' && /^[ABC]\d\d(-[ABC]\d\d){0,2}$/.test(opts.plans)) {   // older links have no plan segment and keep the defaults
      const ps = opts.plans.split('-').map((c, i) => ({ name: 'ABC'[i], price: Math.min(+c[1], PRICE_T().length - 1), lt: Math.min(+c[2], LANG_T().length - 1) }));
      S.plans = ps; S.active = Math.min(Math.max(0, +opts.active || 0), ps.length - 1);
    }
    if (opts.view === 'player') S.mode = 'player'; else if (opts.view) { S.view = opts.view === 'plan' || opts.view === 'start' ? opts.view : 'lane'; S.mode = 'dev'; }
    S.sm = opts.sm && DEFS[opts.sm] ? opts.sm : S.sm || 'r'; S.open = true;
    if (!root.contains(document.activeElement)) opener = document.activeElement;
    document.body.classList.add('studio-open'); hideTip(); header(); syncMode(); host.onStudio?.(true);
    if (typeof opts.dims === 'string' && /^(-|[tprgl]+)$/.test(opts.dims)) for (const [c, k] of Object.entries(DIM_KEYS)) S.dims[k] = opts.dims.includes(c);
    if ('ptags' in opts) S.ptags = (opts.ptags || []).filter(DB_TAG_OK);
    const explicit = opts.combo || opts.add || opts.seedAppids || 'ptags' in opts;
    const go = () => { if (!explicit) watchDefaults(); if (S.mode === 'dev') fixCombo(); if (opts.seedAppids) S.seeds = opts.seedAppids.map(rowOfAppid).filter(r => r != null); if (explicit) { if (S.mode === 'dev') autoDev = 'link'; else autoPlayer = 'link'; } /* a link's choice is never replaced by the likes */ S.pick = null; render(); };
    if (!DB) {
      $('stBody').innerHTML = `<div class="st-loading">${tx('正在载入 83,353 款游戏…', 'Loading 83,353 games…')}</div>`; $('stSteps').style.display = 'none';
      ensureDB().then(() => { if (S.open) go(); drawSide(); }).catch(() => { if (S.open) $('stBody').innerHTML = `<div class="st-loading">${tx('游戏数据暂时无法读取。', 'The game table could not be loaded.')} <button type="button" class="st-btn" data-retry="1">${tx('重试', 'Retry')}</button></div>`; });
    } else go();
    root.scrollTop = 0;
    root.setAttribute('tabindex', '-1'); root.focus({ preventScroll: true });
  }
  // A link may carry tags that do not exist (a space typed as '+', a renamed tag). Rejoin split names, drop the rest, and say so.
  function fixCombo() {
    const known = new Set(DB.tags), out = [], bad = [], msgs = [], c = S.combo, norm = x => x.toLowerCase().replace(/[^a-z0-9]/g, '');
    for (let i = 0; i < c.length; i++) {
      if (known.has(c[i])) { out.push(c[i]); continue; }
      let j = i + 1, hit = null;
      for (let name = c[i]; j <= c.length; name += ' ' + (c[j] ?? ''), j++) if (known.has(name)) { hit = name; break; }
      if (hit) { out.push(hit); msgs.push(tx(`链接里的“${esc(c.slice(i, j).join('+'))}”按标签「${esc(hit)}」读取。`, `Read “${esc(c.slice(i, j).join('+'))}” in the link as the tag ${esc(hit)}.`)); i = j - 1; }
      else bad.push(c[i]);
    }
    if (bad.length) {
      const low = bad.map(norm), sug = DB.tags.filter(t => low.some(b => b.length > 2 && norm(t).includes(b))).slice(0, 4);
      msgs.push(tx(`没找到标签：${bad.map(esc).join('、')}，已从组合里去掉。${sug.length ? `是不是：${sug.map(esc).join('、')}？` : ''}`, `No tag called ${bad.map(esc).join(', ')}, so it was left out.${sug.length ? ` Did you mean ${sug.map(esc).join(', ')}?` : ''}`));
    }
    S.combo = [...new Set(out)];
    if (msgs.length) S.notice = { key: S.combo.join('|'), html: msgs.join(' ') };   // stays while the repaired combo is on screen
  }
  // first open, or nothing edited since Studio last filled things in: start from the likes
  function watchDefaults() {
    const w = watch.get(), devNow = () => JSON.stringify([S.combo, S.plans]);
    if (S.mode === 'dev' && (autoDev === null ? JSON.stringify(S.combo) === JSON.stringify(DEFAULT_COMBO) : devNow() === autoDev)) {
      const t = w.tags.find(DB_TAG_OK); S.combo = t ? [t] : DEFAULT_COMBO.slice(); autoDev = devNow();
    }
    if (S.mode === 'player' && (JSON.stringify([S.seeds, S.ptags]) === autoPlayer || !S.seeds.length && !S.ptags.length)) {   // an empty picker is never a choice worth keeping
      S.seeds = w.games.map(rowOfAppid).filter(r => r != null).slice(0, 5); S.ptags = w.tags.filter(DB_TAG_OK);   // step 1 starts as the likes
      autoPlayer = JSON.stringify([S.seeds, S.ptags]);
    }
  }
  // a redraw keeps what was typed in the game search box, the caret and focus
  function rerenderKeepingInput() {
    const q = $('stQ'), v = q ? q.value : '', had = !!q && document.activeElement === q, at = q ? q.selectionStart : 0;
    render();
    const q2 = $('stQ'); if (!q2 || !v) return;
    q2.value = v; q2.dispatchEvent(new Event('input'));
    if (had) { q2.focus({ preventScroll: true }); try { q2.setSelectionRange(at, at); } catch (e) {} }
  }
  function close(silent) {
    if (!S.open) return;
    S.open = false; syncMode(); markSide(); document.body.classList.remove('studio-open'); hideTip(); host.onStudio?.(false);
    if (!silent) host.restoreHash();
    if (!silent && opener && opener.isConnected && opener.focus && !root.contains(opener)) opener.focus({ preventScroll: true });
    opener = null;
  }
  const DIM_KEYS = { t: 'tags', p: 'price', r: 'rating', g: 'gems', l: 'liked' };   // one letter per preference switch in share links
  const dimCode = () => Object.entries(DIM_KEYS).filter(([, k]) => S.dims[k]).map(([c]) => c).join('') || '-';
  let previewing = false;
  function syncHash() {
    if (!S.open || !DB || previewing) return;
    history.replaceState(null, '', location.pathname + location.search + (S.mode === 'player'
      ? `#map/studio/player/${S.seeds.map(r => DB.col.appid[r]).join('+')}/${S.sm}/${S.ptags.map(encodeURIComponent).join('+')}/${dimCode()}`
      : `#map/studio/${S.view}/${S.combo.map(encodeURIComponent).join('+')}/${S.sm}/${S.plans.map(p => p.name + p.price + p.lt).join('-')}/${S.active}`));
  }

  function showSection(id) {
    const section = $(id);
    if (!section) return;
    section.focus({ preventScroll: true });
    section.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }

  function render(activeStep) {
    if (!DB) return;
    if (S.notice && S.notice.key !== S.combo.join('|')) S.notice = null;   // the link-repair notice only describes the combo it repaired
    syncMode(); header();
    const steps = [
      ['start', tx('挑起始标签', 'Pick a starting tag')],
      ['lane', tx('加标签看变化', 'Test another tag')],
      ['plan', tx('比较价格和语言', 'Compare plans')]
    ];
    if (S.mode === 'dev' && S.view !== 'start' && !S.combo.length) S.view = 'start';   // with no tag there is no lane yet
    const current = activeStep || S.view;
    $('stSteps').innerHTML = steps.map(([v, t], i) => `<button type="button" data-v="${v}" ${current === v ? 'class="on" aria-current="step"' : ''} ${i && !S.combo.length ? 'disabled' : ''}><i>${i + 1}</i>${t}</button>`).join('');
    syncHash();
    $('stSteps').style.display = S.mode === 'player' ? 'none' : '';
    if (S.mode === 'player') renderPlayer(); else if (S.view === 'plan') renderPlan(); else if (S.view === 'start') renderStart(); else renderLane();
    markSide();
  }

  // ---------- step 1: pick a lane ----------
  S.bench = null;
  // Enough data to judge a lane: below this line its verdict reads "Too few games to judge" (games and successes, 2018–24)
  const enough = o => o.n >= 40 && o.O >= 5;
  // The combo plus one more tag: that lane's games, successes and success vs the market, remembered until the combo or
  // the success bar changes, with the combo's own success beside them (the market's 1× while the combo is empty).
  let roomMemo = null;
  function room() {
    const key = S.sm + '|' + S.combo.join('|');
    if (roomMemo?.key !== key) roomMemo = { key, m: new Map(), base: S.combo.length ? DB.oe(DB.withTags(S.combo), def()).ratio : 1 };
    return roomMemo;
  }
  function withOne(t) { const R = room(); let v = R.m.get(t); if (!v) R.m.set(t, v = DB.oe(DB.withTags([...S.combo, t]), def())); return v; }
  const roomFor = t => enough(withOne(t));   // is that lane still worth judging?
  // A pale tint and a small arrow: does adding a tag raise or lower the year-adjusted success? Within 5% reads as level.
  function moveMark(ratio, P) {
    if (!P || ratio == null) return ['', ''];
    const v = ratio / P - 1;
    return Math.abs(v) < .05 ? ['', '≈'] : v > 0 ? ['up', `↑${Math.round(v * 100)}%`] : ['down', `↓${Math.round(-v * 100)}%`];
  }
  const moveTip = (o, P) => tx(`合起来 2018–24 年 ${fmt(o.n)} 款，${fmt(o.O)} 款成功；成功率是大盘的 ${times(o.ratio)}（${S.combo.length ? `当前组合 ${times(P)}` : '大盘 = 1×'}）`,
    `${fmt(o.n)} games together in 2018–24, ${fmt(o.O)} succeeded; success ${times(o.ratio)} the market (${S.combo.length ? `this combo: ${times(P)}` : 'market = 1×'})`);
  const THIN_TIP = () => tx('和当前组合合起来数据不足：2018–24 年不到 40 款，或成功不到 5 款', 'Too little data with the current combo: under 40 games in 2018–24, or under 5 that succeeded');
  // the tags a liked game offers to the combo: its eight most prominent, less those already in
  const offered = r => DB.game(r).tags.slice(0, 8).filter(t => !S.combo.includes(t));
  // A liked game chosen as the benchmark offers its tags, tinted like Try adding; the game itself needs no write-up here
  function benchCard(r) {
    const g = DB.game(r);
    return `<div class="st-bench"><span class="st-btags">${g.tags.slice(0, 8).map(t => S.combo.includes(t)   // chosen: dark, with a ✓; a click takes it out
        ? `<button type="button" class="on" data-rm="${esc(t)}" aria-pressed="true" title="${tx('已在组合里，点击移除', 'In the combo; click to remove it')}">✓ ${esc(tagLabel(t))}</button>`
        : !roomFor(t) ? `<button type="button" class="thin" data-add="${esc(t)}" aria-pressed="false" title="${THIN_TIP()}">+ ${esc(tagLabel(t))}</button>`
        : (() => { const o = withOne(t), [cls, mark] = moveMark(o.ratio, room().base);   // the same tint as Try adding
            return `<button type="button"${cls ? ` class="${cls}"` : ''} data-add="${esc(t)}" aria-pressed="false" title="${tx('加入组合', 'Add to the combo')} · ${moveTip(o, room().base)}">+ ${esc(tagLabel(t))}${mark ? `<small>${mark}</small>` : ''}</button>`; })()).join(' ')}</span></div>`;
  }

  // the liked games, one of which can be the benchmark; liked tags come in as cards, from ♥ Liked (comboBar)
  function watchedLanes() {
    const gs = watch.get().games.map(rowOfAppid).filter(r => r != null);
    if (S.bench != null && !gs.includes(S.bench)) S.bench = null;
    // a game is greyed when every tag it offers would leave the combo too thin to judge (one with nothing to offer is not)
    const spent = r => { const ts = offered(r); return ts.length > 0 && ts.every(t => !roomFor(t)); };
    return gs.length ? `<div class="st-presets st-watch">${tx('喜欢的游戏：', 'Liked games:')} ${gs.map(r => { const thin = spent(r);
      return `<button type="button" data-bench="${r}" class="${S.bench === r ? 'on' : ''}${thin ? ' thin' : ''}" aria-pressed="${S.bench === r}"${thin ? ` title="${tx('它的标签加进当前组合，数据都不足', 'None of its tags leaves enough data when added to the current combo')}"` : ''}>${S.bench === r ? '✓ ' : ''}${esc(DB.name(r))}</button>`; }).join('')}</div>${S.bench != null ? benchCard(S.bench) : ''}` : '';
  }
  // A tag as a card, the same in both step 1s: its building, name, game count and family. The × takes it out
  // (rm names the attribute the step listens for), and with a mouse the card drags to ♥ Liked to keep it.
  function tagSeed(t, rm, big) {   // big: Plan's current tags, just the building and the name
    const f = famOf(t), icon = host.tagIcon?.(t);
    if (big) return `<div class="st-seed st-tagc st-curtag"${canDrag.matches ? ` draggable="true" data-drag-like="${esc('tags:' + t)}" title="${tx('可拖到左侧「♥ 我喜欢的」收藏', 'Drag to ♥ Liked to keep it')}"` : ''}><span class="st-tpic" style="--fc:${famColor(f)}">${icon ? `<img src="${icon}" alt="" draggable="false">` : ''}</span><b>${esc(tagLabel(t))}</b><button type="button" ${rm}="${esc(t)}" aria-label="${tx('移除', 'Remove')} ${esc(tagLabel(t))}">×</button></div>`;
    return `<div class="st-seed st-tagc"${canDrag.matches ? ` draggable="true" data-drag-like="${esc('tags:' + t)}" title="${tx('可拖到左侧「♥ 我喜欢的」收藏', 'Drag to ♥ Liked to keep it')}"` : ''}><span class="st-tpic" style="--fc:${famColor(f)}">${icon ? `<img src="${icon}" alt="" draggable="false">` : ''}</span><div><b>${esc(tagLabel(t))}</b><span>${fmt(tagCount(t))} ${tx('款', 'games')} · ${esc(famName(f))}</span></div><button type="button" ${rm}="${esc(t)}" aria-label="${tx('移除', 'Remove')} ${esc(tagLabel(t))}">×</button></div>`;
  }
  let tagN = null;
  const tagCount = t => (tagN ??= new Map()).get(t) ?? tagN.set(t, DB.withTags([t]).length).get(t);
  // Try: presets while the combo is empty; then the tags that most often go with it and still leave enough data to judge
  const guidedTag = c => S.combo.length === 1 && S.combo[0] === 'Farming Sim' && c.tag === 'Cozy';
  function tryRow(L) {
    if (!S.combo.length || !L) return `<div class="st-presets">${tx('试试：', 'Try:')} ${PRESETS.map(p => `<button type="button" data-preset="${esc(p.join('|'))}">${esc(p.map(tagLabel).join(' + '))}</button>`).join('')}</div>`;
    // Keep the guided example visible under the same sample rules as every other tag.
    const rank = c => guidedTag(c) ? Infinity : c.n;
    const ts = L.comp.filter(enough).sort((a, b) => rank(b) - rank(a)).slice(0, 6), P = L.all.ratio;
    return `<div class="st-presets">${tx('试试加上：', 'Try adding:')} ${ts.length ? ts.map(c => { const [cls, mark] = moveMark(c.ratio, P);
      return `<button type="button" class="st-try ${cls}" data-add="${esc(c.tag)}" title="${moveTip(c, P)}">+ ${esc(tagLabel(c.tag))}${mark ? `<small>${mark}</small>` : ''}</button>`; }).join('')
      : `<span>${tx('再加任何一个标签，数据都不够判断。', 'Any one more tag leaves too little data to judge.')}</span>`}</div>`;
  }
  function currentTags(extra = '') {
    return `<div class="st-card st-in st-lanein st-curcard" id="stIn" data-drop="${tx('松手：标签加入组合，游戏作为对标', 'Drop: a tag joins the combo, a game becomes the benchmark')}">
        <h4 class="st-curhd">${tx('当前组合', 'Current tags')}${S.view === 'plan' ? `<button type="button" class="st-link" data-go="lane">${tx('修改', 'Change')}</button>` : ''}</h4>
        <div class="st-seeds st-curtags">${S.combo.map(t => tagSeed(t, 'data-rm', true)).join('<span class="st-curplus" aria-hidden="true">+</span>')
          || `<p class="st-slot">${tx('在右边的机会环上挑一个标签，或在下面搜索。', 'Pick a tag on the ring, or search below.')}</p>`}</div>${extra}</div>`;
  }
  function removeTag(button) {
    const i = S.combo.indexOf(button.dataset.rm);
    if (i === -1) return;
    S.combo.splice(i, 1);
    render();
    const buttons = root.querySelectorAll('#stIn [data-rm]');
    (buttons[Math.min(i, buttons.length - 1)] || $('stQ'))?.focus();
  }
  // Step 1 of Plan takes cards like Find's step 1: tags dropped (or clicked) in ♥ Liked join the combo, a game becomes
  // the benchmark. There are too many tags to lay them all out, so the search box stays.
  // Plan's left column, two cards. On top, what is chosen and how it is doing: the tags as large tiles, the lane's
  // verdicts and its figures (perf, from renderLane). Below, the ways to change it: the search, Try adding and the
  // liked games. Liked cards dropped on the column join the combo.
  // On step 1 (the ring's page) the search finds a tag on the ring instead of adding it, and Try adding and the liked
  // games, which judge a tag inside the combo, stay on step 2.
  function comboBar(L, perf = '') {
    const start = S.view === 'start';
    const tips = start
      ? chartHelp(tx('搜索会在环上标出标签。', 'Search to highlight a tag on the ring.'),
          tx('从旁边的卡片选择首个标签，也可以从「我喜欢的」添加。', 'Pick your first tag from its card or from ♥ Liked.'))
      : chartHelp(S.combo.length
          ? tx('↑↓ 表示加标签后成功率的变化。', 'Arrows show how adding a tag changes success.')
          : tx('↑↓ 表示成功率相对大盘的高低。', 'Arrows compare success with the market.'),
          `<p>${tx('按发行年份校正。浅蓝表示升高，浅杏表示降低，≈ 表示变化不到 5%。灰色标签仍可选，但样本不足（2018–24 年少于 40 款或成功不到 5 款）。', 'Rates are year-adjusted. Blue means higher, peach lower and ≈ within 5%. Grey tags are selectable but have fewer than 40 games in 2018–24 or fewer than 5 successes.')}</p>
          <p>${tx('也可以从「我喜欢的」添加标签，或点游戏查看它的标签。', 'In ♥ Liked, select a tag to add it or a game to see its tags.')}</p>`);
    return `${currentTags(perf)}
      <div class="st-card st-lanefind" id="stFind">
        <div class="st-search"><input id="stQ" autocomplete="off" placeholder="${start ? tx('在环上找一个标签，例如农场模拟', 'Find a tag on the ring, e.g. Farming Sim') : tx('搜索并添加标签…', 'Search for another tag…')}" aria-label="${start ? tx('在环上找标签', 'Find a tag on the ring') : tx('搜索标签', 'Search a tag')}"><div class="st-sugg" id="stSugg" role="listbox"></div></div>
        ${tips}
        ${start ? '' : tryRow(L) + watchedLanes()}</div>`;
  }

  // Two separate judgements, so performance and crowding never contradict each other or the chart.
  const CROWDED = .01;   // >= 1% of a year's new releases (about 125+ games in 2024); the same split as the lane map
  function verdictOf(L) {
    const { all, years, growth } = L, last = years[years.length - 1];
    const perf = !enough(all) ? ['thin', tx('样本太少，难下结论', 'Too few games to judge')]
      : all.hi < 1 ? ['red', tx('低于大盘', 'Below the market')]
      : all.lo > 1 ? ['blue', tx('跑赢大盘', 'Beats the market')] : ['flat', tx('和大盘差不多', 'About the market')];
    // level (share of 2024 releases) plus direction (2022–24 vs 2018–20 average share), so a growing lane never reads as settled
    const dir = growth == null ? tx('新出现', 'newly appearing') : growth >= 2 ? tx('快速变挤', 'filling up fast') : growth >= 1.25 ? tx('在变挤', 'getting busier') : growth <= .8 ? tx('在变空', 'thinning out') : tx('稳定', 'steady');
    // a single tag is crowded or not relative to its family, exactly as in the shared ocean rule;
    // a combo has no peer group, so it uses the fixed line: 1% of a year's new releases
    const o = L.tags.length === 1 ? oceans(def())[L.tags[0]] : null, R = o && o.ref;
    const level = R ? (o.supply >= R.supHi ? 'hi' : o.supply <= R.supLo ? 'lo' : 'mid') : last.share >= CROWDED ? 'hi' : 'lo';
    const crowd = all.n < 40 ? ['thin', tx('游戏太少，看不出拥挤度', 'Too few games to tell crowding')]
      : level === 'hi' ? ['red', tx(`${R ? '同类中拥挤' : '拥挤'} · ${dir}`, `${R ? 'Crowded for its kind' : 'Crowded'} · ${dir}`)]
      : level === 'mid' ? ['flat', tx(`同类中等 · ${dir}`, `Average for its kind · ${dir}`)]
      : [growth == null || growth >= 1.25 ? 'fill' : 'blue', tx(`${R ? '同类中不挤' : '不挤'} · ${dir}`, `${R ? 'Uncrowded for its kind' : 'Uncrowded'} · ${dir}`)];
    return [perf, crowd];
  }
  function laneData(tags) {
    const d = DB, k = def(), rows = d.withTags(tags), scope = d.filter(rows, d.inScope);
    const all = d.oe(rows, k), years = d.laneYears(rows, k), early = d.oe(rows, k, [2018, 2020]), late = d.oe(rows, k, [2022, 2024]);
    const avg = a => a.reduce((s, y) => s + y.share, 0) / a.length;
    const e3 = avg(years.slice(0, 3)), growth = e3 > 0 ? avg(years.slice(-3)) / e3 : null;   // null: nothing to compare against
    return { tags, rows, scope, all, years, early, late, growth, raw: d.rate(scope, k).rate, comp: d.companions(rows, tags, k) };
  }
  // Two plain sentences, one per panel of the trend chart
  function trendSentences(L) {
    if (L.all.n < 40) return '';
    const y0 = L.years[0], y1 = L.years[L.years.length - 1], g = L.growth, e = L.early, l = L.late;
    const sDir = g >= 1.25 ? tx('越来越挤', 'more crowded') : g <= .8 ? tx('在变空', 'thinning out') : tx('大致持平', 'about level');
    const supply = g == null
      ? tx(`<b>竞争：</b>2018–20 年没有这类新作，算不出增长倍数；2024 年占新作 ${pc(y1.share, 2)}。`, `<b>Competition:</b> no games like this came out in 2018–20, so there is no growth multiple; ${pc(y1.share, 2)} of 2024 releases.`)
      : tx(`<b>竞争：</b>2022–24 年平均新作份额是 2018–20 年的 <b>${g.toFixed(1)} 倍</b>，<b>${sDir}</b>（单看两端：2018 年 ${pc(y0.share, 2)}，2024 年 ${pc(y1.share, 2)}）。`,
        `<b>Competition:</b> the average share of new releases in 2022–24 is <b>${g.toFixed(1)}×</b> that of 2018–20, <b>${sDir}</b> (endpoints: ${pc(y0.share, 2)} in 2018, ${pc(y1.share, 2)} in 2024).`);
    let perf = '';
    if (e.ratio != null && l.ratio != null) {
      // non-overlapping ranges is a conservative reading, not a test of the difference, so overlap is worded as "not clear"
      const apart = e.lo > l.hi || l.lo > e.hi, down = l.ratio < e.ratio;
      const pDir = apart ? (down ? tx('明显下降', 'clearly lower') : tx('明显上升', 'clearly higher'))
        : l.ratio === e.ratio ? tx('两期估计值相同', 'the two estimates are the same')
        : down ? tx('估计值下降，但两期区间重叠，不能确定', 'the estimate is lower, but the two ranges overlap, so it is not clear') : tx('估计值上升，但两期区间重叠，不能确定', 'the estimate is higher, but the two ranges overlap, so it is not clear');
      perf = tx(`<b>表现：</b>相对大盘 2018–20 年 ${times(e.ratio)}（${times(e.lo)}–${times(e.hi)}）→ 2022–24 年 ${times(l.ratio)}（${times(l.lo)}–${times(l.hi)}），<b>${pDir}</b>。`,
        `<b>Performance:</b> vs the market ${times(e.ratio)} in 2018–20 (${times(e.lo)}–${times(e.hi)}) → ${times(l.ratio)} in 2022–24 (${times(l.lo)}–${times(l.hi)}), <b>${pDir}</b>.`);
    }
    return `<ul class="st-reads"><li>${supply}</li>${perf ? `<li>${perf}</li>` : ''}</ul>`;
  }
  // single tags get the shared blue / red ocean class, recomputed for the chosen success definition; combos have no peer group
  function oceanBadge() {
    if (S.combo.length !== 1) return ['', ''];
    const t = S.combo[0], o = oceans(def())[t];
    if (!o) return [` <span class="st-verdict flat"><i></i>${tx('不做蓝海 / 红海判断', 'No ocean call')}</span>`, `<p class="st-ocwhy">${tx('通用标签和地图上没有展馆的标签没有同类可比，不判断。', 'Generic tags and tags without a pavilion on the map have no peer group, so they are not judged.')}</p>`];
    const kind = { blue: 'blue', red: 'red', busy: 'fill', quiet: 'flat', mixed: 'flat', thin: 'thin' }[o.cls];
    const m = S.sm !== 'r' && oceans('hit')[t], diff = m && m.cls !== o.cls
      ? tx(` 按“评价 ≥ 500”判断时是「${OCEAN[m.cls]()}」。`, ` Judged by 500+ reviews it is “${OCEAN[m.cls]()}”.`) : '';
    return [` <span class="st-verdict ${kind}"><i></i>${OCEAN[o.cls]()}</span>`, `<p class="st-ocwhy"><b>${OCEAN[o.cls]()}${tx('：', ': ')}</b>${oceanWhy(o, def())}${diff}</p>`];
  }
  // ---------- the opportunity ring (studio-ring.js): every tag on the map, release rank against success rank ----------
  // Ranks among the map's tags: new games in 2022–24 (the window the ocean call uses) and the year-adjusted success rate
  // for the chosen success bar, which for 500 reviews is the rate the map shows. Colour comes from the ocean call itself.
  let ringMemo = null;
  function ringItems() {
    const d = def();
    if (ringMemo?.d === d) return ringMemo.items;
    const names = Object.keys(T), oc = oceans(d), rest = names.filter(t => !oc[t]);
    const st = { ...(rest.length ? DB.tagStats(d, undefined, rest) : {}), ...oc }, ids = names.filter(t => st[t]);
    const rank = (key, tie) => new Map([...ids].sort((a, b) => st[b][key] - st[a][key] || tie(a, b)).map((t, i) => [t, i + 1]));
    const r = rank('supply', (a, b) => st[b].n - st[a].n || a.localeCompare(b)), sr = rank('rate', (a, b) => a.localeCompare(b));
    ringMemo = { d, items: ids.map(t => ({ tag: t, r: r.get(t), s: sr.get(t), cls: oc[t]?.cls || 'none', rate: st[t].rate, supply: st[t].supply, n: st[t].n, hits: st[t].hits })) };
    return ringMemo.items;
  }
  const RING_KEYS = () => [['blue', 'blue', OCEAN.blue()], ['red', 'red', OCEAN.red()], ['busy', 'fill', OCEAN.busy()], ['other', 'flat', tx('其他判断', 'Other calls')]];
  // The ring shows each tag on its own. A tag with too few games to judge on its own (the same bar as Try adding) is
  // left off the ring; the rest keep their places.
  const ringShown = () => ringItems().filter(it => S.combo.includes(it.tag) || enough({ n: it.n, O: it.hits }));
  // The combo sits in the left column, in view while the page scrolls; only when the columns stack does a change
  // made further down need to bring it back into view.
  function toCombo() {
    const el = $('stIn'); if (!el) return;
    const r = el.getBoundingClientRect(); if (r.top >= 0 && r.top < innerHeight - 120) return;
    el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
  const ringCall = it => it.cls === 'none' ? tx('不判断（通用标签）', 'No call (generic tag)') : OCEAN[it.cls]();
  function ringRows(it, row, short) {   // short: the pinned card's narrow column
    const gap = it.r - it.s;
    return row(short ? tx('新作数名次', 'Release rank') : tx('2022–24 新作数名次', 'Release rank, 2022–24'), short ? `#${it.r} · ${pc(it.supply, 2)}` : `#${it.r} · ${tx('占新作', 'share')} ${pc(it.supply, 2)}`)
      + row(tx('成功率名次', 'Success rank'), `#${it.s} · ${pc(it.rate)}`)
      + row(short ? tx('转向', 'Turn') : tx('从内到外', 'Inner to outer'), gap > 0 ? tx(`逆时针 ${gap} 名`, short ? `${gap} anticlockwise` : `${gap} places anticlockwise`) : gap < 0 ? tx(`顺时针 ${-gap} 名`, short ? `${-gap} clockwise` : `${-gap} places clockwise`) : tx('不转', 'no turn'));
  }
  function ringTip(it) {
    const row = (k, v) => `<div class="r"><span>${k}</span><span>${v}</span></div>`;
    return `<b>${esc(tagLabel(it.tag))}</b>` + ringRows(it, row) + row(tx('蓝海 / 红海判断', 'Ocean call'), ringCall(it))
      + `<div class="r note">${tx('点击固定，再决定是否以它开始', 'Click to pin it, then choose whether to start with it')}</div>`;
  }
  // A click on the ring only pins a tag; its card, beside the ring, gives the tag's own numbers and a button that starts
  // the lane with it (step 2). Adding tags to a combo happens there, where the numbers are the combo's.
  let ringPin = null, ringApi = null;
  function ringPick() {
    const it = ringPin && ringItems().find(x => x.tag === ringPin);
    if (!it) return `<p class="st-ring-hint">${canDrag.matches ? tx('点环上的一条线或名字，在这里查看，再以它开始。', 'Click a line or name on the ring to see it here, then start with it.') : tx('点环上的一条线或名字，在这里查看，再以它开始。', 'Tap a line or name on the ring to see it here, then start with it.')}</p>`;
    const n = S.combo.length, same = n === 1 && S.combo[0] === it.tag, ok = enough({ n: it.n, O: it.hits }), row = (k, v) => `<span>${k} <b>${v}</b></span>`;
    const others = S.combo.filter(t => t !== it.tag);
    const note = `<p class="st-ring-room${ok ? '' : ' thin'}">${ok ? tx(`2018–24 年 ${fmt(it.n)} 款，${fmt(it.hits)} 款成功。`, `${fmt(it.n)} games in 2018–24, ${fmt(it.hits)} succeeded.`)
      : tx(`2018–24 年只有 ${fmt(it.n)} 款（${fmt(it.hits)} 款成功），太少，难下结论。`, `Only ${fmt(it.n)} games in 2018–24 (${fmt(it.hits)} succeeded): too few to judge.`)}</p>`;
    const swap = others.length ? `<p class="st-ring-swap">${tx(`会去掉当前组合里的 ${others.map(t => esc(tagLabel(t))).join('、')}`, `Drops ${others.map(t => esc(tagLabel(t))).join(', ')} from the current tags`)}</p>` : '';
    const act = same ? `<button type="button" class="st-btn pri" data-ring-act="lane">${tx('下一步：加标签看变化 →', 'Next: test another tag →')}</button>`
      : `<button type="button" class="st-btn${ok ? ' pri' : ''}" data-ring-act="start"${ok ? '' : ' disabled'}>${tx('以这个标签开始 →', 'Start with this tag →')}</button>`;
    // Keep the selected tag and action together above or below the plot.
    return `<div class="st-ring-pick">
      <div class="st-ring-pick-main"><div class="st-ring-pick-hd"><b>${esc(tagLabel(it.tag))}</b><span class="st-verdict ${({ blue: 'blue', red: 'red', busy: 'fill' })[it.cls] || 'flat'}"><i></i>${ringCall(it)}</span>${S.combo.includes(it.tag) ? `<span class="st-ring-on">✓ ${tx('在当前组合里', 'In the current tags')}</span>` : ''}</div>
      <p class="st-ring-ranks">${ringRows(it, row, true)}</p>${note}</div>
      <div class="st-ring-acts">${act}${swap}</div>
      <button type="button" class="st-ring-x" data-ring-act="unpin" aria-label="${tx('取消固定', 'Unpin')}">×</button></div>`;
  }
  function ringAct(act, key) {
    const t = ringPin; if (!t) return;
    hideTip();
    if (act === 'unpin') { ringPin = null; drawRing(); if (key) $('stRing')?.querySelector('.rg-name')?.focus({ preventScroll: true }); return; }
    if (act === 'start') S.combo = [t];
    ringPin = null; S.view = 'lane'; render(); root.scrollTop = 0;
    if (key) $('stQ')?.focus({ preventScroll: true });
  }
  function ringCard() {
    const N = ringItems().length, items = ringShown(), hidden = N - items.length, kind = it => ({ blue: 'blue', red: 'red', busy: 'busy' })[it.cls] || 'other';
    return `<section class="st-card st-ring" id="stRingCard">
      <div class="st-ring-hd"><h3>${chart('ring')}</h3></div>
      <div class="st-ring-body" id="stRingBody">
        <div class="st-ring-side">
          ${chartHelp(tx('点一条线或标签名，查看排名并选择起始标签。', 'Select a line or name to check its ranks and pick your first tag.'),
            `<p>${tx(`内圈按 2022–24 年新作数排名，外圈按${defTxt()}的比例排名（按发行年份校正）。两圈都从顶部缺口右侧的第 1 名顺时针排到第 ${N} 名。`,
              `The inner ring ranks tags by 2022–24 releases. The outer ring ranks them by the year-adjusted share of games that ${defTxt()}. Both run clockwise from #1 to #${N}, starting just right of the gap.`)}</p>
            <p>${tx('从内向外看，逆时针转表示成功率排名高于新作数排名，顺时针转则相反。转角越大，名次差越大。颜色只跟同类标签比较，指向图例可单独查看一类。', 'Follow a line outward. An anticlockwise turn means success ranks above release count. Clockwise means it ranks below. Larger turns mean wider gaps. Colours compare tags within their own category. Focus a legend item to isolate it.')}</p>
            <p>${tx('这里单独比较每个标签。未选标签在 2018–24 年少于 40 款游戏或少于 5 款成功时隐藏。也可以搜索未标名的标签，再点卡片上的按钮开始组合。', 'Each tag stands alone here. Unselected tags with fewer than 40 games or 5 successes in 2018–24 are hidden. Search to find an unlabelled tag, then use its card to start a combination.')}</p>`, 'st-ring-notes')}
          <div class="st-ring-key">${RING_KEYS().map(([k, c, t]) => `<span class="st-verdict ${c}" tabindex="0" data-ring-key="${k}"><i></i>${t} · ${items.filter(it => kind(it) === k).length}</span>`).join('')}
            ${hidden ? `<small class="st-ring-hidden">${tx(`另有 ${hidden} 个数据太少，未画出`, `${hidden} more with too few games left off`)}</small>` : ''}</div>
        </div>
        <div class="st-ring-plot" id="stRing"></div>
        <div class="st-ring-pickbox" id="stRingPick" aria-live="polite"></div>
      </div></section>`;
  }
  function drawRing() {
    const el = $('stRing'); if (!el) return;
    const shown = ringShown();
    if (ringPin && !shown.some(it => it.tag === ringPin)) ringPin = null;   // a pinned tag that dropped off the ring lets go
    ringApi = ringChart(el, { items: shown.map(it => ({ ...it })), total: ringItems().length, chosen: new Set(S.combo), pinned: ringPin, label: tagLabel, say: tx, tipHtml: ringTip, showTip, hideTip,
      onPin: (tag, key) => {
        ringPin = tag; drawRing();
        if (key) (tag ? $('stRingPick').querySelector('[data-ring-act]:not([data-ring-act=unpin])') : el.querySelector('.rg-name'))?.focus();
        if (tag) el.dispatchEvent(new Event('studio-pin', { bubbles: true }));
      } });
    $('stRingPick').innerHTML = ringPick();
    for (const k of root.querySelectorAll('[data-ring-key]:not([data-wired])')) {
      const on = () => ringApi?.focus(k.dataset.ringKey), off = () => ringApi?.focus(null);
      k.dataset.wired = 1; k.addEventListener('pointerenter', on); k.addEventListener('pointerleave', off); k.addEventListener('focus', on); k.addEventListener('blur', off);
    }
  }
  const laneCols = (side, main, notice = '') => `<div class="st-lanegrid"><aside class="st-laneside" aria-label="${tx('当前组合', 'Current tags')}">${notice}${side}</aside><div class="st-lanemain">${main}</div></div>`;
  // ---------- step 1: pick a starting tag ----------
  // A page of its own for the ring, which judges each tag alone: that suits a first tag. Combining tags (step 2) makes
  // games carry all of them and shifts the numbers, so there the guide is Try adding's ↑↓, not the ring's oceans.
  // It keeps step 2's left column (the current tags and the search), so what is chosen stays in view.
  function renderStart() {
    const notice = S.notice && S.notice.key === S.combo.join('|') ? `<div class="st-notice" role="status">${S.notice.html}</div>` : '';
    const next = S.combo.length ? `<button type="button" class="st-btn pri st-curnext" data-go-lane>${tx('下一步：加标签看变化 →', 'Next: test another tag →')}</button>` : '';
    $('stBody').innerHTML = laneCols(comboBar(null, next), ringCard(), notice);
    drawRing(); wireLane();
  }

  // ---------- step 2: the lane, and what one more tag does ----------
  function renderLane() {
    const body = $('stBody'), notice = S.notice && S.notice.key === S.combo.join('|') ? `<div class="st-notice" role="status">${S.notice.html}</div>` : '';
    // Two columns: the chosen tags, how to change them and how the lane is doing stay in view on the left while the
    // lane's detail scrolls on the right (one column, side first, on a narrow page)
    const cols = (side, main) => laneCols(side, main, notice);
    if (!S.combo.length) return renderStart();
    const L = laneData(S.combo), [[pk, pt], [ck, ct]] = verdictOf(L), y0 = L.years[0], y1 = L.years[L.years.length - 1];
    const name = S.combo.map(t => esc(tagLabel(t))).join('<span class="plus">+</span>');
    const lede = L.all.n === 0 ? tx('2018–2024 年没有同时带这些标签的游戏。', 'No game released 2018–2024 carries all of these tags.') : tx(
      `2018–2024 年共 <b>${fmt(L.all.n)}</b> 款。按发行年份校正后，它们${defTxt()}的机会是大盘的 <b>${times(L.all.ratio)}</b>（95% 区间 ${times(L.all.lo)}–${times(L.all.hi)}）。在新游戏里的占比从 2018 年的 <b>${pc(y0.share, 2)}</b> 变成 2024 年的 <b>${pc(y1.share, 2)}</b>${L.early.ratio != null && L.late.ratio != null ? `，优势从 <b>${times(L.early.ratio)}</b>（2018–20）变为 <b>${times(L.late.ratio)}</b>（2022–24）` : ''}。`,
      `<b>${fmt(L.all.n)}</b> games came out 2018–2024. Adjusted for release year, they ${defTxt()} <b>${times(L.all.ratio)}</b> as often as the average Steam game (95% range ${times(L.all.lo)}–${times(L.all.hi)}). Their share of new releases went from <b>${pc(y0.share, 2)}</b> in 2018 to <b>${pc(y1.share, 2)}</b> in 2024${L.early.ratio != null && L.late.ratio != null ? `, and the edge moved from <b>${times(L.early.ratio)}</b> (2018–20) to <b>${times(L.late.ratio)}</b> (2022–24)` : ''}.`);
    const kpi = (k, v, d, cls = '') => `<div class="st-kpi ${cls}"><div class="k">${k}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;
    // Recompute the baseline without the final tag, including when opening a shared link.
    const baseTags = S.combo.slice(0, -1);
    const base = baseTags.length ? DB.oe(DB.withTags(baseTags), def()) : null;
    const result = o => `<b>${times(o.ratio)}</b> · ${fmt(o.n)} ${tx('款', 'games')}`;
    const comparison = base ? `<p class="st-baseline">${esc(baseTags.map(tagLabel).join(' + '))} ${result(base)}
      <span>+ ${esc(tagLabel(S.combo.at(-1)))} → ${result(L.all)}</span>
      ${enough(base) && enough(L.all) ? '' : tx('样本或成功数太少，无法可靠比较。', 'Too few games or successes for a reliable comparison.')}</p>` : '';
    const onMap = S.combo.length === 1 && T[S.combo[0]], [ocB, ocWhy] = oceanBadge();
    body.innerHTML = cols(comboBar(L, `
      <section class="st-sidelane" tabindex="-1" aria-label="${tx('当前组合的表现', 'How these tags are doing')}">
        <div class="st-verdicts"><span class="st-verdict ${pk}"><i></i>${pt}</span><span class="st-verdict ${ck}"><i></i>${ct}</span>${ocB}</div>${comparison}
        <div class="st-kpis">
          ${kpi(tx('成功率 vs 大盘（按年份校正）', 'Success vs the market (year-adjusted)'), times(L.all.ratio), tx(`95% 区间 ${times(L.all.lo)}–${times(L.all.hi)} · 1× = 大盘`, `95% range ${times(L.all.lo)}–${times(L.all.hi)} · 1× = market`), 'big')}
          ${kpi(tx('游戏数 2018–24', 'Games 2018–24'), fmt(L.all.n), tx(`其中 ${fmt(L.all.O)} 款成功`, `${fmt(L.all.O)} succeeded`))}
          ${kpi(tx('原始成功率', 'Raw success rate'), pc(L.raw), tx(`大盘 ${pc(mkt())}`, `market ${pc(mkt())}`))}
          ${kpi(tx('2024 年新作占比', 'Share of 2024 releases'), pc(y1.share, 2), y0.share ? tx(`2018 年 ${pc(y0.share, 2)}`, `2018: ${pc(y0.share, 2)}`) : tx('2018 年还没有这类游戏', 'none released in 2018'))}
          ${kpi(tx('2024 年对手', 'Rivals in 2024'), fmt(y1.n), tx('同年发行的同赛道游戏', 'same-lane games released that year'))}
        </div></section>`), `
      <section class="st-hero"><div>
          <h1>${name}</h1>${onMap ? `<button type="button" class="st-link st-onmap" data-onmap="${esc(S.combo[0])}">${tx(`在地图上看「${esc(T[S.combo[0]].name)}」展馆 ↗`, `See its pavilion on the map ↗`)}</button>` : ''}${chartHelp(`<strong>${tx('趋势与判断依据', 'Trends and supporting data')}</strong>`, `<p class="st-lede">${lede}</p>${ocWhy}`, 'st-context')}
          <button class="st-btn pri" type="button" data-go-plan="1">${tx('设置价格和语言，比较方案 →', 'Compare prices and languages →')}</button></div></section>
      <div class="st-grid2" id="stCompare" tabindex="-1">
        <section class="st-card"><h3>${chart('scatter')}</h3>
          ${chartHelp(tx('点一个彩点再加一个标签。高于空心圈，表示成功率更高。', 'Select a dot to add one more tag. Dots above the open circle have higher success.'),
            `<p>${tx('空心圈是当前组合。每个彩点只多一个标签，游戏必须同时带有这些标签。越往右，2024 年新作占比越高。点越大，样本越多。', 'The open circle marks your current tags. Each dot adds one tag and counts games with all of them. Farther right means a larger share of 2024 releases. Larger dots represent more games.')}</p>
            <p>${tx('高度是 2018–24 年按发行年份校正的成功率相对大盘的倍数。用方向键浏览彩点，按回车或空格加入。', 'Height shows year-adjusted success relative to the market in 2018–24. Use arrow keys to browse dots and Enter or Space to add a tag.')}</p>`)}
          <div id="stMap"></div></section>
        <section class="st-card"><h3>${chart('trend')}</h3>
          ${chartHelp(tx('柱子看新作占比，折线看成功率相对大盘的变化。', 'Bars show release share. The line tracks success relative to the market.'),
            `<p>${tx('逐年对照两张图，看竞争变激烈时，成功率是否仍高于同年大盘。阴影是 95% 区间，样本越少通常越宽。', 'Compare each year to see whether success stayed above the market as competition grew. Shading shows the 95% interval, usually wider with fewer games.')}</p>${trendSentences(L)}`)}
          <div id="stTrend"></div></section>
      </div>
      <section class="st-card"><div class="st-hd"><h3>${chart('compare')}</h3>
        ${chartHelp(tx('点 + 试新搭配，黑线是当前组合。', 'Select + to add a tag. A dark tick marks your current tags.'),
          `<p>${tx('细线是 95% 区间。较高组按下限从高到低排，较低组按上限从低到高排，以减少小样本影响。', 'Lines show 95% intervals. We sort by the highest lower bound for gains and the lowest upper bound for drops.')}</p>`)}</div>
        <div id="stComp"></div></section>
      <section class="st-card"><h3>${chart('store')}</h3>
        ${chartHelp(tx('按发行方式、截图数和抢先体验状态比较成功率。', 'Compare success by publisher, screenshots and Early Access.'),
          `<p>${tx('已按发行年份校正，预算也可能影响结果。抢先体验以采集时为准。', 'Rates adjust for release year. Budgets may also matter. Early Access is as recorded at collection.')}</p>`)}
        <div id="stStore"></div></section>
      <section class="st-card"><h3>${tx('这条赛道里被看见的游戏', 'The games that made it in this lane')}</h3>
        <p class="cap">${tx('2018–2024 发行，按评价数排序。', 'Released 2018–2024, by number of reviews.')}</p><div class="st-games" id="stGames"></div></section>
      <div class="st-next"><button class="st-btn pri" type="button" data-go-plan="1">${tx('用这个组合做方案 →', 'Plan a game in this lane →')}</button></div>
      ${chartHelp(tx('历史差异只能说明相关性。', 'Historical differences show associations only.'),
        `<p>${tx('新作积累评价时间短，只与同年有标签的游戏比。热门游戏标签多，细分组合的倍数可能偏高，建议看相对排名。', 'Compare tagged games from the same year. Hits often have more tags, inflating narrow combinations. Check relative ranks.')}</p>`)}`);
    drawLaneMap(L); drawTrend(L); drawComp(L); drawStore(); drawGames(L);
    wireLane();
  }
  function wireLane() {
    const body = $('stBody');
    body.onclick = e => {
      if (e.target.closest('[data-go-plan]')) { S.view = 'plan'; render(); root.scrollTo({ top: 0 }); return; }
      if (e.target.closest('[data-go-lane]')) { S.view = 'lane'; render(); root.scrollTop = 0; return; }
      const ra = e.target.closest('[data-ring-act]'); if (ra) { ringAct(ra.dataset.ringAct, e.detail === 0); return; }
      const fd = e.target.closest('[data-ring-find]');   // step 1's search pins the tag on the ring
      if (fd) { ringPin = fd.dataset.ringFind; $('stQ').value = ''; $('stSugg').classList.remove('open'); hideTip(); drawRing();
        const b = $('stRingPick')?.querySelector('[data-ring-act]:not([data-ring-act=unpin])'); b?.focus({ preventScroll: true }); $('stRingPick')?.scrollIntoView({ block: 'nearest' });
        $('stRing').dispatchEvent(new Event('studio-pin', { bubbles: true })); return; }
      const om = e.target.closest('[data-onmap]'); if (om) { close(true); host.openTag(om.dataset.onmap); return; }
      const bn = e.target.closest('[data-bench]'); if (bn) { S.bench = S.bench === +bn.dataset.bench ? null : +bn.dataset.bench; render(); const b = root.querySelector(`[data-bench="${bn.dataset.bench}"]`); if (b) b.focus({ preventScroll: true }); return; }
      const rm = e.target.closest('[data-rm]'), add = e.target.closest('[data-add]'), pre = e.target.closest('[data-preset]');
      if (rm) removeTag(rm);
      else if (add) {   // a search result keeps the search going; an add from further down goes up to the combo
        const searching = !!add.closest('#stSugg');
        if (!S.combo.includes(add.dataset.add)) S.combo.push(add.dataset.add); hideTip(); render();
        if (searching) $('stQ').focus();
        else if (!add.closest('.st-laneside')) {
          if (e.detail === 0) root.querySelector('.st-sidelane').focus();
          else toCombo();
        }
      }
      else if (pre) { S.combo = pre.dataset.preset.split('|'); render(); }
    };
    // the tag search: English or Chinese names, best match first, then the bigger tags
    const q = $('stQ'), sug = $('stSugg');
    let tm = 0;
    q.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => {
      const ql = q.value.trim().toLowerCase(), at = t => Math.min(...[t, T[t]?.zh || '', T[t]?.name || ''].map(s => { const i = s.toLowerCase().indexOf(ql); return i < 0 ? 99 : i; }));
      const start = S.view === 'start', onRing = start && new Set(ringShown().map(it => it.tag));
      const hits = ql ? tagList.filter(t => (start ? onRing.has(t) : !S.combo.includes(t)) && at(t) < 99).sort((a, b) => at(a) - at(b) || tagCount(b) - tagCount(a)).slice(0, 6) : [];
      sug.innerHTML = hits.map(t => `<button type="button" role="option" ${start ? 'data-ring-find' : 'data-add'}="${esc(t)}"><b>${esc(tagLabel(t))}</b><span>${lang === 'zh' && tagLabel(t) !== t ? esc(t) + ' · ' : ''}${fmt(tagCount(t))} ${tx('款', 'games')}</span></button>`).join('')
        || (ql ? `<div class="st-none">${tx(`没找到标签“${esc(q.value.trim())}”。试试英文名，或名字的一部分。`, `No tag matches “${esc(q.value.trim())}”. Try part of its name.`)}</div>` : '');
      sug.classList.toggle('open', !!sug.innerHTML); }, 120); });
    q.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.isComposing) {
        // A choice can move focus to the guide. Don't also activate its Next button.
        e.preventDefault();
        sug.querySelector('[data-add],[data-ring-find]')?.click();
      }
      if (e.key === 'Escape') sug.classList.remove('open');
      if (e.key === 'Backspace' && !q.value && S.combo.length) { S.combo.pop(); render(); $('stQ').focus(); }
    });
  }

  // ---------- step 3: compare plans ----------
  const PRICE_T = () => [tx('免费', 'Free'), '<$5', '$5–10', '$10–20', '$20–30', '$30+'];
  const LANG_T = () => [tx('1 种', '1 language'), tx('2–4 种', '2–4 languages'), tx('5–9 种', '5–9 languages'), tx('10+ 种', '10+ languages')];
  const LANG_EX = () => [tx('通常只有英文', 'usually English only'), tx('如 英/中/日', 'e.g. EN, ZH, JA'), tx('主流欧亚语言', 'major EU + Asian'), tx('几乎全覆盖', 'near-global')];
  const PLAN_COL = ['var(--s1)', 'var(--accent)', 'var(--s3)'];
  S.plans = [{ name: 'A', price: 3, lt: 1 }, { name: 'B', price: 2, lt: 0 }];
  S.active = 0;
  const pTier = r => DB.bucketOf('price', DB.price[r]), lTier = r => DB.col.nlang[r] ? DB.bucketOf('lang', DB.col.nlang[r]) : -1;   // games listing no language join no tier
  const planPred = p => r => pTier(r) === p.price && lTier(r) === p.lt;
  const SPARSE = 30;
  function renderPlan() {
    syncHash();   // price, languages and plan tabs re-render here without render(), so the share link follows every edit
    const body = $('stBody');
    // Keep the editor in place when changing a setting beneath a long tag list.
    const sideScroll = body.querySelector('.st-editor')?.parentElement.scrollTop || 0;
    if (!S.combo.length) { body.innerHTML = `<div class="st-empty">${tx('先在第 1 步选一条赛道。', 'Pick a lane in step 1 first.')}</div>`; return; }
    const rows = DB.withTags(S.combo), k = def(), pl = S.plans[S.active];
    const est = S.plans.map(p => DB.cohort(rows, planPred(p), k)), lane = DB.cohort(rows, null, k), mk = DB.marketFor(rows, k);
    const boot = DB.cohortBoot(rows, [null, ...S.plans.map(planPred)], k);
    const iv = q => DB.interval(boot, x => x[q]);
    // what if the active plan changed one thing: price with its languages held, languages with its price held.
    // One paired bootstrap covers the plan and every alternative, so whiskers and suggested gains share one method.
    const altP = PRICE_T().map((t, j) => r => pTier(r) === j && lTier(r) === pl.lt), altL = LANG_T().map((t, j) => r => pTier(r) === pl.price && lTier(r) === j);
    const boot2 = DB.cohortBoot(rows, [planPred(pl), ...altP, ...altL], k, 10, rows.length > 8000 ? 150 : 300);
    const alt = (t, j, q, pred) => { const c = DB.cohort(rows, pred, k), [lo, hi] = DB.interval(boot2, x => x[q]), [dlo, dhi] = DB.interval(boot2, x => x[q] - x[0]); return { t, j, ...c, lo, hi, dlo, dhi }; };
    const ifPrice = PRICE_T().map((t, j) => alt(t, j, 1 + j, altP[j]));
    const ifLang = LANG_T().map((t, j) => alt(t, j, 1 + PRICE_T().length + j, altL[j]));
    const name = esc(comboName());
    body.innerHTML = `
      <div class="st-planhd"><h2>${tx(`在 <b>${name}</b> 里比较方案`, `Comparing plans for <b>${name}</b>`)}</h2>
        <div class="st-presets">${tx('换一条赛道：', 'Another lane:')} ${PRESETS.filter(p => p.length !== S.combo.length || !p.every(t => S.combo.includes(t))).map(p => `<button type="button" data-preset="${esc(p.join('|'))}">${esc(p.map(tagLabel).join(' + '))}</button>`).join('')} <button type="button" class="st-link" data-go="lane">${tx('自己选…', 'Choose…')}</button></div></div>
      <p class="st-plan-help">${tx('切换方案，分别调整价格和语言数，再比较同类游戏的历史成功率。', 'Set the price and language count for each plan, then compare historical success rates for similar games.')}</p>
      ${laneCols(`${currentTags()}
        <div class="st-card st-editor">
          <div class="st-tabs" role="tablist">${S.plans.map((p, i) => `<button type="button" role="tab" aria-selected="${i === S.active}" data-plan="${i}" class="${i === S.active ? 'on' : ''}" style="--pc:${PLAN_COL[i]}"><i></i>${tx('方案', 'Plan')} ${p.name}<small>${est[i].n ? pc(est[i].rate, 0) : '—'}</small></button>`).join('')}
            ${S.plans.length < 3 ? `<button type="button" data-plan="new" class="new">+ ${tx('新方案', 'New')}</button>` : `<button type="button" data-plan="del" class="new" title="${tx('删除当前方案', 'Delete this plan')}">− ${tx('删除', 'Delete')}</button>`}</div>
          <div class="st-f"><div class="st-fl">${tx('价格', 'Price')}</div><div class="st-pills">${PRICE_T().map((t, j) => `<button type="button" data-price="${j}" class="${pl.price === j ? 'on' : ''}" aria-pressed="${pl.price === j}">${t}</button>`).join('')}</div></div>
          <div class="st-f"><div class="st-fl">${tx('支持几种语言', 'How many languages')}</div><div class="st-pills col">${LANG_T().map((t, j) => `<button type="button" data-lt="${j}" class="${pl.lt === j ? 'on' : ''}" aria-pressed="${pl.lt === j}">${t}<small>${LANG_EX()[j]}</small></button>`).join('')}</div></div>
          ${chartHelp(tx('方案只比较价格档和语言数。', 'Plans compare price tiers and language counts.'),
            `<p>${tx('具体语种、游玩时长和计划发行年份不参与比较。只有约 20% 的游戏有时长数据，且这组游戏的成功率远高于平均（46% 对约 1%）。未来年份没有数据。', 'Specific languages, playtime and planned release year are excluded. Only about 20% of games report playtime and they succeed far more often than average (46% vs about 1%). Future years have no observations.')}</p>`, 'st-note')}
        </div>`, `<div class="st-main">
          <section class="st-card"><div class="st-hd"><h3>${chart('odds')}</h3>
            ${chartHelp(tx('点是估计成功率，横线是 95% 区间。', 'Dots show estimated success rates. Lines show 95% intervals.'),
              `<p>${tx(`只看 ${name} 中价格档和语言数都符合方案的游戏，逐年计算${defTxt()}的比例，再按赛道的发行年份结构加权。样本少时估计值会向当年赛道平均值靠近。区间用自助法估计，右侧列出实际成功数和样本数。`, `For ${name} games matching both settings, we estimate how often they ${defTxt()} each year and weight the results by the lane’s release year mix. Small samples pull estimates toward that year’s lane average. Intervals use bootstrapping. Counts on the right show observed successes and sample sizes.`)}</p>`)}</div>
            <div id="stOdds"></div><div id="stDiff" class="st-callout"></div></section>
          <section class="st-card"><div class="st-hd"><h3>${tx(`方案 ${pl.name} · 价格、语言数与成功率`, `Plan ${pl.name} · Success by price and language count`)}</h3>
            ${chartHelp(tx('高亮柱是当前选择。', 'Your choices are highlighted.'),
              `<p>${tx(`每张图只改一项。细线为 95% 区间。少于 30 款淡显，少于 10 款隐藏。`, `Each chart varies one setting. Lines show 95% intervals. Bars fade below 30 games and disappear below 10.`)}</p>`)}</div>
            <div class="st-grid2 tight"><div id="stPriceB"></div><div id="stLangB"></div></div><div id="stHint" class="st-callout"></div></section>
          <section class="st-card"><h3>${tx(`和方案 ${pl.name} 最像的游戏`, `Games most like Plan ${pl.name}`)}</h3>
            ${chartHelp(tx('对照达标和未达标的同类游戏。', 'Compare hits and misses.'),
              `<p>${tx('取自 2018–24 年同赛道游戏。赛道标签越靠前、价格和语言数越接近当前方案，排名越高。', '2018–24 games in this lane rank by similarity in main tags, price and language count.')}</p>`)}
            <div class="st-sub" style="margin-top:0">${tx('成功了', 'Made it')}</div><div class="st-games" id="stSimHit"></div>
            <div class="st-sub">${tx('没成功', 'Did not')}</div><div class="st-games" id="stSimMiss"></div></section>
          ${S.sm === 'g' ? `<p class="st-foot">${tx('注意：“流水 ≥ $100 万”按定义就和价格有关，价格越高，需要的持有量越少，所以价格档的差异会被放大。', 'Note: “Gross ≥ $1M” depends on price by definition (a higher price needs fewer owners to qualify), so it exaggerates price differences.')}</p>` : ''}
        </div>`)}`;
    drawOdds(est, lane, mk, iv); drawDiff(est, boot);
    drawTiers('stPriceB', chart('price'), ifPrice, pl.price); drawTiers('stLangB', chart('languages'), ifLang, pl.lt);
    drawHint(ifPrice, ifLang, est[S.active]); drawSimilar(rows, pl);
    body.querySelector('.st-laneside').scrollTop = sideScroll;
    body.onclick = e => {
      const rm = e.target.closest('[data-rm]');
      if (rm) { removeTag(rm); return; }
      const t = e.target.closest('[data-plan],[data-price],[data-lt],[data-go],[data-preset]'); if (!t) return;
      if (t.dataset.go) { S.view = t.dataset.go; render(); root.scrollTop = 0; return; }
      if (t.dataset.preset) { S.combo = t.dataset.preset.split('|'); render(); return; }
      const refocus = sel => { const b = root.querySelector(sel); if (b) b.focus({ preventScroll: true }); };   // keyboard users stay on the pill they chose
      if (t.dataset.price != null) { pl.price = +t.dataset.price; renderPlan(); refocus(`[data-price="${pl.price}"]`); return; }
      if (t.dataset.lt != null) { pl.lt = +t.dataset.lt; renderPlan(); refocus(`[data-lt="${pl.lt}"]`); return; }
      const v = t.dataset.plan;
      if (v === 'new') { S.plans.push({ ...pl, name: 'ABC'[S.plans.length] }); S.active = S.plans.length - 1; }
      else if (v === 'del') { S.plans.splice(S.active, 1); S.plans.forEach((p, i) => p.name = 'ABC'[i]); S.active = Math.min(S.active, S.plans.length - 1); }
      else S.active = +v;
      renderPlan(); refocus(`[data-plan="${S.active}"]`);
    };
  }
  function drawOdds(est, lane, mk, iv) {
    const R = [...S.plans.map((p, i) => { const [lo, hi] = iv(i + 1);
        return { lab: `${tx('方案', 'Plan')} ${p.name}`, sub: `${PRICE_T()[p.price]} · ${LANG_T()[p.lt]}`, col: PLAN_COL[i], ...est[i], lo, hi, plan: true, on: i === S.active }; }),
      (() => { const [lo, hi] = iv(0); return { lab: tx('整条赛道', 'Whole lane'), sub: comboName(), col: 'var(--ink2)', ...lane, lo, hi }; })(),
      { lab: tx('Steam 大盘', 'All of Steam'), sub: tx('同样的年份结构', 'same year mix'), col: 'var(--muted)', rate: mk, lo: null, hi: null, n: null }];
    const narrow = $('stOdds').clientWidth < 520;   // phones get a narrower drawing so labels stay readable
    const max = Math.min(1, Math.max(.1, ...R.map(r => r.n === 0 ? 0 : (r.hi ?? r.rate ?? 0))) * 1.12), W = narrow ? Math.max(260, Math.floor($('stOdds').clientWidth)) : 640, rowH = 48, m = narrow ? { l: 92, r: 96 } : { l: 175, r: 165 }, H = R.length * rowH + 26;
    const X = v => m.l + v / max * (W - m.l - m.r);
    let s = svgOpen(W, H, chart('odds') + '. ' + R.map(r => `${r.lab} ${r.n === 0 ? tx('样本不足', 'no sample') : pc(r.rate)}${r.lo == null || !r.n ? '' : ` (${pc(r.lo)}–${pc(r.hi)}), ${r.hits}/${r.n}`}`).join('. '));
    for (let v = 0; v <= max + 1e-9; v += max > .5 ? .2 : max > .25 ? .1 : .05) s += `<line x1="${X(v)}" x2="${X(v)}" y1="0" y2="${H - 20}" stroke="var(--grid)"/><text x="${X(v)}" y="${H - 4}" text-anchor="middle">${(v * 100).toFixed(0)}%</text>`;
    R.forEach((r, i) => {
      const y = i * rowH + rowH / 2;
      if (r.on) s += `<rect x="-6" y="${y - rowH / 2 + 3}" width="${W + 6}" height="${rowH - 6}" rx="6" fill="var(--hl)"/>`;
      const sub = r.sub.length > (narrow ? 14 : 26) ? r.sub.slice(0, narrow ? 13 : 25) + '…' : r.sub;
      s += `<text x="0" y="${y - 2}" class="lbl" style="font-size:13px;fill:${r.plan ? 'var(--ink)' : 'var(--ink2)'}">${esc(r.lab)}</text><text x="0" y="${y + 13}"><title>${esc(r.sub)}</title>${esc(sub)}</text>`;
      if (r.n === 0) { s += `<text x="${m.l}" y="${y + 4}" class="note">${tx('没有可比的游戏', 'No comparable games')}</text>`; return; }
      if (r.rate == null) return;
      if (r.lo != null) s += `<line x1="${X(r.lo)}" x2="${X(r.hi)}" y1="${y}" y2="${y}" stroke="${r.col}" stroke-width="${r.plan ? 6 : 3}" stroke-linecap="round" opacity=".35"/>`;
      s += `<circle cx="${X(r.rate)}" cy="${y}" r="${r.plan ? 7 : 5}" fill="${r.col}" stroke="var(--surface)" stroke-width="2"/>
        <text x="${W - m.r + 12}" y="${y - 1}" class="lbl" style="font-size:15px">${pc(r.rate)}${r.plan && !narrow ? ` <tspan style="font-size:11px;fill:var(--muted);font-weight:400">${tx('估计', 'estimate')}</tspan>` : ''}</text>
        <text x="${W - m.r + 12}" y="${y + 14}">${r.n != null ? narrow ? `${fmt(r.hits)}/${fmt(r.n)}` : tx(`实际 ${fmt(r.hits)}/${fmt(r.n)} 款成功`, `observed ${fmt(r.hits)} of ${fmt(r.n)}`) : ''}${r.plan && r.n < SPARSE ? ' ⚠' : ''}</text>`;
    });
    $('stOdds').innerHTML = s + '</svg>';
  }
  function drawDiff(est, boot) {
    const a = S.active, el = $('stDiff'), others = S.plans.map((_, i) => i).filter(i => i !== a), P = S.plans, pp = v => (v >= 0 ? '+' : '−') + Math.abs(v * 100).toFixed(1);
    if (!others.length) { el.innerHTML = ''; return; }
    el.innerHTML = others.map(o => {
      const A = P[a], O = P[o], lane = esc(comboName());
      if (!est[a].n || !est[o].n) return tx(`在 ${lane} 里，方案 ${A.name} 或 ${O.name} 没有可比的历史游戏，无法比较。`, `In ${lane}, Plan ${A.name} or ${O.name} has no comparable past games, so they cannot be compared.`);
      if (A.price === O.price && A.lt === O.lt) return tx(`在 ${lane} 里，方案 ${A.name} 和 ${O.name} 落在同一组历史游戏里，数据分不出差别。`, `In ${lane}, Plans ${A.name} and ${O.name} fall into the same group of past games, so the data cannot tell them apart.`);
      const d = est[a].rate - est[o].rate, [lo, hi] = DB.interval(boot, x => x[a + 1] - x[o + 1]), sure = lo > 0 || hi < 0;
      const win = d >= 0 ? A.name : O.name;
      const verdict = sure ? tx(`方案 ${win} 的估计成功率更高`, `Plan ${win} has the higher estimate`)
        : tx('差异不明确', 'No clear difference');
      const warn = est[a].n < SPARSE || est[o].n < SPARSE ? tx('（有方案不足 30 款）', ' (under 30 games in one plan)') : '';
      return chartHelp(`<b>${A.name} − ${O.name} · ${pp(d)} ${tx('个百分点', 'percentage points')}</b> · ${verdict}${warn}${tx('。', '.')}`,
        `<p>${tx(`成功率差值的 95% 区间为 ${pp(lo)} 到 ${pp(hi)} 个百分点，${sure ? '不包含' : '包含'} 0。`,
          `The 95% interval (${pp(lo)} to ${pp(hi)} points) ${sure ? 'excludes' : 'includes'} zero.`)}</p>`);
    }).map(t => `<div>${t}</div>`).join('');
  }
  function drawTiers(id, title, B, cur) {
    const W = fitW($(id), 300, 240), H = 180, m = { l: 6, r: 6, t: 26, b: 34 }, n = B.length, step = (W - m.l - m.r) / n;
    const max = Math.max(.1, ...B.filter(b => b.n >= SPARSE).map(b => b.hi), ...B.map(b => b.rate || 0)) * 1.08, Y = v => H - m.b - Math.min(v, max) / max * (H - m.t - m.b);
    let s = svgOpen(W, H, title + '. ' + B.map(b => `${b.t} ${b.n < 10 ? tx('样本不足', 'too few') : pc(b.rate)}, n ${b.n}`).join('. ')) + `<text x="${m.l}" y="12" class="lbl">${title}</text>`;
    B.forEach((b, j) => {
      const x = m.l + j * step + step * .16, bw = step * .68, thin = b.n < SPARSE, on = j === cur, col = on ? PLAN_COL[S.active] : 'var(--seq1)';
      if (b.rate != null && b.n >= 10) {   // under 10 games the estimate is mostly the lane prior
        s += `<rect x="${x}" y="${Y(b.rate)}" width="${bw}" height="${H - m.b - Y(b.rate)}" rx="2" fill="${col}" opacity="${thin ? .25 : on ? 1 : .6}"><title>${b.t}: ${pc(b.rate)} · ${fmt(b.hits)}/${fmt(b.n)}</title></rect>`;
        if (!thin) s += `<line x1="${x + bw / 2}" x2="${x + bw / 2}" y1="${Y(b.lo)}" y2="${Y(b.hi)}" stroke="var(--ink2)" stroke-width="1.2"/>`;
        s += `<text x="${x + bw / 2}" y="${(thin ? Y(b.rate) : Math.min(Y(b.hi), Y(b.rate))) - 5}" text-anchor="middle" class="${on ? 'lbl' : ''}">${pc(b.rate, 0)}</text>`;
      } else s += `<text x="${x + bw / 2}" y="${H - m.b - 6}" text-anchor="middle">${b.n ? tx('太少', 'few') : '—'}</text>`;
      s += `<text x="${x + bw / 2}" y="${H - m.b + 14}" text-anchor="middle" class="${on ? 'lbl' : ''}">${esc(b.t.replace(/ languages?$/, ''))}</text><text x="${x + bw / 2}" y="${H - m.b + 26}" text-anchor="middle">n ${fmt(b.n)}</text>`;
    });
    $(id).innerHTML = s + `<line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}" stroke="var(--axis)"/></svg>`;
  }
  function drawHint(ifPrice, ifLang, cur) {
    const pl = S.plans[S.active], el = $('stHint');
    if (!cur.n) { el.innerHTML = tx(`在 ${esc(comboName())} 里，方案 ${pl.name} 没有可比的历史游戏，先换一个价格档或语言数。`, `In ${esc(comboName())}, Plan ${pl.name} has no comparable past games yet; try another price tier or number of languages.`); return; }
    // suggest a change only when its paired 95% range of the gain stays above zero
    const best = (B, curJ) => B.filter(b => b.j !== curJ && b.n >= SPARSE && b.dlo > 0).sort((a, b) => b.dlo - a.dlo)[0];
    const bp = best(ifPrice, pl.price), bl = best(ifLang, pl.lt), parts = [], pts = v => (v * 100).toFixed(1);
    const lane = esc(comboName());
    if (bp) parts.push(tx(`在 ${lane} 里，定价 <b>${bp.t}</b>（语言数相同）的游戏，成功率估计为 <b>${pc(bp.rate)}</b>，比方案 ${pl.name} 高 ${pts(bp.rate - cur.rate)} 个百分点（95% 区间 +${pts(bp.dlo)} 到 +${pts(bp.dhi)}）。`, `${lane} games priced <b>${bp.t}</b> (same number of languages) succeed an estimated <b>${pc(bp.rate)}</b> of the time, ${pts(bp.rate - cur.rate)} points above Plan ${pl.name} (95% range +${pts(bp.dlo)} to +${pts(bp.dhi)}).`));
    if (bl) parts.push(tx(`在 ${lane} 里，支持 <b>${bl.t}</b>（价格档相同）的游戏，成功率估计为 <b>${pc(bl.rate)}</b>，比方案 ${pl.name} 高 ${pts(bl.rate - cur.rate)} 个百分点（95% 区间 +${pts(bl.dlo)} 到 +${pts(bl.dhi)}）。`, `${lane} games supporting <b>${bl.t}</b> (same price tier) succeed an estimated <b>${pc(bl.rate)}</b> of the time, ${pts(bl.rate - cur.rate)} points above Plan ${pl.name} (95% range +${pts(bl.dlo)} to +${pts(bl.dhi)}).`));
    el.innerHTML = parts.length ? chartHelp(tx('部分档位的历史成功率较高。', 'Some tiers have higher historical success rates.'),
      `<p>${parts.join(' ')}</p><p>${tx('预算较大的游戏往往定价更高、支持的语言更多。这些差异不能预测更改方案后的结果。', 'Larger budgets can support higher prices and more languages. These comparisons cannot predict the result of changing your plan.')}</p>`)
      : tx(`在 ${lane} 里，单改价格或语言数，都没有哪一档能在 95% 区间内明显好过方案 ${pl.name}。`, `In ${lane}, no single change of price or languages clearly beats Plan ${pl.name} within its 95% range.`);
  }
  function drawSimilar(rows, pl) {
    const k = def(), scored = [];
    for (const r of rows) { if (!DB.inScope(r)) continue;   // 2025 games have not had time to collect reviews
      scored.push([r, DB.prominence(r, S.combo) - .12 * Math.abs(pTier(r) - pl.price) - .08 * Math.abs(lTier(r) - pl.lt) + Math.log10(1 + DB.col.reviews[r]) / 100]); }
    scored.sort((a, b) => b[1] - a[1]);
    const pick = want => scored.filter(([r]) => DB.hit(r, k) === want).slice(0, 6).map(([r]) => DB.game(r));
    const card = g => `<div><div class="st-game">${coverHtml(g)}</div>
        <div class="st-gcap"><b title="${esc(g.n)}">${esc(g.n)}</b><span>${g.y} · ${g.c ? money(g.c) : FREE()} · ${g.nl} ${tx('种语言', 'lang.')} · ${fmt(g.rv)} ${tx('评价', 'reviews')}</span></div></div>`;
    $('stSimHit').innerHTML = pick(1).map(card).join('') || `<div class="st-empty">—</div>`;
    $('stSimMiss').innerHTML = pick(0).map(card).join('') || `<div class="st-empty">—</div>`;
  }

  // ---------- player: find a game to play ----------
  // Step 1, "Recommend based on", holds games (up to five) and tags. A pick must carry at least one of the tags (any game
  // when there are none) and is scored against the games on the switches chosen beside them: the same rules as before.
  S.seeds = []; S.dims = { tags: true, price: false, rating: true, gems: false, liked: true }; S.pick = null; S.ptags = [];
  const likedTags = () => watch.get().tags.filter(DB_TAG_OK);
  const dimsNow = () => ({ ...S.dims, liked: !!S.dims.liked && S.ptags.length > 0 });   // the tag bonus counts the step-1 tags a pick carries
  const NEEDS_SEED = new Set(['tags', 'price']);   // with no game entered there is nothing to be similar to; ranking falls back to rating
  const DIMS = () => [
    ['tags', tx('玩法相近', 'Similar gameplay'), tx('标签重合，越少见、越靠前的标签越重要', 'rare and defining tags count more')],
    ['rating', tx('口碑接近或更好', 'Similar or better ratings'), tx('按评价数修正好评率，排名越低扣分越多', 'compares positive ratings adjusted for review count')],
    ['price', tx('价格相近', 'Similar price'), tx('价位和第 1 步的游戏接近', 'priced like the games in step 1')],
    ['gems', tx('冷门佳作', 'Hidden gems'), tx('好评高、但知道的人不多', 'well rated but not widely known')],
    ['liked', tx('带的标签越多越好', 'More of the tags'), tx('带有第 1 步里 2 个（或全部）标签加 0.10，1 个加 0.05；只调整顺序，不盖过其他维度', '+0.10 for carrying two of the step-1 tags (or all), +0.05 for one; it reorders, it does not outweigh the rest')]];
  const PICK_COL = ['#2e6f86', '#b55d36', '#4f7d3a', '#a77b1f', '#8e4a6e', '#5d5a9a'];
  let byAppid = null, recs = [];
  const rowOfAppid = a => { if (!DB) return null; if (!byAppid) { byAppid = new Map(); DB.col.appid.forEach((x, r) => byAppid.set(x, r)); } return byAppid.get(+a); };
  // the candidates: every game carrying at least one step-1 tag, or null (no limit) without tags
  function candidates() {
    if (!S.ptags.length) return null;
    const u = new Set(); S.ptags.forEach(t => DB.withTags([t]).forEach(r => u.add(r))); return [...u];
  }
  const tagsSaid = ts => tx(`「${ts.map(t => esc(tagLabel(t))).join('」「')}」`, ts.map(esc).join(', '));
  function renderPlayer() {
    const body = $('stBody'), g = r => DB.game(r), drag = canDrag.matches;
    const dn = dimsNow(), only = candidates();
    recs = S.seeds.length || only ? DB.recommend(S.seeds, dn, 6, only, dn.liked ? S.ptags : []) : [];
    if (!recs.some(x => x.r === S.pick)) S.pick = recs.length ? recs[0].r : null;   // the first pick is explained right away
    const dragAttr = spec => drag ? ` draggable="true" data-drag-like="${esc(spec)}" title="${tx('可拖到左侧「♥ 我喜欢的」收藏', 'Drag to ♥ Liked to keep it')}"` : '';
    const gameCard = r => { const x = g(r);
      return `<div class="st-seed"${dragAttr('games:' + x.appid)}><div class="st-game sm">${coverHtml(x)}</div><div><b>${esc(x.n)}</b><span>${x.y} · ${x.p == null ? '—' : pc(x.p, 0)} ${tx('好评', 'positive')}</span></div><button type="button" data-unseed="${r}" aria-label="${tx('移除', 'Remove')} ${esc(x.n)}">×</button></div>`; };
    const tagCard = t => tagSeed(t, 'data-unptag');
    const empty = !S.seeds.length && !S.ptags.length;
    const demo = empty ? `<button type="button" class="st-example" data-example="1">
      <span class="st-covers"><img src="${coverUrl(413150)}" alt=""><img src="${coverUrl(367520)}" alt=""></span>
      <span><b>${tx('试用这两款游戏 →', 'Try these two games →')}</b>Stardew Valley + Hollow Knight</span>
    </button>` : '';
    const step = (n, title, cap) => `<h3 class="st-step"><i class="st-n">${n}</i>${title}</h3>${cap ? `<p class="st-stepcap">${cap}</p>` : ''}`;
    const pool = S.ptags.length ? tx(`带有${tagsSaid(S.ptags)}中任一标签`, `carrying any of ${tagsSaid(S.ptags)}`) : '';
    body.innerHTML = `
      <section class="st-stepsec" id="stBasis" tabindex="-1">${step(1, tx('选择喜欢的游戏', 'Choose your favorites'), tx('搜索游戏或点选「我喜欢的」里的卡片。添加标签后，只推荐至少带有其中一个标签的游戏。', 'Search or choose from ♥ Liked. Add tags to limit picks to games with at least one of them.'))}
        <div class="st-card st-pin st-in" id="stIn" data-drop="${tx('松手，加入推荐依据', 'Drop to add it here')}">
          <div class="st-pcol">
            <div class="st-search"><input id="stQ" autocomplete="off" placeholder="${tx('搜索游戏或标签…', 'Search a game or tag…')}" aria-label="${tx('搜索游戏或标签', 'Search a game or tag')}"><div class="st-sugg" id="stSugg" role="listbox"></div></div>
            <h4 class="st-sub">${tx('游戏', 'Games')}<small>${S.seeds.length} / 5</small></h4>
            ${empty ? demo : `<div class="st-seeds">${S.seeds.map(gameCard).join('') || `<p class="st-slot">${tx('添加游戏让推荐更贴近你的喜好。', 'Add a game for more personal picks.')}</p>`}</div>`}
            <h4 class="st-sub">${tx('标签', 'Tags')}<small>${only ? tx(`候选 ${fmt(only.length)} 款`, `${fmt(only.length)} candidates`) : tx('可选 · 不限类型', 'optional · all genres')}</small></h4>
            <div class="st-seeds">${S.ptags.map(tagCard).join('')}</div>
            ${recs.length ? `<button type="button" class="st-btn pri st-to-picks" data-scroll="stPicks">${tx(`查看 ${recs.length} 款推荐 ↓`, `See ${recs.length} picks ↓`)}</button>` : ''}
          </div>
          <div class="st-pcol"><h4 class="st-sub">${tx('比较时你在意什么？', 'What matters to you?')}</h4>
            <div class="st-dims">${DIMS().map(([k, t, d]) => { const noTag = k === 'liked' && !S.ptags.length, off = (!S.seeds.length && NEEDS_SEED.has(k)) || noTag; return `<button type="button" data-dim="${k}" class="${S.dims[k] && !off ? 'on' : ''}" aria-pressed="${!!S.dims[k] && !off}"${off ? ' disabled' : ''}><b>${t}</b><small>${noTag ? tx('先在第 1 步加标签', 'add tags in step 1 first') : off ? tx('先在第 1 步加一款游戏', 'add a game in step 1 first') : d}</small></button>`; }).join('')}</div></div>
        </div></section>
      <section class="st-stepsec" id="stPicks" tabindex="-1">${step(2, tx('为你推荐', 'Recommended for you'), recs.length ? tx('点卡片查看推荐理由，点 ♡ 收藏。', 'Open a card to see why it fits. Tap ♡ to save it.')
          + (S.seeds.length ? '' : ' ' + tx(`第 1 步还没有游戏，先列出${pool}、口碑很好、风格各不相同的游戏（好评率按评价数修正，评价少的会被拉向平均）。加一款游戏，推荐会更贴近你。`, `No games in step 1 yet, so these are highly rated games ${pool}, of different kinds (ratings are adjusted for review count, so games with few reviews are pulled toward average). Add a game to make them personal.`)) : '')}
        ${empty ? `<div class="st-preview">${tx('选好游戏或标签后，这里会显示最多六款推荐。点一款，就能在第 3 步逐项对比。', 'Choose a game or tag to get up to six picks here. Open one for a side-by-side comparison in step 3.')}</div>`
          : !recs.length ? `<div class="st-empty">${!Object.values(dn).some(Boolean) ? tx('至少选一个比较维度。', 'Pick at least one thing that matters.') : tx('带有这些标签的游戏里没有符合条件的。换个标签试试。', 'No game with these tags qualifies. Try another tag.')}</div>`
          : `<div class="st-recs">${recs.map(recCard).join('')}</div>`}</section>
      ${recs.length ? `<section class="st-stepsec" id="stWhySec" tabindex="-1"><button type="button" class="st-btn st-back" data-scroll="stPicks">${tx('↑ 返回推荐', '↑ Back to picks')}</button>${step(3, tx('为什么推荐', 'Why this game'), '')}<div class="st-card" id="stWhy"></div></section>` : ''}`;
    if (recs.length) drawWhy();
    wirePlayer();
  }
  function headline(x) {
    const g = DB.game(x.r);
    const pt = S.ptags.length ? DB.tagsOf(x.r).filter(t => S.ptags.includes(t)).map(tagLabel).join('、') : '';
    if (!S.seeds.length && !S.ptags.length) return ['rating', S.dims.gems && x.gem ? tx(`冷门佳作：${fmt(g.rv)} 条评价，${pc(g.p, 0)} 好评`, `Hidden gem: ${fmt(g.rv)} reviews, ${pc(g.p, 0)} positive`) : tx(`口碑很好：${pc(g.p, 0)} 好评，${fmt(g.rv)} 条评价`, `Highly rated: ${pc(g.p, 0)} positive from ${fmt(g.rv)} reviews`)];
    if (!S.seeds.length) return ['rating', S.dims.gems && x.gem ? tx(`「${pt}」里的冷门佳作：${fmt(g.rv)} 条评价，${pc(g.p, 0)} 好评`, `Hidden ${pt} gem: ${fmt(g.rv)} reviews, ${pc(g.p, 0)} positive`) : tx(`「${pt}」里口碑很好：${pc(g.p, 0)} 好评，${fmt(g.rv)} 条评价`, `Highly rated ${pt} game: ${pc(g.p, 0)} positive from ${fmt(g.rv)} reviews`)];
    const s = DB.name(S.seeds[x.best]);
    if (S.dims.gems && x.gem) return ['gem', tx(`冷门佳作：${fmt(g.rv)} 条评价，${pc(g.p, 0)} 好评`, `Hidden gem: ${fmt(g.rv)} reviews, ${pc(g.p, 0)} positive`)];
    // a weak tag match (under 15 of 100) is not called "plays like"; if a liked tag brought it in, say that instead
    if (dimsNow().liked && x.liked.length && (!S.dims.tags || x.dims.tags < .15)) return ['liked', tx(`带有${tagsSaid(x.liked)}`, `Carries ${tagsSaid(x.liked)}`)];
    if (S.dims.tags && x.shared.length && x.dims.tags >= .15) return ['tags', tx(`玩起来像 ${s}`, `Plays like ${s}`)];
    if (S.dims.rating) { const lo = Math.min(...S.seeds.map(r => DB.ratio(r) ?? 0));
      return ['rating', (g.p ?? 0) >= lo ? tx(`口碑不输你的游戏：${pc(g.p, 0)} 好评`, `Rated as well as your games: ${pc(g.p, 0)}`) : tx(`口碑不错：${pc(g.p, 0)} 好评`, `Well rated: ${pc(g.p, 0)} positive`)]; }
    if (S.dims.price) return ['price', tx(`和 ${s} 价位相近`, `Priced like ${s}`)];
    return ['gem', tx(`口碑好、知道的人不多：${pc(g.p, 0)} 好评`, `Well rated, not widely known: ${pc(g.p, 0)}`)];
  }
  function recCard(x, i) {
    const g = DB.game(x.r), [kind, why0] = headline(x), on = S.pick === x.r, dn = dimsNow();
    const why = why0 + (dn.liked && x.liked.length && kind !== 'liked' ? tx(` · 带有${x.liked.map(t => '「' + tagLabel(t) + '」').join('')}`, ` · carries ${x.liked.join(', ')}`) : '');
    const bars = DIMS().filter(([k]) => dn[k] && x.dims[k] != null).map(([k, t]) => `<div class="st-db"><span>${t}</span><i><b style="width:${Math.round(x.dims[k] * 100)}%;background:${PICK_COL[i]}"></b></i><em>${Math.round(x.dims[k] * 100)}</em></div>`).join('');
    const liked = watch.has('games', g.appid);
    return `<article class="st-rec ${on ? 'on' : ''}" style="--pc:${PICK_COL[i]}" data-rec="${x.r}"${canDrag.matches ? ` draggable="true" data-drag-like="games:${g.appid}"` : ''}>
      <div class="st-game">${coverHtml(g)}<span class="st-num">${i + 1}</span>${canDrag.matches ? `<span class="st-drag-pill">⠿ ${tx('拖到收藏', 'Drag to Liked')}</span>` : ''}</div>
      <div class="st-rb"><h4 title="${esc(g.n)}">${esc(g.n)}</h4><div class="st-meta">${g.y} · ${fmt(g.rv)} ${tx('评价', 'reviews')} · ${pc(g.p, 0)} ${tx('好评', 'positive')} · ${g.c ? money(g.c) : FREE()}</div>
        <div class="st-why">${esc(why)}</div>
        <div class="st-tags">${[...(dn.liked ? x.liked : []), ...x.shared.filter(t => !(dn.liked && x.liked.includes(t)))].slice(0, 4).map(t => `<span class="${dn.liked && x.liked.includes(t) ? 'lk' : ''}">${dn.liked && x.liked.includes(t) ? '✓ ' : ''}${esc(tagLabel(t))}</span>`).join('')}</div>
        <div class="st-dbs">${bars}</div>
        <div class="st-ract"><button type="button" class="st-btn ${on ? 'pri' : ''}" data-pick="${x.r}">${tx('查看推荐理由 ↓', 'Why this game ↓')}</button>
          <button type="button" class="st-btn st-like${liked ? ' on' : ''}" data-like-game="${g.appid}" aria-pressed="${liked}" title="${liked ? tx('从我喜欢的里移除', 'Remove from your likes') : tx('加入我喜欢的', 'Add to your likes')}">${liked ? '♥' : '♡'}<span class="vh">${esc(g.n)}</span></button></div></div></article>`;
  }
  // one row of a two-game comparison: both games on one shared scale, each on its own line so equal values never hide each other
  function dumbRow(label, delta, sc, a, b, fmtv) {
    const cw = ($('stWhy') || document.body).clientWidth, narrow = cw < 560, W = Math.round(Math.max(260, Math.min(760, narrow ? cw - 30 : cw - 360))), H = 66, m = { l: 10, r: 10 };   // drawn near 1:1 so text stays body-sized
    const tf = v => sc.log ? Math.log10(Math.max(v, 0) + 1) : v, A = tf(sc.a), B2 = tf(sc.b);
    const X = v => m.l + (Math.min(Math.max(tf(v), A), B2) - A) / (B2 - A) * (W - m.l - m.r);
    let g = `<svg viewBox="0 0 ${W} ${H}" class="st-dsvg" role="img" aria-label="${esc(label)} · ${esc([a,b].map(p => p.short + ' ' + (p.v == null ? tx('没有数据', 'no data') : fmtv(p.v))).join(', '))}"><line x1="${m.l}" x2="${W - m.r}" y1="${H - 16}" y2="${H - 16}" stroke="var(--grid)"/>`;
    const ticks = narrow && sc.ticksN ? sc.ticksN : sc.ticks;
    ticks.forEach((t, k) => g += `<line x1="${X(t)}" x2="${X(t)}" y1="${H - 19}" y2="${H - 13}" stroke="var(--axis)"/><text x="${X(t)}" y="${H - 2}" text-anchor="${k === 0 ? 'start' : k === ticks.length - 1 ? 'end' : 'middle'}">${(sc.tf || fmtv)(t)}${k === ticks.length - 1 && sc.plus ? '+' : ''}</text>`);
    if (a.v != null && b.v != null) g += `<line x1="${X(a.v)}" x2="${X(b.v)}" y1="14" y2="34" stroke="var(--muted)" stroke-dasharray="2 3"/>`;
    for (const [p, y] of [[a, 14], [b, 34]]) {
      if (p.v == null) { g += `<text x="${m.l}" y="${y + 4}" class="st-dna">${esc(p.short)}: ${tx('没有数据', 'no data')}</text>`; continue; }
      const x = X(p.v), right = x > W - (narrow ? 120 : 170);
      g += `<circle cx="${x}" cy="${y}" r="${p.ref ? 6 : 7.5}" fill="${p.ref ? 'var(--surface)' : p.col}" stroke="var(--ink)" stroke-width="${p.ref ? 2 : 1.5}"/>`
        + `<text x="${right ? x - 12 : x + 12}" y="${y + 4}" text-anchor="${right ? 'end' : 'start'}" class="st-dv"><tspan class="st-dvn">${esc(p.short)}</tspan> ${fmtv(p.v)}</text>`;
    }
    return `<div class="st-dr"><div class="st-drh"><b>${label}</b><span>${delta}</span></div>${g}</svg></div>`;
  }
  function drawWhy() {
    const el = $('stWhy'); if (!el) return;
    const x = recs.find(r => r.r === S.pick);
    if (!x) { el.innerHTML = ''; return; }
    const g = DB.game(x.r), i = recs.indexOf(x), seeds = S.seeds.map(r => DB.game(r)), cut = v => v.length > 22 ? v.slice(0, 21) + '…' : v;
    // reference: the closest of your games, or with no games entered, the tag's typical (median) game
    let ref;
    if (seeds.length) ref = seeds[x.best];
    else {
      const pool = (S.ptags.length ? S.ptags : likedTags()).map(t => [t]), rs = new Set();   // any step-1 tag
      pool.forEach(ts => DB.withTags(ts).forEach(r => { if (DB.col.reviews[r] >= 50) rs.add(r); }));
      const rows = [...rs], med = f => { const v = rows.map(f).filter(z => z != null).sort((p, q) => p - q); return medianOf(v); };
      const label = (S.ptags.length ? S.ptags : likedTags()).map(tagLabel).join(' / ');
      ref = { n: tx(`「${label}」中位游戏`, `typical ${label} game`), c: med(r => DB.price[r]), p: med(r => DB.ratio(r)), rv: med(r => DB.col.reviews[r]), typical: true };
    }
    const A = { v: null, short: cut(ref.n), ref: true }, Bp = { v: null, short: cut(g.n), col: PICK_COL[i] };
    const rowD = (label, delta, sc, f, fmtv) => dumbRow(label, delta, sc, { ...A, v: f(ref) }, { ...Bp, v: f(g) }, fmtv);
    const parts = [], rn = `<b>${esc(ref.n)}</b>`;
    const order = x.seedScores.map((v, j) => [v, j]).sort((a, b) => b[0] - a[0]);
    if (S.dims.tags && seeds.length) {
      const chips = x.shared.slice(0, 8).map(t => `<span class="st-tg">${esc(t)}</span>`).join(' ');
      parts.push(`<div class="st-dr"><div class="st-drh"><b>${tx('玩法', 'Gameplay')}</b><span>${tx(`和 ${rn} 标签匹配 ${Math.round(x.dims.tags * 100)}%`, `${Math.round(x.dims.tags * 100)}% tag match with ${rn}`)}</span></div>
        <div class="st-chips">${chips ? tx('共同标签：', 'Both are tagged ') + chips : tx('没有共同的主要标签。', 'No major tags in common.')}</div></div>`);
    }
    const moneyV = v => v ? money(v) : FREE(), pts = v => Math.abs(Math.round(v * 100));
    if (S.dims.price) {
      const dv = (g.c || 0) - (ref.c || 0);
      const delta = !g.c && !ref.c ? tx('都免费', 'Both are free') : Math.abs(dv) < .005 ? tx(`和 ${rn} 同价`, `Same price as ${rn}`)
        : dv < 0 ? tx(`比 ${rn} 便宜 <b>${money(-dv)}</b>`, `<b>${money(-dv)} cheaper</b> than ${rn}`) : tx(`比 ${rn} 贵 <b>${money(dv)}</b>`, `<b>${money(dv)} more</b> than ${rn}`);
      parts.push(rowD(tx('价格', 'Price'), delta, { a: 0, b: 70, log: true, plus: true, ticks: [0, 5, 10, 20, 40, 70], ticksN: [0, 5, 10, 20, 70], tf: v => v ? '$' + Math.round(v) : FREE() }, z => z.c ?? 0, moneyV));
    }
    if (S.dims.rating || S.dims.gems || !seeds.length) {
      const dv = g.p != null && ref.p != null ? g.p - ref.p : null;
      const delta = dv == null ? tx('缺少好评率', 'Rating missing') : Math.abs(dv) < .005 ? tx(`和 ${rn} 一样`, `Same as ${rn}`)
        : dv > 0 ? tx(`比 ${rn} 高 <b>${pts(dv)} 个百分点</b>`, `<b>${pts(dv)} points higher</b> than ${rn}`) : tx(`比 ${rn} 低 ${pts(dv)} 个百分点`, `${pts(dv)} points lower than ${rn}`);
      parts.push(rowD(tx('好评率', 'Positive reviews'), delta, { a: .4, b: 1, ticks: [.4, .6, .8, 1] }, z => z.p, v => pc(v, 0)));
    }
    if (S.dims.gems || !seeds.length) {
      const k2 = ref.rv && g.rv ? g.rv / ref.rv : null;
      const delta = k2 == null ? '' : k2 < .9 ? tx(`评价数是 ${rn} 的 1/${(1 / k2).toFixed(k2 > .2 ? 1 : 0)}，知道的人更少`, `${(1 / k2).toFixed(k2 > .2 ? 1 : 0)}× fewer reviews than ${rn}: less known`) : k2 > 1.1 ? tx(`评价数是 ${rn} 的 ${k2.toFixed(1)} 倍`, `${k2.toFixed(1)}× the reviews of ${rn}`) : tx(`评价数和 ${rn} 差不多`, `About as many reviews as ${rn}`);
      parts.push(rowD(tx('评价数（知名度，对数刻度）', 'Reviews (how known, log scale)'), delta + (x.gem ? tx('；评价少、好评高，是冷门佳作', '; few reviews and well rated: a hidden gem') : ''), { a: 10, b: 500000, log: true, ticks: [10, 100, 1000, 10000, 100000, 500000], ticksN: [10, 1000, 100000] }, z => z.rv, v => fmtK(v)));
    }
    let lead = '';
    if (seeds.length > 1 && order[0][0] - order[order.length - 1][0] > .01) lead = order[0][0] - order[1][0] <= .01
      ? tx(`和 <b>${esc(seeds[order[0][1]].n)}</b>、<b>${esc(seeds[order[1][1]].n)}</b> 一样接近；下面和前者对比。`, `Equally close to <b>${esc(seeds[order[0][1]].n)}</b> and <b>${esc(seeds[order[1][1]].n)}</b>; compared with the first below.`)
      : tx(`第 1 步的游戏里，它最接近 <b>${esc(ref.n)}</b>，下面逐项对比。`, `Of the games in step 1, it is nearest to <b>${esc(ref.n)}</b>; compared item by item below.`);
    else if (seeds.length) lead = tx(`下面和第 1 步的 <b>${esc(ref.n)}</b> 逐项对比。`, `Compared item by item with <b>${esc(ref.n)}</b> from step 1.`);
    else lead = tx(`下面和${esc(ref.n)}（50+ 评价）对比。`, `Compared with the ${esc(ref.n)} (median of those with 50+ reviews).`);
    el.innerHTML = `<div class="st-whyp" style="--pc:${PICK_COL[i]}"><div><div class="st-game">${coverHtml(g)}<span class="st-num">${i + 1}</span></div>
        <a class="st-store-link" href="https://store.steampowered.com/app/${g.appid}/" target="_blank" rel="noopener">${tx('在 Steam 查看 ↗', 'View on Steam ↗')}</a></div>
      <div class="st-whyb"><h3 class="st-whyh">${esc(g.n)}</h3>
        ${chartHelp(`<strong>${chart('picks')}</strong>`, `<p>${lead}</p><p>${tx('空心圆是参考值，实心圆是推荐游戏。每一行越往右数值越高，各行刻度不同。','The open circle is the reference and the filled circle is the pick. Values increase to the right. Each row uses its own scale.')}</p>`)}
        <div class="st-dleg"><span><i class="o"></i>${esc(ref.n)}</span><span><i style="background:${PICK_COL[i]}"></i>${esc(g.n)}</span></div>
        ${parts.join('')}</div></div>`;
  }
  function wirePlayer() {
    const body = $('stBody');
    body.onclick = e => {
      const jump = e.target.closest('[data-scroll]');
      if (jump) { showSection(jump.dataset.scroll); return; }
      const t = e.target.closest('[data-unseed],[data-dim],[data-pick],[data-example],[data-seed],[data-ptag],[data-unptag],[data-like-game],[data-rec]'); if (!t) return;
      if (t.dataset.ptag) { if (!S.ptags.includes(t.dataset.ptag)) S.ptags.push(t.dataset.ptag); render(); $('stQ')?.focus(); return; }
      if (t.dataset.rec) { if (+t.dataset.rec !== S.pick) { S.pick = +t.dataset.rec; renderPlayerPick(); } else showSection('stWhySec'); return; }   // the whole card picks it
      if (t.dataset.likeGame) { watch.toggle('games', +t.dataset.likeGame); const b = root.querySelector(`[data-like-game="${t.dataset.likeGame}"]`); if (b) b.focus({ preventScroll: true }); return; }
      if (t.dataset.unptag) { S.ptags = S.ptags.filter(x => x !== t.dataset.unptag); render(); return; }
      if (t.dataset.unseed) { S.seeds = S.seeds.filter(r => r !== +t.dataset.unseed); render(); const q = $('stQ'); if (q) q.focus(); return; }
      else if (t.dataset.dim) { const k = t.dataset.dim; S.dims[k] = !S.dims[k]; render(); const b = root.querySelector(`[data-dim="${k}"]`); if (b) b.focus({ preventScroll: true }); return; }
      else if (t.dataset.pick) { S.pick = +t.dataset.pick; renderPlayerPick(); return; }
      else if (t.dataset.example) S.seeds = [413150, 367520].map(rowOfAppid).filter(r => r != null);
      else if (t.dataset.seed) { addSeed(+t.dataset.seed); render(); const q = $('stQ'); if (q) q.focus(); return; }
      render();
    };
    const q = $('stQ'), sug = $('stSugg'); if (!q) return;
    let tm = 0;
    q.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => {
      const ql = q.value.trim().toLowerCase(), full = S.seeds.length >= 5;
      const tags = ql ? Object.keys(T).filter(t => !S.ptags.includes(t) && (t + ' ' + (T[t].zh || '') + ' ' + T[t].name).toLowerCase().includes(ql))
        .sort((a, b) => (a.toLowerCase().indexOf(ql) - b.toLowerCase().indexOf(ql)) || T[b].n - T[a].n).slice(0, 4) : [];
      const rows = DB.search(q.value, 6).filter(r => !S.seeds.includes(r));
      sug.innerHTML = tags.map(t => `<button type="button" role="option" data-ptag="${esc(t)}"><b>${esc(tagLabel(t))}</b><span>${tx('标签', 'tag')} · ${fmt(T[t].n)} ${tx('款', 'games')}</span></button>`).join('')
        + rows.map(r => { const g = DB.game(r); return `<button type="button" role="option" data-seed="${r}"><b>${esc(g.n)}</b><span>${tx('游戏', 'game')} · ${g.y} · ${fmt(g.rv)} ${tx('评价', 'reviews')}${full ? tx('（替换最后一款）', ' (replaces the last)') : ''}</span></button>`; }).join('')
        || (q.value.trim() ? `<div class="st-none">${tx(`没找到“${esc(q.value.trim())}”。试试英文原名，或名字的一部分。`, `Nothing matches “${esc(q.value.trim())}”. Try the English name or part of it.`)}</div>` : '');
      sug.classList.toggle('open', !!sug.innerHTML); }, 120); });
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = sug.querySelector('[data-ptag],[data-seed]'); if (b) b.click(); } if (e.key === 'Escape') sug.classList.remove('open'); });
  }
  const togglePtag = t => { S.ptags = S.ptags.includes(t) ? S.ptags.filter(x => x !== t) : [...S.ptags, t]; };
  const addSeed = r => { if (!S.seeds.includes(r)) { if (S.seeds.length >= 5) S.seeds[4] = r; else S.seeds.push(r); } };   // five at most: the last gives way
  // A card dropped on the current selection. In Find a game joins its games (the fifth is replaced when full) and a tag its tags;
  // in Plan a tag joins the combo and a game becomes the benchmark.
  function useDropped(spec) {
    const [k, id] = spec.split(/:(.*)/s), plan = S.mode !== 'player';
    if (k === 'games') { const r = rowOfAppid(id); if (r == null) return; if (plan) { S.bench = r; S.view = 'lane'; } else addSeed(r); }
    else if (k === 'tags' && (plan ? DB.tags.includes(id) : DB_TAG_OK(id))) { const list = plan ? S.combo : S.ptags; if (!list.includes(id)) list.push(id); }
    else return;
    try { localStorage.setItem('city-dragged', '1'); } catch (err) {}
    rerenderKeepingInput();
    const z = $('stIn'); if (z) { z.classList.remove('fresh'); void z.offsetWidth; z.classList.add('fresh'); }
  }
  function renderPlayerPick() {   // a pick only changes highlights, not the ranking
    const hostEl = root.querySelector('.st-recs'); if (hostEl) hostEl.innerHTML = recs.map(recCard).join('');
    drawWhy(); syncHash();
    showSection('stWhySec');
  }

  // ---------- charts ----------
  const svgOpen = (W, H, title, role = 'img') => `<svg viewBox="0 0 ${W} ${H}" role="${role}" aria-label="${esc(title)}">`;
  // a chart designed W0 wide is redrawn at the host's width when the host is narrower, instead of being scaled down
  const fitW = (hostEl, W0, min = 260) => { const cw = hostEl ? hostEl.clientWidth : 0; return cw && cw < W0 ? Math.max(min, Math.floor(cw)) : W0; };
  function drawLaneMap(L) {
    const W = fitW($('stMap'), 560), narrow = W < 460, H = narrow ? 340 : 380, m = { l: narrow ? 34 : 46, r: narrow ? 10 : 18, t: 14, b: 40 };
    const pts = L.comp.slice().sort((a, b) => b.n - a.n).slice(0, 45).filter(c => c.lastShare > 0);
    const me = { tag: null, lastShare: L.years[L.years.length - 1].share, ratio: L.all.ratio, n: L.all.n };
    if (!pts.length || !me.ratio) { $('stMap').innerHTML = `<div class="st-empty">${tx('这个组合的搭配标签太少。', 'Too few companion tags for this combo.')}</div>`; return; }
    const xs = [...pts.map(p => p.lastShare), me.lastShare].filter(v => v > 0), ys = [...pts.map(p => p.ratio), me.ratio];
    const x0 = Math.log10(Math.min(...xs) * .7), x1 = Math.log10(Math.max(...xs, .012) * 1.4), yMax = Math.min(8, Math.max(2, ...ys) * 1.08);
    const X = v => m.l + (Math.log10(Math.max(v, 10 ** x0)) - x0) / (x1 - x0) * (W - m.l - m.r), Y = v => H - m.b - Math.min(v, yMax) / yMax * (H - m.t - m.b);
    const xs1 = X(.01), y1 = Y(1);
    let s = svgOpen(W, H, chart('scatter') + tx(`，当前组合为大盘的 ${times(me.ratio)}，用方向键选点`, `. Current combination ${times(me.ratio)} the market. Use arrow keys to browse.`), 'group') + `<rect x="${m.l}" y="${m.t}" width="${Math.max(0, xs1 - m.l)}" height="${y1 - m.t}" fill="var(--zone-blue)"/>
      <rect x="${xs1}" y="${y1}" width="${Math.max(0, W - m.r - xs1)}" height="${H - m.b - y1}" fill="var(--zone-red)"/>
      <text x="${m.l + 8}" y="${m.t + 16}" class="st-zone b">${narrow ? tx('不挤、跑赢', 'Uncrowded, ahead') : tx('不挤、跑赢大盘', 'Uncrowded, beats the market')}</text>
      <text x="${W - m.r - 8}" y="${H - m.b - 8}" text-anchor="end" class="st-zone r">${narrow ? tx('拥挤、落后', 'Crowded, behind') : tx('拥挤、低于大盘', 'Crowded, below the market')}</text>
      <line x1="${m.l}" x2="${W - m.r}" y1="${y1}" y2="${y1}" stroke="var(--ink2)" stroke-dasharray="4 4"/><text x="${W - m.r - 4}" y="${y1 - 5}" text-anchor="end" class="note">1× = ${tx('大盘', 'market')}</text>
      <line x1="${xs1}" x2="${xs1}" y1="${m.t}" y2="${H - m.b}" stroke="var(--axis)" stroke-dasharray="2 4"/>`;
    for (const v of narrow ? [.001, .01, .1] : [.0005, .001, .002, .005, .01, .02, .05, .1]) { const x = X(v); if (Math.log10(v) >= x0 && Math.log10(v) <= x1) s += `<text x="${x}" y="${H - m.b + 16}" text-anchor="middle">${pc(v, v < .01 ? 1 : 0)}</text>`; }
    for (let v = 0; v <= yMax; v += yMax > 5 ? 2 : 1) s += `<text x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end">${v}×</text>`;
    s += `<text x="${W - m.r}" y="${H - 4}" text-anchor="end">${narrow ? tx('2024 新作占比 →', '2024 release share →') : tx('2024 年新作中的占比（对数）→', 'share of 2024 releases (log) →')}</text>`;
    // priority: best three by the low end of the range, then the five with most games (the tags people look for), then the two worst
    const order = [...pts.filter(guidedTag), ...[...pts].sort((a, b) => b.lo - a.lo).slice(0, 3), ...[...pts].sort((a, b) => b.n - a.n).slice(0, 5), ...[...pts].sort((a, b) => a.ratio - b.ratio).slice(0, 2)];
    const lab = new Map(); order.forEach((p, i) => { if (!lab.has(p.tag)) lab.set(p.tag, i); });
    const r = n => Math.min(14, 3 + Math.sqrt(n) / 2.4), mx = X(me.lastShare), my = Y(me.ratio), mr = Math.min(18, r(me.n) + 3);
    // labels: best first, skipped when they would collide with one already placed (or with the zone titles)
    const zw = narrow ? 120 : 200, labelX = Math.max(m.l + 48, Math.min(mx, W - m.r - 48));
    const labelY = my - mr < m.t + 18 ? my + mr + 18 : my - mr - 8;
    const boxes = [[m.l, m.t, m.l + zw, m.t + 22], [W - m.r - zw, H - m.b - 22, W - m.r, H - m.b],
      [labelX - 50, labelY - 16, labelX + 50, labelY + 4], [mx - mr, my - mr, mx + mr, my + mr]];
    const free = b => !boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    let labels = '';
    for (const p of pts.filter(p => lab.has(p.tag)).sort((a, b) => lab.get(a.tag) - lab.get(b.tag))) {
      const cx = X(p.lastShare), cy = Y(p.ratio), tw = 14 + tagLabel(p.tag).replace(/[^\x00-\x7f]/g, 'xx').length * 7, rr = r(p.n) + 4;
      const R = [cx + rr, cy - 8, cx + rr + tw, cy + 6], Lb = [cx - rr - tw, cy - 8, cx - rr, cy + 6];
      const fitsR = R[2] < W - m.r, fitsL = Lb[0] > m.l;
      const bx = [fitsR && R, fitsL && Lb].find(b => b && free(b)); if (!bx) continue;
      const right = bx === R;
      boxes.push(bx);
      labels += `<text x="${right ? bx[0] : bx[2]}" y="${cy + 4}" text-anchor="${right ? 'start' : 'end'}" class="lbl halo">+ ${esc(tagLabel(p.tag))}</text>`;
    }
    for (const p of pts) s += `<circle class="st-dot" role="button" tabindex="-1" aria-label="${tx('加入', 'Add')} ${esc(tagLabel(p.tag))}, ${esc(moveTip(p, me.ratio))}" data-add="${esc(p.tag)}" data-tip="${esc(p.tag)}" cx="${X(p.lastShare)}" cy="${Y(p.ratio)}" r="${r(p.n)}" fill="${tagColor(p.tag)}" fill-opacity=".5" stroke="${tagColor(p.tag)}" opacity=".9"/>`;
    s += labels;
    s += `<circle cx="${mx}" cy="${my}" r="${mr}" fill="none" stroke="var(--ink)" stroke-width="2.5"/><circle cx="${mx}" cy="${my}" r="3" fill="var(--ink)"/>
      <text x="${labelX}" y="${labelY}" text-anchor="middle" class="lbl halo" style="font-size:12.5px">${tx('当前组合', 'Current combo')}</text></svg>`;
    const hostEl = $('stMap'); hostEl.innerHTML = s;
    const by = new Map(pts.map(p => [p.tag, p]));
    const svg = hostEl.querySelector('svg');
    enablePlotKeys(svg, '.st-dot');
    svg.addEventListener('focusin', e => {
      const r = e.target.getBoundingClientRect();
      showPoint({target: e.target, clientX: r.right, clientY: r.top});
    });
    svg.addEventListener('focusout', hideTip);
    const showPoint = e => { const t = e.target.dataset && e.target.dataset.tip; if (!t) return hideTip(); const p = by.get(t);
      showTip(e, `<b>${esc(comboName())} + ${esc(tagLabel(t))}</b>${row(tx('当前组合', 'Current combo'), times(me.ratio))}${row(tx('游戏数', 'Games'), fmt(p.n))}${row(tx('vs 大盘', 'vs market'), `${times(p.ratio)} (${times(p.lo)}–${times(p.hi)})`)}${row(tx('2024 新作', '2024 releases'), `${fmt(p.last)} · ${pc(p.lastShare, 2)}`)}${note(tx('点击加入组合', 'Click to add to the combo'))}`); };
    hostEl.onmousemove = showPoint;
    hostEl.onmouseleave = hideTip;
  }
  function drawTrend(L) {
    const W = fitW($('stTrend'), 560), narrow = W < 460, H = narrow ? 340 : 380, m = { l: narrow ? 36 : 46, r: narrow ? 10 : 18, t: 16, b: 30 }, ys = L.years, n = ys.length, gap = 26;
    const hTop = 120, top0 = m.t, bot0 = m.t + hTop + gap, hBot = H - m.b - bot0;
    const step = (W - m.l - m.r) / n, X = i => m.l + step * (i + .5);
    const sMax = Math.max(...ys.map(y => y.share)) * 1.15 || 1, YS = v => top0 + hTop - v / sMax * hTop;
    const rMax = Math.min(8, Math.max(2, ...ys.map(y => Math.min(y.hi || 0, 3 * (L.all.ratio || 1)))) * 1.05), YR = v => bot0 + hBot - Math.min(v, rMax) / rMax * hBot;
    let s = svgOpen(W, H, chart('trend') + tx('，年份、新作占比、成功率相对大盘倍数。', '. Year, share of releases, success relative to market. ') + ys.map(y => `${y.y} · ${pc(y.share, 2)} · ${times(y.ratio)}`).join(', ')) + `<text x="${m.l - 6}" y="${top0 + 4}" class="note" text-anchor="start" dx="6">${tx('新作占比', 'share of new releases')}</text>`;
    ys.forEach((y, i) => { const x = X(i), bw = step * .56, h = top0 + hTop - YS(y.share);
      s += `<rect x="${x - bw / 2}" y="${YS(y.share)}" width="${bw}" height="${Math.max(0, h)}" rx="2" fill="var(--s1)" fill-opacity="${.3 + .6 * i / (n - 1)}" data-i="${i}"/>`;
      if (i === 0 || i === n - 1) s += `<text x="${x}" y="${YS(y.share) - 6}" text-anchor="middle" class="lbl">${pc(y.share, 2)}</text>`; });
    s += `<line x1="${m.l}" x2="${W - m.r}" y1="${top0 + hTop}" y2="${top0 + hTop}" stroke="var(--axis)"/>`;
    for (let v = 0; v <= rMax; v += rMax > 5 ? 2 : 1) s += `<line x1="${m.l}" x2="${W - m.r}" y1="${YR(v)}" y2="${YR(v)}" stroke="var(--grid)"/><text x="${m.l - 8}" y="${YR(v) + 4}" text-anchor="end">${v}×</text>`;
    s += `<line x1="${m.l}" x2="${W - m.r}" y1="${YR(1)}" y2="${YR(1)}" stroke="var(--ink2)" stroke-dasharray="4 4"/><text x="${(X(0) + X(1)) / 2}" y="${YR(1) + 15}" text-anchor="middle" class="note">1× = ${tx('大盘', 'market')}</text>`;
    s += `<text x="${m.l - 6}" y="${bot0 - 6}" class="note" dx="6">${tx('成功率 vs 大盘', 'success vs the market')}</text>`;
    // contiguous runs of years with games; empty years leave a gap
    const runs = []; ys.forEach((y, i) => { if (y.ratio == null) return; const r = runs[runs.length - 1]; if (r && r[r.length - 1] === i - 1) r.push(i); else runs.push([i]); });
    for (const r of runs) {
      const band = r.map(i => `${X(i)},${YR(ys[i].hi)}`).concat(r.slice().reverse().map(i => `${X(i)},${YR(ys[i].lo)}`)).join(' ');
      s += `<polygon points="${band}" fill="var(--accent)" fill-opacity=".14"/><polyline points="${r.map(i => `${X(i)},${YR(ys[i].ratio)}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>`;
    }
    ys.forEach((y, i) => { if (y.ratio == null) { s += `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${y.y}</text>`; return; } s += `<circle cx="${X(i)}" cy="${YR(y.ratio)}" r="${i === 0 || i === n - 1 ? 4.5 : 3}" fill="var(--accent)" stroke="var(--surface)" stroke-width="1.5"/>`;
      if (i === 0 || i === n - 1) s += `<text x="${X(i)}" y="${YR(y.ratio) - 10}" text-anchor="middle" class="lbl">${times(y.ratio)}</text>`;
      s += `${!narrow || i % 2 === 0 || i === n - 1 ? `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${narrow ? "'" + String(y.y).slice(2) : y.y}</text>` : ''}<rect x="${X(i) - step / 2}" y="${m.t}" width="${step}" height="${H - m.b - m.t}" fill="transparent" data-i="${i}"/>`; });
    const hostEl = $('stTrend'); hostEl.innerHTML = s + '</svg>';
    hostEl.onmousemove = e => { const i = e.target.dataset && e.target.dataset.i; if (i == null) return hideTip(); const y = ys[+i];
      showTip(e, `<b>${y.y}</b>${row(tx('同赛道新作', 'Lane releases'), fmt(y.n))}${row(tx('占当年新作', 'Share of releases'), pc(y.share, 2))}${row(tx('成功', 'Succeeded'), `${fmt(y.O)} / ${fmt(y.n)}`)}${row(tx('vs 大盘', 'vs market'), `${times(y.ratio)} (${times(y.lo)}–${times(y.hi)})`)}`); };
    hostEl.onmouseleave = hideTip;
  }
  function drawComp(L) {
    const P = L.all.ratio || 0, better = L.comp.filter(c => c.ratio > P).slice(0, 10);
    const worse = L.comp.filter(c => c.ratio < P).sort((a, b) => a.hi - b.hi).slice(0, 4);
    if (!L.comp.length) { $('stComp').innerHTML = `<div class="st-empty">${tx('至少要有 30 款游戏的搭配标签才会列出来。', 'Combos need at least 30 games to be listed.')}</div>`; return; }
    const max = Math.min(8, Math.max(P, ...better.map(c => Math.min(c.hi, 3 * c.ratio)), 2) * 1.05);
    const bar = c => { const X = v => Math.min(v, max) / max * 100;
      return `<svg viewBox="0 0 100 14" preserveAspectRatio="none" style="height:14px"><rect x="0" y="4" width="100" height="6" rx="3" fill="var(--grid)"/>
        <rect x="${X(c.lo)}" y="6" width="${Math.max(.5, X(c.hi) - X(c.lo))}" height="2" fill="${tagColor(c.tag)}" opacity=".6"/>
        <rect x="0" y="4" width="${X(c.ratio)}" height="6" rx="3" fill="${tagColor(c.tag)}"/>
        <rect x="${X(P) - .4}" y="0" width=".8" height="14" fill="var(--ink)"/><rect x="${X(1) - .3}" y="1" width=".6" height="12" fill="var(--ink2)" opacity=".6"/></svg>`; };
    const rel = c => { const v = c.ratio / P; return `<span class="${v >= 1 ? 'st-up' : 'st-down'}">${v >= 1 ? '+' : '−'}${Math.abs((v - 1) * 100).toFixed(0)}%</span>`; };
    const rowH = c => `<div class="row-h"><div class="c"><button class="add" type="button" data-add="${esc(c.tag)}" aria-label="${tx('加入', 'Add')} ${esc(tagLabel(c.tag))}">+</button></div>
      <div class="c nm" title="${esc(c.tag)}"><i style="background:${tagColor(c.tag)}"></i>${esc(tagLabel(c.tag))}</div><div class="c num">${fmt(c.n)}</div>
      <div class="c c-bar" style="display:flex;align-items:center;gap:8px"><div style="flex:1">${bar(c)}</div><b style="font-variant-numeric:tabular-nums;width:44px;text-align:right">${times(c.ratio)}</b></div>
      <div class="c num c-rel">${P ? rel(c) : '—'}</div><div class="c num c5">${fmt(c.last)}</div></div>`;
    const head = `<div class="h"></div><div class="h">${tx('当前组合 +', 'Current combo +')}</div><div class="h num">${tx('游戏', 'Games')}</div><div class="h c-bar">${tx('成功率 vs 大盘（细线 = 95% 区间，黑线 = 当前组合）', 'Success vs market (thin line = 95% range, tick = current combo)')}</div><div class="h num c-rel">${tx('vs 当前', 'vs current')}</div><div class="h num c5">${tx('2024 新作', '2024 releases')}</div>`;
    $('stComp').innerHTML = (better.length ? `<div class="st-sub" style="margin-top:4px">${tx('比当前组合更好', 'Better than the current combo')}</div><div class="st-comp">${head}${better.map(rowH).join('')}</div>` : `<div class="st-empty" style="padding:24px 0">${tx('没有哪个搭配明显更好：当前组合已经很窄了。', 'No narrower combo does better: this one is already sharp.')}</div>`) +
      (worse.length ? `<div class="st-sub">${tx('会拖后腿的搭配', 'Tags that drag it down')}</div><div class="st-comp">${head}${worse.map(rowH).join('')}</div>` : '');
  }
  // ---------- review-count spread and store-page practice ----------
  let mktRv = null;
  function drawStore() {
    const el = $('stStore'); if (!el) return;
    const k = def(), inScope = r => DB.col.year[r] >= DB.scope[0] && DB.col.year[r] <= DB.scope[1];
    const rows = Array.prototype.filter.call(DB.withTags(S.combo), inScope);
    if (!mktRv) mktRv = Array.prototype.filter.call(DB.all(), inScope).map(r => DB.col.reviews[r]);
    const qs = a => [.5, .75, .9].map(q => GameDB.quantile(a, q));
    const [a50, a75, a90] = qs(rows.map(r => DB.col.reviews[r])), [m50, m75, m90] = qs(mktRv), f = v => v == null ? '—' : fmt(Math.round(v));
    const spread = tx(`2018–24 年第 75、90 百分位为 ${f(a75)}、${f(a90)} 条，大盘为 ${f(m75)}、${f(m90)} 条。`,
      `In 2018–24, the 75th and 90th percentiles were ${f(a75)} and ${f(a90)} here vs. ${f(m75)} and ${f(m90)} market-wide.`);
    const all = DB.cohort(rows, null, k);
    const has = DB.storeCols || {}, groups = [
      [tx('发行方式', 'Publishing'), [[tx('自己发行', 'Self-published'), r => DB.pubType(r) === 1], [tx('有外部发行商', 'Outside publisher'), r => DB.pubType(r) === 2]]],
      [tx('商店截图', 'Screenshots'), [[tx('少于 10 张', 'Under 10'), r => DB.shots(r) < 10], [tx('10–19 张', '10–19'), r => DB.shots(r) >= 10 && DB.shots(r) < 20], [tx('20 张以上', '20 or more'), r => DB.shots(r) >= 20]]],
      [tx('Early Access（抓取时）', 'Early Access (at collection)'), [[tx('仍在 Early Access', 'Still in Early Access'), r => DB.earlyAccess(r)], [tx('不在', 'Not in it'), r => !DB.earlyAccess(r)]]],
    ].filter((_, i) => [has.pub, has.shots, has.ea][i]);
    const missing = 3 - groups.length;
    const MIN = 30, hi = Math.max(.05, ...groups.flatMap(([, gs]) => gs.map(([, p]) => { const c = DB.cohort(rows, p, k); return c.n >= MIN ? c.hi : 0; })), all.hi || 0);
    const bar = c => { const x = v => (v / hi * 100).toFixed(1) + '%';
      return `<span class="st-sbar"><i class="ci" style="left:${x(c.lo)};width:calc(${x(c.hi)} - ${x(c.lo)})"></i><i class="pt" style="left:${x(c.rate)}"></i><i class="ln" style="left:${x(all.rate)}"></i></span>`; };
    let t = `<div class="st-store" role="table"><div class="h" role="row"><span role="columnheader">${tx('分组', 'Group')}</span><span role="columnheader" class="num">${tx('游戏数', 'Games')}</span><span role="columnheader" class="num">${tx('成功率', 'Success')}</span><span role="columnheader">${tx('95% 区间（竖线 = 整条赛道）', '95% range (line = whole lane)')}<small style="margin-left:auto">${tx('刻度', 'scale')} 0–${pc(hi)}</small></span></div>`;
    for (const [gname, gs] of groups) {
      t += `<div class="g" role="row"><span role="cell">${gname}</span></div>`;
      for (const [label, p] of gs) {
        const c = DB.cohort(rows, p, k), few = c.n < MIN;
        t += `<div class="r${few ? ' few' : ''}" role="row"><span role="cell">${label}</span><span role="cell" class="num">${fmt(c.n)}</span><span role="cell" class="num">${few ? tx('样本少', 'too few') : pc(c.rate)}</span><span role="cell">${few ? '' : bar(c) + `<small>${pc(c.lo)}–${pc(c.hi)}</small>`}</span></div>`;
      }
    }
    t += `<div class="r all" role="row"><span role="cell"><b>${tx('整条赛道', 'Whole lane')}</b></span><span role="cell" class="num">${fmt(all.n)}</span><span role="cell" class="num">${all.rate == null ? '—' : pc(all.rate)}</span><span role="cell">${all.rate == null ? '' : bar(all) + `<small>${pc(all.lo)}–${pc(all.hi)}</small>`}</span></div></div>`;
    el.innerHTML = chartHelp(tx(`评价数中位数为 ${f(a50)} 条，大盘为 ${f(m50)} 条。`, `Median reviews are ${f(a50)} here and ${f(m50)} market-wide.`), `<p>${spread}</p>`) + `${t}${missing ? `<p class="cap">${tx('这份数据缺少部分商店页字段，相应分组没有列出。', 'This data file lacks some store-page fields, so those groups are left out.')}</p>` : ''}`;
  }
  function drawGames(L) {
    const d = DB, k = def(), top = Array.from(L.scope).sort((a, b) => d.col.reviews[b] - d.col.reviews[a]).slice(0, 12).map(r => d.game(r));
    $('stGames').innerHTML = top.map(g => `<div><div class="st-game">${coverHtml(g)}${g[k] ? `<span class="st-hit">${tx('成功', 'HIT')}</span>` : ''}</div>
        <div class="st-gcap"><b title="${esc(g.n)}">${esc(g.n)}</b><span>${g.y} · ${fmt(g.rv)} ${tx('评价', 'reviews')} · ${g.p == null ? '—' : pc(g.p, 0)} ${tx('好评', 'positive')} · ${g.c ? money(g.c) : FREE()}</span></div></div>`).join('');
  }

  // ---------- the top bar and the likes sidebar, shared by the map and Studio ----------
  // the pavilion a liked game opens in: the atlas files every game, whatever its year, under its first tag that has a pavilion
  const mapTagOf = r => DB.tagsOf(r).find(t => T[t]) || null;
  const SIDE_KEY = 'city-side-off';
  let sideOff = false; try { sideOff = localStorage.getItem(SIDE_KEY) === '1'; } catch (e) {}
  const narrowSide = () => matchMedia('(max-width:1080px)').matches;
  const top = document.createElement('header'); top.id = 'cityTop';
  const side = document.createElement('aside'); side.id = 'likeSide';
  const canDrag = matchMedia('(hover:hover) and (pointer:fine)');   // a mouse can drag cards here; touch uses the ♡
  document.body.append(top, side);
  side.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);
  function chrome() {
    top.setAttribute('aria-label', tx('游戏标签地图', 'Game Tag Atlas'));
    top.innerHTML = `<span class="ct-brand">${tx('蒸汽之城', 'City of Steam')}</span>
      <button type="button" class="ct-likes" id="likesBtn" aria-controls="likeSide" aria-expanded="false"></button>
      <span class="ct-gap"></span>`;   // the bar's right end holds the page's own switch (#topnav): language, Prologue · Skyline · Tag Atlas, Map · Plan · Find
    side.setAttribute('aria-label', tx('我喜欢的', 'Liked'));
    side.innerHTML = `<header class="ls-hd"><span class="ls-heart" aria-hidden="true">♥</span><b>${tx('我喜欢的', 'Liked')}</b><span class="ls-n" id="lsN"></span><button type="button" id="lsHide" aria-label="${tx('收起侧栏', 'Hide the sidebar')}" title="${tx('收起侧栏', 'Hide the sidebar')}">«</button></header>
      <p class="ls-hint">${tx('点 ♡ 或把卡片拖到这里。收藏会保存在当前浏览器。', 'Tap ♡ or drag a card here. Your likes stay in this browser.')}</p>
      <div class="ls-dropnote" aria-hidden="true">${tx('松手，收进「我喜欢的」', 'Drop to add it to Liked')}</div>
      <div class="ls-add"><input type="search" id="lsQ" autocomplete="off" spellcheck="false" placeholder="${tx('添加标签或游戏…', 'Add a tag or game…')}" aria-label="${tx('添加标签或游戏', 'Add a tag or game')}" aria-controls="lsSug"><div id="lsSug" role="listbox" hidden></div></div>
      <div class="ls-body" id="lsBody"></div>
      <footer class="ls-go"><b>${tx('03　下一步', '03　Next step')}</b>
        <button type="button" class="st-btn" data-go="lane">${tx('用标签做游戏 →', 'Plan with tags →')}</button>
        <button type="button" class="st-btn pri" data-go="player">${tx('找游戏玩 →', 'Find a game →')}</button></footer>`;
    syncMode(); placeSide(); drawSide();
  }
  const sideShown = () => narrowSide() ? document.body.classList.contains('side-drawer') : !sideOff;
  function placeSide() {
    document.body.classList.toggle('side-off', sideOff);
    const b = $('likesBtn'); if (!b) return;
    b.classList.toggle('collapsed', !(sideShown() && !narrowSide()));
    b.setAttribute('aria-expanded', sideShown());
    host.onLayout?.();
  }
  function showSide(on) {
    if (narrowSide()) document.body.classList.toggle('side-drawer', on);
    else { sideOff = !on; try { localStorage.setItem(SIDE_KEY, sideOff ? '1' : '0'); } catch (e) {} }
    placeSide();
    if (on) $('lsQ').focus({ preventScroll: true }); else $('likesBtn').focus({ preventScroll: true });
  }
  top.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'likesBtn') showSide(!sideShown());
  });
  addEventListener('resize', placeSide);
  const closeDrawer = () => { if (narrowSide() && document.body.classList.contains('side-drawer')) { document.body.classList.remove('side-drawer'); placeSide(); } };
  const toMap = () => { if (S.open) close(true); closeDrawer(); };
  // One liked item as a card: a tag shows its pavilion's building, a game its cover, both on the same frame.
  // The same card is the drag preview, so what you drag is what lands in the list.
  // A game's name, year, cover and pavilion come from the atlas's own rows (host.gameInfo: undefined while they load,
  // null for a game no pavilion holds); the 9.5 MB table is only needed for those few off-map games.
  function gameOf(a) {
    const h = host.gameInfo?.(a); if (h || h === undefined) return h;
    const r = DB ? rowOfAppid(a) : null; if (r == null) return DB ? null : undefined;
    const g = DB.game(r); return { n: g.n, y: g.y, src: coverUrl(a), tag: null };
  }
  function cardHtml(k, id) {
    if (k === 'tags') {
      const on = !!T[id], f = famOf(id), icon = on ? host.tagIcon?.(id) : null;
      return `<span class="ls-pic ls-pic-tag" style="--fc:${on ? famColor(f) : 'var(--muted)'}">${icon ? `<img src="${icon}" alt="" draggable="false">` : '<i class="ls-dot"></i>'}</span>`
        + `<span class="ls-nm"><span>${esc(tagLabel(id))}</span><small>${on ? esc(famName(f)) : tx('地图上没有展馆', 'no pavilion on the map')}</small></span>`;
    }
    const g = gameOf(id); if (!g) return null;
    return `<span class="ls-pic ls-pic-game"><img src="${g.src}" alt="" loading="lazy" draggable="false"></span><span class="ls-nm"><span>${esc(g.n)}</span><small>${g.y || ''}</small></span>`;
  }
  let seenKeys = null;
  function drawSide() {
    const v = watch.get(), body = $('lsBody'); if (!body) return;
    const n = v.tags.length + v.games.length;
    $('lsN').textContent = n || '';
    $('likesBtn').innerHTML = `<span aria-hidden="true">${n ? '♥' : '♡'}</span> <i class="lg">${tx('我喜欢的', 'Liked')}</i>${n ? ` <b>${n}</b>` : ''}`; $('likesBtn').setAttribute('aria-label', tx('我喜欢的', 'Liked') + (n ? ' ' + n : '')); $('likesBtn').classList.toggle('on', n > 0);
    const x = (k, id, name) => `<button type="button" class="ls-x" data-unlike="${k}:${esc(String(id))}" aria-label="${tx('移除：', 'Remove: ')}${esc(name)}" title="${tx('移除', 'Remove')}">×</button>`;
    const tags = v.tags.map(t => `<li class="ls-card ls-tag" data-t="${esc(t)}" data-k="tags:${esc(t)}"><button type="button" class="ls-open" data-open-tag="${esc(t)}">${cardHtml('tags', t)}</button>${x('tags', t, tagLabel(t))}</li>`).join('');
    let waiting = false, offMap = false;
    const games = v.games.map(a => { const g = gameOf(a), c = g && cardHtml('games', a);
      if (!c) { if (g === undefined) waiting = true; else offMap = true; return ''; }
      return `<li class="ls-card ls-game" data-a="${a}" data-k="games:${a}"><button type="button" class="ls-open" data-open-game="${a}">${c}</button>${x('games', a, g.n)}</li>`; }).join('')
      + (waiting || offMap ? `<li class="ls-wait">${tx('正在载入游戏…', 'Loading games…')}</li>` : '');
    if (offMap && !DB) ensureDB().then(drawSide).catch(() => {});
    body.innerHTML = `<section class="ls-sec"><h4><i class="ls-ic ls-ic-tag" aria-hidden="true"></i>${tx('标签', 'Tags')}<small>${v.tags.length}</small></h4>
        ${v.tags.length ? `<ul class="ls-tags">${tags}</ul>` : (canDrag.matches ? `<p class="ls-empty ls-slot">${tx('按住地图上的建筑，拖到这里', 'Hold a building on the map and drag it here')}<small>${tx('或拖展馆卡片，或点 ♡', 'or drag a pavilion card, or tap ♡')}</small></p>` : `<p class="ls-empty">${tx('打开一座展馆，点卡片上的 ♡。', 'Open a pavilion and tap the ♡ on its card.')}</p>`)}</section>
      <section class="ls-sec"><h4><i class="ls-ic ls-ic-game" aria-hidden="true"></i>${tx('游戏', 'Games')}<small>${v.games.length}</small></h4>
        ${v.games.length ? `<ul class="ls-games">${games}</ul>` : (canDrag.matches ? `<p class="ls-empty ls-slot ls-slot-game">${tx('把游戏封面拖到这里', 'Drag a game cover here')}<small>${tx('或点封面上的 ♡', 'or tap the ♡ on it')}</small></p>` : `<p class="ls-empty">${tx('在展馆的封面上点 ♡。', 'Tap the ♡ on a game cover in a pavilion.')}</p>`)}</section>`;
    // whatever was just added (by a drop, a ♡ or the search) lights up, and the Liked button bumps
    const keys = new Set([...v.tags.map(t => 'tags:' + t), ...v.games.map(a => 'games:' + a)]);
    if (seenKeys) { for (const k of keys) if (!seenKeys.has(k)) flash(k); if (keys.size > seenKeys.size) bump(); }
    seenKeys = keys;
    markSide();
  }
  function flash(k) {
    const li = [...$('lsBody').querySelectorAll('.ls-card')].find(n => n.dataset.k === k); if (!li) return;
    li.classList.remove('fresh'); void li.offsetWidth; li.classList.add('fresh'); li.scrollIntoView({ block: 'nearest' });
  }
  function bump() { const b = $('likesBtn'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }

  // ---------- drag a pavilion card or a cover onto this list, or onto the Liked button, to like it ----------
  const DRAG = 'application/x-city-like';
  const ghost = document.createElement('div'); ghost.className = 'ls-ghost'; ghost.setAttribute('aria-hidden', 'true'); document.body.append(ghost);
  let dragFrom = null;   // 'side' when a card leaves the Liked list itself (to Find's step 1): the list is then no target
  function startDrag(e, spec, from) {
    dragFrom = from || null; document.body.classList.toggle('drag-from-side', dragFrom === 'side'); document.body.classList.toggle('drag-from-basis', dragFrom === 'basis');
    const [k, id] = spec.split(/:(.*)/s), key = k === 'games' ? +id : id, html = cardHtml(k, key);
    e.dataTransfer.setData(DRAG, spec); e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('text/plain', k === 'tags' ? id : gameOf(key)?.n || id);
    if (html) { ghost.innerHTML = `<div class="ls-card ${k === 'tags' ? 'ls-tag' : 'ls-game'}"><span class="ls-open">${html}</span></div>`; e.dataTransfer.setDragImage(ghost.firstElementChild, 30, 24); }
    document.body.classList.add('like-dragging');
  }
  const dragDone = () => { dragFrom = null; document.body.classList.remove('like-dragging', 'drag-from-side', 'drag-from-basis'); side.classList.remove('drop-on'); $('likesBtn')?.classList.remove('drop-on'); $('stIn')?.classList.remove('drop-on'); };
  addEventListener('dragend', dragDone);
  const carries = e => e.dataTransfer?.types?.includes(DRAG);
  function over(e, zone) { if (!carries(e) || dragFrom === 'side' && (zone === side || zone.id === 'likesBtn') || dragFrom === 'basis' && zone.id === 'stIn') return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; zone.classList.add('drop-on'); }
  function leave(e, zone) { if (!zone.contains(e.relatedTarget)) zone.classList.remove('drop-on'); }
  function drop(e) {
    if (!carries(e)) return; e.preventDefault();
    dragDone(); landed(e.dataTransfer.getData(DRAG));
  }
  function landed(spec) {
    const [k, id] = spec.split(/:(.*)/s), key = k === 'games' ? +id : id;
    try { localStorage.setItem('city-dragged', '1'); } catch (err) {}   // the first drag has landed: the nudges stop
    document.querySelectorAll('.coach').forEach(n => n.classList.remove('coach'));
    if (watch.has(k, key)) { flash(spec); bump(); } else watch.toggle(k, key);
  }
  // A building on the map canvas cannot use HTML5 drag-and-drop (a drag there pans), so the atlas carries it by hand:
  // the same card follows the pointer, the same targets light up, and letting go over one likes it.
  let carried = null;
  const zoneAt = (x, y) => { const n = document.elementFromPoint(x, y); return n?.closest('#likesBtn') || n?.closest('#likeSide') || null; };
  function pickStart(spec, x, y) {
    const [k, id] = spec.split(/:(.*)/s), html = cardHtml(k, k === 'games' ? +id : id); if (!html) return false;
    ghost.innerHTML = `<div class="ls-card ${k === 'tags' ? 'ls-tag' : 'ls-game'}"><span class="ls-open">${html}</span></div>`;
    ghost.classList.add('live'); carried = spec; document.body.classList.add('like-dragging'); pickMove(x, y); return true;
  }
  function pickMove(x, y) {
    if (!carried) return;
    ghost.style.transform = `translate(${Math.round(x - 26)}px,${Math.round(y - 22)}px)`;
    const z = zoneAt(x, y); side.classList.toggle('drop-on', z === side); $('likesBtn')?.classList.toggle('drop-on', z?.id === 'likesBtn');
  }
  function pickEnd(x, y) {   // x == null: cancelled
    if (!carried) return false;
    const spec = carried, z = x == null ? null : zoneAt(x, y);
    carried = null; ghost.classList.remove('live'); ghost.style.transform = ''; dragDone();
    if (z) landed(spec);
    return Boolean(z);
  }
  side.addEventListener('dragover', e => over(e, side));
  side.addEventListener('dragstart', e => { const li = e.target.closest?.('li[data-drag-like]'); if (li) startDrag(e, li.dataset.dragLike, 'side'); });
  side.addEventListener('dragleave', e => leave(e, side));
  side.addEventListener('drop', drop);
  top.addEventListener('dragover', e => { const b = e.target.closest('#likesBtn'); if (b) over(e, b); });
  top.addEventListener('dragleave', e => { const b = e.target.closest('#likesBtn'); if (b) leave(e, b); });
  top.addEventListener('drop', e => { if (e.target.closest('#likesBtn')) drop(e); });
  // In Studio a liked item is used where you are: Find a game takes games as seeds and a tag as its filter;
  // Plan a game adds or removes a tag in the combo and shows a game as the benchmark.
  function useInStudio(k, id) {
    if (!DB) return;
    if (k === 'games') { const r = rowOfAppid(id); if (r == null) return;
      if (S.mode === 'player') { const i = S.seeds.indexOf(r); if (i >= 0) S.seeds.splice(i, 1); else if (S.seeds.length >= 5) S.seeds[4] = r; else S.seeds.push(r); }
      else { S.bench = S.bench === r ? null : r; S.view = 'lane'; } }
    else if (S.mode === 'player') { if (DB_TAG_OK(id)) togglePtag(id); }
    else { const i = S.combo.indexOf(id); if (i >= 0) S.combo.splice(i, 1); else S.combo.push(id); }
    closeDrawer();
    rerenderKeepingInput();
  }
  // what a click on each row does here, and which rows are in use, without rebuilding the list (that would drop keyboard focus)
  function markSide() {
    const body = $('lsBody'); if (!body) return;
    // In Find or Plan the list's cards can be dragged in (a click does the same, one at a time)
    const p = S.mode === 'player', canDrop = S.open && DB && canDrag.matches;
    body.querySelectorAll('.ls-card').forEach(li => { const ok = canDrop && (li.dataset.t ? (p ? DB_TAG_OK(li.dataset.t) : DB.tags.includes(li.dataset.t)) : rowOfAppid(li.dataset.a) != null);
      li.draggable = ok; if (ok) li.dataset.dragLike = li.dataset.k; else delete li.dataset.dragLike; });
    if (S.open && DB) {
      const pick = { tags: t => p ? S.ptags.includes(t) : S.combo.includes(t), games: r => p ? S.seeds.includes(r) : S.bench === r };
      body.querySelectorAll('.ls-tag').forEach(li => { const t = li.dataset.t, on = pick.tags(t), b = li.querySelector('.ls-open');
        li.classList.toggle('cur', on); b.setAttribute('aria-pressed', on); b.disabled = !DB.tags.includes(t);
        b.title = p ? (on ? tx('从推荐依据里移除', 'Remove from favorites in step 1') : tx('加入推荐依据', 'Use in step 1')) : (on ? tx('从组合里移除', 'Remove from the combo') : tx('加入组合', 'Add to the combo')); });
      body.querySelectorAll('.ls-game').forEach(li => { const r = rowOfAppid(li.dataset.a), on = r != null && pick.games(r), b = li.querySelector('.ls-open');
        li.classList.toggle('cur', on); b.setAttribute('aria-pressed', on); b.disabled = r == null;
        b.title = p ? (on ? tx('从推荐依据里移除', 'Remove from favorites in step 1') : tx('加入推荐依据', 'Use in step 1')) : (on ? tx('取消对标', 'Stop comparing with it') : tx('和当前赛道对标', 'Compare it with this lane')); });
      return;
    }
    const cur = host.current();
    body.querySelectorAll('.ls-open[aria-pressed]').forEach(b => b.removeAttribute('aria-pressed'));
    body.querySelectorAll('.ls-tag').forEach(li => { const t = li.dataset.t, b = li.querySelector('.ls-open');
      li.classList.toggle('cur', cur.tag === t && cur.game == null); b.disabled = !T[t];
      b.title = T[t] ? tx(`在地图上打开「${T[t].name}」`, `Open its pavilion on the map`) : tx('地图上没有这个标签的展馆', 'No pavilion for this tag on the map'); });
    body.querySelectorAll('.ls-game').forEach(li => { const a = +li.dataset.a, g = gameOf(a), r = DB ? rowOfAppid(a) : null, t = g?.tag || (r == null ? null : mapTagOf(r)), b = li.querySelector('.ls-open');
      li.classList.toggle('cur', cur.game === a); b.disabled = !t && r == null;
      b.title = t ? tx(`在地图上打开（${tagLabel(t)}）`, `Open on the map (in ${t})`) : tx('不在地图上：点击查看原因和它的标签所在的展馆', 'Not on the map: open to see why, and where its tags stand'); });
  }
  side.addEventListener('click', e => {
    const xb = e.target.closest('[data-unlike]'), ot = e.target.closest('[data-open-tag]'), og = e.target.closest('[data-open-game]'), go = e.target.closest('[data-go]'), add = e.target.closest('[data-add-like]');
    if (xb) { const [k, id] = xb.dataset.unlike.split(/:(.*)/s); const li = xb.closest('li'), next = li && (li.nextElementSibling || li.previousElementSibling);
      const nk = next && (next.dataset.t != null ? 'tags:' + next.dataset.t : 'games:' + next.dataset.a);
      watch.toggle(k, k === 'games' ? +id : id);
      const nx = nk && [...$('lsBody').querySelectorAll('[data-unlike]')].find(b => b.dataset.unlike === nk); (nx || $('lsQ')).focus({ preventScroll: true });   // keep the keyboard in the list
      return; }
    if ((ot || og) && S.open) { useInStudio(ot ? 'tags' : 'games', ot ? ot.dataset.openTag : +og.dataset.openGame); return; }   // never leave Studio: the work there stays
    if (ot) { if (T[ot.dataset.openTag]) { toMap(); host.openTag(ot.dataset.openTag); } return; }
    if (og) { const a = +og.dataset.openGame, r = DB ? rowOfAppid(a) : null, t = gameOf(a)?.tag || (r == null ? null : mapTagOf(r));
      if (t) { toMap(); host.openGame(a, t); } else if (r != null) { toMap(); host.openOffmap(+og.dataset.openGame); }   // off the map: say why, and where its tags lead
      return; }
    if (add) { const [k, id] = add.dataset.addLike.split(/:(.*)/s); const key = k === 'games' ? +id : id; if (!watch.has(k, key)) watch.toggle(k, key); $('lsQ').value = ''; suggest(); $('lsQ').focus(); return; }
    if (go) { closeDrawer(); open({ view: go.dataset.go }); }
  });
  // search: tags with a pavilion on the map and games in the table, labelled by kind; Enter adds the first
  function suggest() {
    const q = $('lsQ').value.trim(), box = $('lsSug');
    if (!q) { box.hidden = true; box.innerHTML = ''; return; }
    const ql = q.toLowerCase(), v = watch.get();
    const tags = Object.keys(T).filter(t => (t + ' ' + (T[t].zh || '') + ' ' + T[t].name).toLowerCase().includes(ql))
      .sort((a, b) => (a.toLowerCase().indexOf(ql) - b.toLowerCase().indexOf(ql)) || T[b].n - T[a].n).slice(0, 4);
    const games = DB ? DB.search(q, 5) : [];
    const item = (k, id, label, kind, on) => `<button type="button" role="option" data-add-like="${k}:${esc(String(id))}" class="${on ? 'on' : ''}" ${on ? 'aria-disabled="true"' : ''}><i class="ls-ic ${k === 'tags' ? 'ls-ic-tag' : 'ls-ic-game'}" aria-hidden="true"></i><span>${esc(label)}</span><small>${on ? tx('已添加', 'added') : kind}</small></button>`;
    box.innerHTML = tags.map(t => item('tags', t, tagLabel(t), tx('标签', 'tag'), v.tags.includes(t))).join('') + games.map(r => { const g = DB.game(r); return item('games', g.appid, g.n + (g.y ? ` (${g.y})` : ''), tx('游戏', 'game'), v.games.includes(g.appid)); }).join('')
      + (!DB ? `<p class="ls-none">${tx('正在载入游戏…', 'Loading games…')}</p>` : '') || `<p class="ls-none">${tx('没有找到', 'No match')}</p>`;
    box.hidden = false;
    if (!DB) ensureDB().then(() => { if ($('lsQ').value.trim() === q) suggest(); }).catch(() => {});
  }
  side.addEventListener('input', e => { if (e.target.id === 'lsQ') suggest(); });
  side.addEventListener('keydown', e => {
    if (e.target.id === 'lsQ') {
      if (e.key === 'Enter') { const b = $('lsSug').querySelector('[data-add-like]:not(.on)'); if (b) { e.preventDefault(); b.click(); } }
      if (e.key === 'Escape' && $('lsQ').value) { e.stopPropagation(); $('lsQ').value = ''; suggest(); }
      if (e.key === 'ArrowDown') { const b = $('lsSug').querySelector('button'); if (b) { e.preventDefault(); b.focus(); } }
      return;
    }
    if (e.target.closest('#lsSug')) {
      const bs = [...$('lsSug').querySelectorAll('button')], i = bs.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' && i < bs.length - 1) { e.preventDefault(); bs[i + 1].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); (i > 0 ? bs[i - 1] : $('lsQ')).focus(); }
      if (e.key === 'Escape') { e.stopPropagation(); $('lsQ').focus(); }
    }
  });
  side.addEventListener('click', e => { if (!e.target.closest('.ls-add')) { const b = $('lsSug'); if (b && !b.hidden) { b.hidden = true; } } });
  side.addEventListener('click', e => { if (e.target.closest('#lsHide')) showSide(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && narrowSide() && document.body.classList.contains('side-drawer') && !e.target.closest('#lsQ, #lsSug')) { e.stopImmediatePropagation(); showSide(false); } }, true);

  // ---------- the ♡ buttons on the map's panels ----------
  // The atlas renders <button data-like="tags:Card Game"> or data-like="games:646570"; this keeps their wording in step.
  function likeLabel(kind, on) {
    return kind === 'games' ? (on ? tx('♥ 已喜欢这款游戏', '♥ You like this game') : tx('♡ 喜欢这款游戏', '♡ Like this game'))
      : (on ? tx('♥ 已喜欢这个标签', '♥ You like this tag') : tx('♡ 喜欢这个标签', '♡ Like this tag'));
  }
  function syncLikeButtons(scope = document) {
    scope.querySelectorAll('button[data-like]').forEach(b => {
      const [k, id] = b.dataset.like.split(/:(.*)/s), on = watch.has(k, k === 'games' ? +id : id);
      if (b.classList.contains('mini')) { b.textContent = on ? '♥' : '♡'; b.title = likeLabel(k, on).slice(2); }   // the heart on a cover; its name stays in aria-label
      else b.textContent = likeLabel(k, on);
      b.setAttribute('aria-pressed', on); b.classList.toggle('on', on);
    });
  }
  // the heart in the corner of a cover: same list, no words
  function likeMini(kind, id, name) {
    const on = watch.has(kind, kind === 'games' ? +id : id);
    return `<button type="button" class="city-like mini${on ? ' on' : ''}" data-like="${kind}:${esc(String(id))}" aria-pressed="${on}" aria-label="${tx('喜欢：', 'Like: ')}${esc(name)}" title="${likeLabel(kind, on).slice(2)}">${on ? '♥' : '♡'}</button>`;
  }
  function likeButton(kind, id) {
    const on = watch.has(kind, kind === 'games' ? +id : id);
    return `<button type="button" class="city-like${on ? ' on' : ''}" data-like="${kind}:${esc(String(id))}" aria-pressed="${on}">${likeLabel(kind, on)}</button>`;
  }
  function toggleLike(spec) { const [k, id] = spec.split(/:(.*)/s); return watch.toggle(k, k === 'games' ? +id : id); }

  // every change to the list, from anywhere, redraws the sidebar, the ♡ on the map and Studio's quick picks
  onLikes = () => { drawSide(); syncLikeButtons(); if (S.open && DB) rerenderKeepingInput(); };
  chrome();
  meta.then(() => drawSide());

  // a share link: #map/studio/<lane|plan>/<tags>/<sm>/<plans>/<active> or #map/studio/player/<appids>/<sm>/<tag+tag>/<dims>
  // (player tags: a pick carries any of them)
  function route(hash) {
    if (!hash.startsWith('#map/studio/')) return false;
    const parts = hash.slice('#map/studio/'.length).split('/'), [view, tags, sm] = parts;
    const bare = parts.length < 2;   // #map/studio/player or /lane alone (the page's Plan / Find switch): start from the likes
    if (view === 'player') { const [pt, dc] = parts.slice(3); open(bare ? { view } : { view, sm, dims: dc, seedAppids: tags ? tags.split('+').filter(Boolean) : [], ptags: pt ? pt.split('+').map(decodeURIComponent).filter(Boolean) : [] }); }
    else { const [pls, act] = parts.slice(3); open(bare ? { view: view || 'lane' } : { view: view || 'lane', sm, plans: pls, active: act, combo: tags ? tags.split('+').map(decodeURIComponent).filter(Boolean) : [] }); }
    return true;
  }
  // The visual guide can preview a different step or supply missing data.
  // Keep those previews out of the share link and restore the visitor's work.
  function beginGuide(explain,scene){
    if(!DB||!S.open||scene!==S.mode)return;
    const saved=structuredClone(S),scroll=root.scrollTop,query=$('stQ')?.value,savedPin=ringPin;
    const activeStep=$('stSteps').querySelector('.on')?.dataset.v;
    let example=false;
    hideTip();
    previewing=explain;
    function demo(){
      example=true;previewing=true;
      if(scene==='dev'){
        S.combo=DEFAULT_COMBO.slice();
        S.sm='r';
      }else{
        S.seeds=[413150,367520].map(rowOfAppid).filter(r=>r!=null);
        S.ptags=[];S.dims={tags:true,rating:true,price:true,gems:false,liked:false};
      }
      render();
    }
    return {
      prepare(step){
        $('stSugg')?.classList.remove('open');
        if(scene==='dev'){
          const view=step==='pinned'?'start':step;
          if(S.view!==view){
            S.view=view;
            if(view!=='start'&&!S.combo.length)demo();
            else render();
          }
          if(step==='pinned'&&!ringPin){
            // Next without a selection previews a card without changing the lane.
            const shown=ringShown();
            ringPin=shown.find(it=>it.tag===S.combo[0])?.tag||shown.find(it=>it.tag===DEFAULT_COMBO[0])?.tag||shown[0]?.tag;
            drawRing();
          }
          if(explain&&view==='lane'&&!root.querySelector('#stMap svg'))demo();
        }else if(step==='picks'){
          if(!recs.length)demo();
          // Some preferences produce only text. Show a numerical row too.
          if(explain&&!root.querySelector('#stWhy .st-dsvg')){
            S.dims.rating=true;render();
          }
        }
        return example;
      },
      finish(restore,completed){
        hideTip();previewing=false;
        if(!S.open||S.mode!==scene)return;
        if(!explain&&!example){
          // Keep deliberate edits. Skipping should undo automatic page changes.
          if(completed)return;
          if(S.view!==saved.view&&(saved.view!=='plan'||S.combo.length)){
            S.view=saved.view;render(activeStep);
          }
          root.scrollTop=scroll;
          return;
        }
        ringPin=savedPin;
        Object.assign(S,saved);render(activeStep);
        if($('stQ')&&query)$('stQ').value=query;
        root.scrollTop=scroll;
      }
    };
  }
  return {
    beginGuide, open, close, route, setMode, sync: () => syncMode(), isOpen: () => S.open, watch, likeButton, likeMini, toggleLike, syncLikeButtons, ensureDB, db: () => DB, rowOfAppid, startDrag, pickStart, pickMove, pickEnd, refreshLikes: () => drawSide(),
    selection() { markSide(); },
    relang() { chrome(); if (root) { header(); if (S.open && DB) rerenderKeepingInput(); } },
    hide() { close(true); syncMode(true); document.body.classList.remove('side-drawer'); },
  };
}
