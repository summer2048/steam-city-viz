import {chartName} from './chart-ui.js?v=2';
// The opportunity ring in Plan's first step (studio.js): every tag on the map as one line from its release rank on the
// inner ring to its success rank on the outer ring. Both rings put #1 just right of the gap at the top and count
// clockwise over 300°, so their good ends face opposite ways: further round the inner ring a tag has fewer new games,
// further round the outer ring it has a lower success rate. A line therefore turns anticlockwise when its success rank
// beats its release rank (few new games, high success: the blue-ocean way) and clockwise when it trails it (red), and the
// turn grows with the gap. Colour is Plan's own ocean call, which judges each tag against its own family; the turn is a
// rank gap across all the tags, so the two mostly agree without being the same thing.
const START = 30, SWEEP = 300;   // degrees clockwise from 12 o'clock
const KIND = { blue: 'blue', red: 'red', busy: 'busy' };   // every other call draws grey
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const wide = s => [...s].reduce((w, c) => w + (c.charCodeAt(0) > 0x2e80 ? 1 : .56), 0);   // width in ems, roughly

/** items: [{tag, r, s, cls, ...}] with r and s ranks from 1 among total tags; the caller leaves out the tags it hides,
    and the rest keep their places on the rings. chosen: Set of tags in the combo. pinned: the tag a click
    picked out, kept lit and named; onPin(tag or null, byKey) reports a new one. A click only pins: adding a tag to the
    combo narrows the lane, so that is left to the buttons beside the ring. Returns {focus(kind)} to light one colour. */
export function ringChart(box, { items, total = items.length, chosen, pinned = null, label, tipHtml, showTip, hideTip, onPin, say }) {
  // the names need room at the sides, not above and below, so the plot is wider than it is tall
  const N = total, S = Math.min(box.clientWidth || 600, 660), narrow = S < 470;   // 660 keeps the card within a laptop screen
  const M = S >= 620 ? 132 : narrow ? 70 : 108, font = narrow ? 10 : 11.5, LH = font + (narrow ? 4 : 5);
  const R2 = Math.max(60, S / 2 - M), R1 = R2 * .4, H = Math.round(2 * R2 + (narrow ? 44 : 68)), cx = S / 2, cy = H / 2;
  const ang = rank => START + (rank - 1) / Math.max(1, N - 1) * SWEEP;
  const at = (rho, deg) => { const a = deg * Math.PI / 180; return [cx + rho * Math.sin(a), cy - rho * Math.cos(a)]; };
  const f1 = v => Math.round(v * 10) / 10;
  const kind = it => KIND[it.cls] || 'other';
  for (const it of items) { it.a1 = ang(it.r); it.a2 = ang(it.s); it.kind = kind(it); it.on = chosen.has(it.tag); it.pin = it.tag === pinned; }
  const cls = it => `k-${it.kind}${it.on ? ' chosen' : ''}${it.pin ? ' pin' : ''}`;
  // a spiral: the radius climbs evenly while the angle turns from the release rank to the success rank
  const spiral = it => {
    const d = it.a2 - it.a1, n = Math.max(2, Math.ceil(Math.abs(d) / 5));
    let p = '';
    for (let i = 0; i <= n; i++) { const t = i / n, [x, y] = at(R1 + (R2 - R1) * t, it.a1 + d * t); p += (i ? 'L' : 'M') + f1(x) + ' ' + f1(y); }
    return p;
  };
  const arc = rho => { const [x0, y0] = at(rho, START), [x1, y1] = at(rho, START + SWEEP); return `M${f1(x0)} ${f1(y0)}A${f1(rho)} ${f1(rho)} 0 1 1 ${f1(x1)} ${f1(y1)}`; };
  // grey underneath, then yellow, red and blue, the combo on top
  const order = ['other', 'busy', 'red', 'blue'], drawn = [...items].sort((a, b) => a.pin - b.pin || a.on - b.on || order.indexOf(a.kind) - order.indexOf(b.kind));

  // names outside the outer ring: the pinned tag and the combo first, then the clearest blue, red and yellow lines; each side of the ring
  // stacks its names top to bottom and drops the least important ones that will not fit
  const pick = [...items.filter(it => it.pin), ...items.filter(it => it.on),
    ...items.filter(it => it.kind === 'blue').sort((a, b) => (b.r - b.s) - (a.r - a.s)).slice(0, narrow ? 3 : 7),
    ...items.filter(it => it.kind === 'red').sort((a, b) => (a.r - a.s) - (b.r - b.s)).slice(0, narrow ? 3 : 6),
    ...items.filter(it => it.kind === 'busy').sort((a, b) => (a.r + a.s) - (b.r + b.s)).slice(0, narrow ? 0 : 3)];
  const named = [...new Set(pick)], room = Math.floor((H - 16) / LH), sides = { l: [], r: [] };
  for (const it of named) { const side = it.a2 < 180 ? sides.r : sides.l; if (side.length < room) side.push(it); }
  const maxW = M - 26;
  const fit = s => { if (wide(s) * font <= maxW) return s; let t = s; while (t.length > 1 && (wide(t) + .6) * font > maxW) t = t.slice(0, -1); return t + '…'; };
  let names = '';
  for (const [k, list] of Object.entries(sides)) {
    const right = k === 'r', ys = list.map(it => cy - (R2 + 12) * Math.cos(it.a2 * Math.PI / 180));
    const idx = list.map((_, i) => i).sort((a, b) => ys[a] - ys[b]);
    let y = 8 + font;   // top-down, then bottom-up, so the stack stays inside the square
    for (const i of idx) { ys[i] = Math.max(ys[i], y); y = ys[i] + LH; }
    y = H - 6;
    for (const i of [...idx].reverse()) { ys[i] = Math.min(ys[i], y); y = ys[i] - LH; }
    list.forEach((it, i) => {
      const [dx, dy] = at(R2, it.a2), [ex, ey] = at(R2 + 9, it.a2), x = right ? cx + R2 + 20 : cx - R2 - 20;
      names += `<g class="rg-name ${cls(it)}" data-tag="${esc(it.tag)}" tabindex="0" role="button" aria-label="${esc(label(it.tag))}" aria-pressed="${it.pin}">`
        + `<path d="M${f1(dx)} ${f1(dy)}L${f1(ex)} ${f1(ey)}L${f1(x + (right ? -4 : 4))} ${f1(ys[i] - font * .35)}"/>`
        + `<text x="${f1(x)}" y="${f1(ys[i])}" text-anchor="${right ? 'start' : 'end'}">${esc(fit(label(it.tag)))}</text></g>`;
    });
  }
  const [g0x, g0y] = at(R2 + 2, START - 7), [g1x, g1y] = at(R2 + 2, START + SWEEP + 7), [h0x, h0y] = at(R1 - 2, START - 14), [h1x, h1y] = at(R1 - 2, START + SWEEP + 14);
  box.innerHTML = `<svg class="${pinned ? 'has-pin' : ''}" viewBox="0 0 ${S} ${H}" width="${S}" height="${H}" style="--rf:${font}px" role="group" aria-label="${chartName('ring', say)} · ${esc(say(
    `${items.length} 个标签，内圈是新作数名次，外圈是成功率名次`, `${items.length} tags, release rank on the inner ring, success rank on the outer ring`))}">
    <path class="rg-ring" d="${arc(R1)}"/><path class="rg-ring" d="${arc(R2)}"/>
    <text class="rg-end" x="${f1(g0x)}" y="${f1(g0y)}" text-anchor="middle">#1</text><text class="rg-end" x="${f1(g1x)}" y="${f1(g1y)}" text-anchor="middle">#${N}</text>
    ${R1 > 46 ? `<text class="rg-end" x="${f1(h0x)}" y="${f1(h0y)}" text-anchor="middle">#1</text><text class="rg-end" x="${f1(h1x)}" y="${f1(h1y)}" text-anchor="middle">#${N}</text>` : ''}
    ${R1 > 52 ? `<text class="rg-mid" x="${cx}" y="${f1(cy - 12)}" text-anchor="middle">${esc(say('内圈 · 新作数名次', 'Inner · release rank'))}</text>
      <text class="rg-mid" x="${cx}" y="${f1(cy + 5)}" text-anchor="middle">${esc(say('外圈 · 成功率名次', 'Outer · success rank'))}</text>
      ${R1 > 78 ? `<text class="rg-end" x="${cx}" y="${f1(cy + 24)}" text-anchor="middle">${esc(say('都从 #1 顺时针排 ↻', 'both run clockwise from #1 ↻'))}</text>` : ''}` : ''}
    <g class="rg-lines">${drawn.map(it => `<path class="${cls(it)}" data-i="${items.indexOf(it)}" d="${spiral(it)}"/>`).join('')}</g>
    <g class="rg-dots">${drawn.map(it => { const [ax, ay] = at(R1, it.a1), [bx, by] = at(R2, it.a2), r = it.pin ? 4.5 : it.on ? 3.6 : 1.6;
      return `<circle class="${cls(it)}" data-i="${items.indexOf(it)}" cx="${f1(ax)}" cy="${f1(ay)}" r="${r}"/><circle class="${cls(it)}" data-i="${items.indexOf(it)}" cx="${f1(bx)}" cy="${f1(by)}" r="${r}"/>`; }).join('')}</g>
    <g class="rg-names">${names}</g></svg>`;

  const svg = box.querySelector('svg'), lines = svg.querySelector('.rg-lines'), dots = svg.querySelector('.rg-dots');
  const marks = i => svg.querySelectorAll(`[data-i="${i}"]`);
  // the tag under the pointer: a name, or the line passing closest at that radius (inside the inner ring, nothing)
  function hit(e) {
    const nm = e.target.closest?.('.rg-name'); if (nm) return items.find(it => it.tag === nm.dataset.tag);
    const b = svg.getBoundingClientRect(), k = S / b.width, x = (e.clientX - b.left) * k - cx, y = (e.clientY - b.top) * k - cy;
    const rho = Math.hypot(x, y); if (rho < R1 - 10 || rho > R2 + 14) return null;
    const phi = (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360, t = Math.max(0, Math.min(1, (rho - R1) / (R2 - R1)));
    let best = null, gap = 9 / Math.max(rho, R1) * 180 / Math.PI;   // within about 9px of arc
    for (const it of items) { const d = Math.abs(((it.a1 + (it.a2 - it.a1) * t - phi) % 360 + 540) % 360 - 180); if (d < gap) { gap = d; best = it; } }
    return best;
  }
  let lit = null;
  function light(it, e) {
    if (lit === it) { if (it && e) showTip(e, tipHtml(it)); return; }
    if (lit) for (const m of svg.querySelectorAll('.lit')) m.classList.remove('lit');
    lit = it; svg.classList.toggle('pointing', !!it);
    if (!it) { hideTip(); return; }
    const i = items.indexOf(it);
    for (const m of marks(i)) { m.classList.add('lit'); if (m.parentNode === lines || m.parentNode === dots) m.parentNode.appendChild(m); }
    svg.querySelector(`.rg-name[data-tag="${CSS.escape(it.tag)}"]`)?.classList.add('lit');
    if (e) showTip(e, tipHtml(it));
  }
  // a mouse reads a line by pointing at it; a click (or a tap) pins it, and a click off every line lets it go
  svg.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') light(hit(e), e); });
  svg.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') light(null); });
  svg.addEventListener('click', e => {
    const it = hit(e); hideTip();
    if (it) { if (it.tag !== pinned) onPin(it.tag, false); }
    else if (pinned) onPin(null, false);
  });
  svg.addEventListener('keydown', e => {
    if (e.key === 'Escape' && pinned) { e.preventDefault(); onPin(null, true); return; }
    const nm = e.target.closest('.rg-name'); if (!nm || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault(); hideTip(); onPin(nm.dataset.tag, true);
  });
  svg.addEventListener('focusin', e => { const nm = e.target.closest('.rg-name'); if (!nm) return;
    const it = items.find(x => x.tag === nm.dataset.tag), r = nm.getBoundingClientRect(); light(it, { clientX: r.right, clientY: r.top }); });
  svg.addEventListener('focusout', () => light(null));
  return { focus(k) { svg.classList.toggle('keying', !!k); svg.dataset.key = k || ''; } };
}
