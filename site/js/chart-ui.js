// Use the same subject + chart type in headings, accessible names and guides.
const titles = {
  ring: ['标签机会环', 'Tag opportunity ring'],
  scatter: ['标签组合散点图', 'Tag combination scatter plot'],
  trend: ['竞争与成功率趋势图', 'Competition and success trend chart'],
  compare: ['标签组合对比图', 'Tag pairing comparison chart'],
  store: ['商店页成功率对比图', 'Store page comparison chart'],
  odds: ['方案成功率区间图', 'Plan success interval chart'],
  price: ['价格档成功率柱状图', 'Price tier bar chart'],
  languages: ['语言数成功率柱状图', 'Language count bar chart'],
  picks: ['游戏指标对比图', 'Game comparison chart'],
  block: ['街坊标签排名图', 'Block tag rank chart'],
  related: ['关联标签排名图', 'Related tag rank chart'],
};
export const chartName = (id, t) => t(...titles[id]);

// Measure the full caption without the icon or paragraph gaps. It stays
// laid out in a clipped box when folded, so fonts and resizing can reflow it.
const captionSizes = new ResizeObserver(entries => {
  for (const {target, contentRect} of entries) {
    if (!target.isConnected || !contentRect.width) continue;
    const lineHeight = parseFloat(getComputedStyle(target).lineHeight);
    const short = contentRect.height <= 3 * lineHeight + 1;
    const caption = target.closest('chart-caption');
    caption.classList.toggle('short', short);
    caption.querySelector('details').hidden = short;
  }
});

customElements.define('chart-caption', class extends HTMLElement {
  connectedCallback() { captionSizes.observe(this.querySelector('.chart-copy')); }
  disconnectedCallback() { captionSizes.unobserve(this.querySelector('.chart-copy')); }
});

// Only one version is visible to readers and assistive technology at a time.
// Both strings are HTML, with dynamic labels escaped by the caller.
export const chartHelp = (brief, detail, cls = '') =>
  `<chart-caption class="chart-help ${cls}">
    <div class="chart-measure"><div class="chart-copy">${brief} ${detail}</div></div>
    <details><summary><span>${brief}</span><span class="q-icon" aria-hidden="true">?</span></summary>${detail}</details>
  </chart-caption>`;

// One tab stop per plot. Arrow keys reach even points hidden behind others.
export function enablePlotKeys(plot, selector) {
  const dots = [...plot.querySelectorAll(selector)];
  if (!dots.length) return;
  dots[0].setAttribute('tabindex', '0');
  plot.addEventListener('keydown', e => {
    const i = dots.indexOf(e.target);
    if (i < 0) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return;
    }
    const step = {ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1}[e.key];
    if (!step) return;
    e.preventDefault();
    const next = dots[(i + step + dots.length) % dots.length];
    e.target.setAttribute('tabindex', '-1');
    next.setAttribute('tabindex', '0');
    next.focus({preventScroll: true});
  });
}
