// 蒸汽之城 — the data behind the map's filters, lenses, reference groups and similar-game search.
// No drawing and no DOM in here: districts.js asks, this answers. Every number the map or the data page
// shows about a set of games comes from stats() below, so the two can never disagree.

const TY = { float32: Float32Array, uint32: Uint32Array, uint16: Uint16Array, int16: Int16Array, uint8: Uint8Array };
export const readCols = (meta, buf) => { const d = {}; for (const c of meta.columns) d[c.name] = new TY[c.type](buf, c.offset, c.length); return d; };
export async function loadExt() {
  const [meta, buf] = await Promise.all([fetch('data/ext.json').then((r) => r.json()), fetch('data/ext.bin').then((r) => r.arrayBuffer())]);
  return { ...meta, d: readCols(meta, buf) };
}

// What counts as "well rated" and as a "hidden gem". Shown to the reader wherever the words are used.
export const RATED = { minReviews: 50, wilson: 0.8 };          // lower bound of a 95% interval on the positive share
export const GEM_CAPS = [200, 500, 1000, 5000];
export const PRICES = [0, 5, 10, 20, 30];                      // "free", then "up to $N"
const NONE = 65535, Z = 1.96;
export const wilson = (pos, n) => { if (!n) return 0; const p = pos / 100, a = (Z * Z) / n; return (p + a / 2 - Z * Math.sqrt((p * (1 - p) + a / 4) / n)) / (1 + a); };
const median = (a) => (a.length ? a[a.length >> 1] : null);
const below = (sorted, v) => { let lo = 0, hi = sorted.length; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < v) lo = m + 1; else hi = m; } return lo; };

export function createLens(d, ext) {
  const n = ext.n, e = ext.d, NT = ext.tagsPerGame, cutoff = ext.snapshot.reviewCutoffYearf;
  const FB = Object.fromEntries(ext.feats.map((f, k) => [f, 1 << k])), ADULT = FB.adult;
  const F = { genre: -1, price: -1, y0: 0, y1: 0, tags: [], lang: -1, plat: '', play: '', adult: false, lens: 'att', gemCap: 1000 };
  const mask = new Uint8Array(n).fill(1);
  // review counts were only collected for games released up to the cutoff; later games are "not counted yet", not "ignored by players"
  const fresh = (i) => d.yearf[i] < cutoff;
  const rated = (i) => fresh(i) && d.rev[i] >= RATED.minReviews && wilson(d.pos[i], d.rev[i]) >= RATED.wilson;
  const gem = (i) => d.rev[i] <= F.gemCap && rated(i);
  const hasTag = (i, t) => { const o = i * NT; for (let k = 0; k < NT; k++) if (e.tags[o + k] === t) return true; return false; };
  const tagsOf = (i) => { const out = []; for (let k = 0; k < NT; k++) { const t = e.tags[i * NT + k]; if (t !== NONE) out.push(t); } return out; };
  const adult = (i) => (e.feat[i] & ADULT) !== 0;

  const active = () => F.genre >= 0 || F.price >= 0 || F.y0 > 0 || F.y1 > 0 || F.tags.length > 0 || F.lang >= 0 || F.plat !== '' || F.play !== '';
  const highlighting = () => active() || F.lens !== 'att';
  function recompute() {
    const pmax = F.price * 100, lb = F.lang >= 0 ? 2 ** F.lang : 0, pb = F.plat ? FB[F.plat] : 0, qb = F.play ? FB[F.play] : 0, gb = F.genre >= 0 ? 1 << F.genre : 0, y0 = F.y0 || 0, y1 = (F.y1 || 9999) + 1;
    for (let i = 0; i < n; i++) {
      let ok = F.adult || !(e.feat[i] & ADULT);
      if (ok && gb) ok = (e.gmask[i] & gb) !== 0;
      if (ok && F.price >= 0) ok = d.price[i] <= pmax;
      if (ok && (F.y0 || F.y1)) ok = d.yearf[i] >= y0 && d.yearf[i] < y1;
      if (ok && lb) ok = (e.lang[i] & lb) !== 0;          // bit 31 would be negative; the 30 languages kept fit below it
      if (ok && pb) ok = (e.feat[i] & pb) !== 0;
      if (ok && qb) ok = (e.feat[i] & qb) !== 0;
      for (let k = 0; ok && k < F.tags.length; k++) ok = hasTag(i, F.tags[k]);
      mask[i] = ok ? 1 : 0;
    }
  }
  // does game i light its building up under the current lens?
  const hit = (i) => mask[i] === 1 && (F.lens === 'att' || (F.lens === 'rating' ? rated(i) : gem(i)));

  // Summary of a list of game indices. Review-based figures use only games released before the review cutoff.
  function stats(ids) {
    const revs = [], prices = [], poss = [], years = {}; let lit = 0, r100 = 0, r1000 = 0, free = 0, tagged = 0;
    for (const i of ids) {
      const y = Math.floor(d.yearf[i]); years[y] = (years[y] || 0) + 1; prices.push(d.price[i]); if (!d.price[i]) free++;
      if (e.tags[i * NT] !== NONE) tagged++;
      if (!fresh(i)) continue;
      const r = d.rev[i]; revs.push(r); if (r >= 10) { lit++; poss.push(d.pos[i]); } if (r >= 100) r100++; if (r >= 1000) r1000++;
    }
    revs.sort((a, b) => a - b); prices.sort((a, b) => a - b); poss.sort((a, b) => a - b);
    const nr = revs.length || 1;
    return { n: ids.length, counted: revs.length, lit: lit / nr, r100: r100 / nr, r1000: r1000 / nr, medRev: median(revs), medPrice: prices.length ? median(prices) / 100 : null, free: free / (ids.length || 1), medPos: median(poss), rated: poss.length, tagged: tagged / (ids.length || 1), years, revs, prices, poss };
  }
  // Where game i stands inside a group summarised by stats(): the share of the group strictly below it.
  function standing(i, s) {
    const out = { price: s.prices.length ? below(s.prices, d.price[i]) / s.prices.length : null, rev: null, pos: null };
    if (fresh(i) && s.revs.length) { out.rev = below(s.revs, d.rev[i]) / s.revs.length; if (d.rev[i] >= 10 && s.poss.length) out.pos = below(s.poss, d.pos[i]) / s.poss.length; }
    return out;
  }
  const matched = () => { const a = []; for (let i = 0; i < n; i++) if (mask[i]) a.push(i); return a; };
  // With no filters set, a game is compared with its own genre and the years either side of its release.
  function peers(i) { const g = d.genre[i], y = Math.floor(d.yearf[i]), a = []; for (let j = 0; j < n; j++) if (d.genre[j] === g && Math.abs(Math.floor(d.yearf[j]) - y) <= 1) a.push(j); return { ids: a, genre: g, y0: y - 1, y1: y + 1 }; }

  // Similar games: overlap of the eight most-voted tags. A rare tag counts for more than a common one,
  // and a tag near the top of a game's list for more than one near the bottom.
  const tw = Float32Array.from(ext.tagCounts, (c) => Math.log(n / c)), rankW = (q) => 1 - q / 16;
  function similar(i, k = 12) {
    const mine = tagsOf(i); if (!mine.length) return [];
    const w = new Map(mine.map((t, q) => [t, tw[t] * rankW(q)])), wi = mine.reduce((a, t, q) => a + tw[t] * rankW(q), 0), best = [];
    for (let j = 0; j < n; j++) {
      if (j === i || (!F.adult && e.feat[j] & ADULT)) continue;
      let sh = 0, wj = 0; const o = j * NT;
      for (let q = 0; q < NT; q++) { const t = e.tags[o + q]; if (t === NONE) break; const v = tw[t] * rankW(q); wj += v; const x = w.get(t); if (x) sh += Math.min(x, v); }
      if (!sh) continue; const s = sh / (wi + wj - sh);
      if (best.length < k || s > best[best.length - 1][0]) { best.push([s, j]); best.sort((a, b) => b[0] - a[0] || d.rev[b[1]] - d.rev[a[1]]); if (best.length > k) best.pop(); }
    }
    return best.map(([s, j]) => ({ i: j, score: s }));
  }
  // The tags most over-represented in a list of games, compared with all of Steam. Used to describe a group.
  function typicalTags(ids, k = 8) {
    const c = new Map(); for (const i of ids) for (const t of tagsOf(i)) c.set(t, (c.get(t) || 0) + 1);
    return [...c].filter(([, v]) => v >= 5).map(([t, v]) => [t, v, (v / ids.length) / (ext.tagCounts[t] / n)]).sort((a, b) => b[2] - a[2]).slice(0, k);
  }

  // The filter state as text for a link, and back.
  function toQuery() {
    const q = [];
    if (F.lens !== 'att') q.push('lens=' + F.lens); if (F.lens === 'gem' && F.gemCap !== 1000) q.push('cap=' + F.gemCap);
    if (F.genre >= 0) q.push('genre=' + encodeURIComponent(ext.genres[F.genre])); if (F.price >= 0) q.push('price=' + F.price); if (F.y0 || F.y1) q.push(`y=${F.y0 || ''}-${F.y1 || ''}`);
    if (F.tags.length) q.push('tags=' + F.tags.map((t) => encodeURIComponent(ext.tags[t])).join(','));
    if (F.lang >= 0) q.push('lang=' + encodeURIComponent(ext.langs[F.lang])); if (F.plat) q.push('plat=' + F.plat); if (F.play) q.push('play=' + F.play); if (F.adult) q.push('adult=1');
    return q;
  }
  function fromQuery(p) {
    const num = (k, ok, dflt) => { const v = Number(p.get(k)); return p.has(k) && ok(v) ? v : dflt; };
    F.lens = ['att', 'rating', 'gem'].includes(p.get('lens')) ? p.get('lens') : 'att'; F.gemCap = num('cap', (v) => GEM_CAPS.includes(v), 1000); F.price = num('price', (v) => PRICES.includes(v), -1);
    const y = (p.get('y') || '').split('-').map((v) => (/^(19|20)\d\d$/.test(v) ? +v : 0)); F.y0 = y[0] || 0; F.y1 = y[1] || 0;
    F.tags = (p.get('tags') || '').split(',').map((t) => ext.tags.indexOf(decodeURIComponent(t))).filter((t) => t >= 0).slice(0, 3);
    F.genre = ext.genres.indexOf(p.get('genre') || ''); F.lang = ext.langs.indexOf(p.get('lang') || ''); F.plat = ['mac', 'linux'].includes(p.get('plat')) ? p.get('plat') : ''; F.play = ['single', 'multi', 'coop', 'local'].includes(p.get('play')) ? p.get('play') : ''; F.adult = p.get('adult') === '1';
    recompute();
  }
  const reset = () => { Object.assign(F, { genre: -1, price: -1, y0: 0, y1: 0, tags: [], lang: -1, plat: '', play: '' }); recompute(); };
  recompute();
  return { F, ext, mask, fresh, rated, gem, adult, hit, active, highlighting, recompute, reset, stats, standing, matched, peers, similar, typicalTags, tagsOf, toQuery, fromQuery, FB };
}
