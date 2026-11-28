// Inline-SVG motif builders: julehjerte/lock/etc. come from the sprite in the HTML; this file draws
// the kalenderlys, the adventskrans and small helpers. Only numbers and static strings go in here.
import { t } from './format.js?v=6';

const NS = 'http://www.w3.org/2000/svg';

export function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) el.setAttribute(k, v === true ? '' : v);
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}
// <svg class="..."><use href="#i-heart"/></svg>
export const icon = (id, cls) => svg('svg', { class: cls, 'aria-hidden': 'true' }, svg('use', { href: `#${id}` }));

// ---------------------------------------------------------------- kalenderlys
// `burned` = days burned since Advent Sunday (0..26, fractional: Nov 29 -> end of Dec 24);
// `todayNum` = number to print next to the flame, or null. One tick per day; long ticks on Advent Sundays.
export function kalenderlys(burned, todayNum) {
  const top = 40, bottom = 158, H = bottom - top - 8, DAYS = 26; // ends as an 8px stub on Christmas Eve
  const f = Math.min(bottom - 8, top + (H * burned) / DAYS);
  const ticks = [];
  for (let k = 1; k < DAYS; k++) {
    const y = top + (H * k) / DAYS;
    if (y > f + 1) ticks.push(svg('line', { x1: 11, x2: k % 7 === 0 ? 29 : 19, y1: y.toFixed(1), y2: y.toFixed(1) }));
  }
  return svg('svg', { class: 'kalenderlys', viewBox: '0 0 44 172', 'aria-hidden': 'true' },
    svg('circle', { class: 'halo', cx: 20, cy: f - 14, r: 15 }),
    svg('rect', { class: 'kl__wax', x: 11, y: f, width: 18, height: bottom - f, rx: 2 }),
    svg('g', { class: 'kl__ticks' }, ticks),
    todayNum ? svg('text', { class: 'kl__num', x: 32, y: (f + H / DAYS / 2 + 3).toFixed(1) }, todayNum) : null,
    svg('line', { class: 'kl__wick', x1: 20, x2: 20, y1: f - 6, y2: f }),
    svg('path', { class: 'flame', d: `M20 ${f - 28}C27 ${f - 17} 26 ${f - 8} 20 ${f - 6}C14 ${f - 8} 13 ${f - 17} 20 ${f - 28}Z` }),
    svg('path', { class: 'flame flame--in', d: `M20 ${f - 19}C23 ${f - 13} 23 ${f - 9} 20 ${f - 8}C17 ${f - 9} 17 ${f - 13} 20 ${f - 19}Z` }),
    svg('ellipse', { class: 'kl__plate', cx: 20, cy: bottom + 4, rx: 18, ry: 5 }));
}

// ---------------------------------------------------------------- adventskrans
// Evaluated at render time (language).
export const kransDates = () => [t('29/11', 'Nov 29'), t('6/12', 'Dec 6'), t('13/12', 'Dec 13'), t('20/12', 'Dec 20')];
// cands: [{n (door_no), adv (1..4), lit, together, label, aria}]
export function krans(cands, { mini = false, lighting = null } = {}) {
  const pos = [{ x: 52, y: 98 }, { x: 104, y: 82 }, { x: 156, y: 82 }, { x: 208, y: 98 }];
  const candle = (c, i) => {
    const p = pos[i], hgt = 44, w = 16, y = p.y - hgt, lit = c.lit || lighting === c.n;
    const flame = lit ? [
      svg('path', { class: 'flame', d: `M${p.x} ${y - 26}C${p.x + 7} ${y - 15} ${p.x + 6} ${y - 7} ${p.x} ${y - 5}C${p.x - 6} ${y - 7} ${p.x - 7} ${y - 15} ${p.x} ${y - 26}Z` }),
      svg('path', { class: 'flame flame--in', d: `M${p.x} ${y - 18}C${p.x + 3} ${y - 12} ${p.x + 3} ${y - 8} ${p.x} ${y - 7}C${p.x - 3} ${y - 8} ${p.x - 3} ${y - 12} ${p.x} ${y - 18}Z` }),
    ] : null;
    const attrs = { class: `kcandle${lighting === c.n ? ' is-lighting' : ''}`, 'data-door': c.n };
    if (!mini) Object.assign(attrs, { tabindex: '0', role: 'button', 'aria-label': c.aria });
    return svg('g', attrs,
      c.together ? svg('circle', { class: 'halo halo--together', cx: p.x, cy: y - 13, r: 21 })
        : lit ? svg('circle', { class: 'halo', cx: p.x, cy: y - 13, r: 14 }) : null,
      svg('rect', { class: 'kcandle__body', x: p.x - w / 2, y, width: w, height: hgt, rx: 3 }),
      svg('text', { class: 'kcandle__num', x: p.x, y: y + hgt / 2 + 2, 'text-anchor': 'middle' }, c.adv),
      svg('line', { class: 'kl__wick', x1: p.x, x2: p.x, y1: y - 5, y2: y }),
      flame,
      mini ? null : svg('text', { class: 'kcandle__date', x: p.x, y: 148, 'text-anchor': 'middle' }, c.label || kransDates()[i]));
  };
  const berries = [0.2, 0.75, 1.3, 1.9, 2.5, 3.05, 3.6, 4.3, 5.0, 5.6].map((a) =>
    svg('circle', { class: 'berry', cx: (130 + 100 * Math.cos(a)).toFixed(1), cy: (100 + 21 * Math.sin(a)).toFixed(1), r: 3.6 }));
  return svg('svg', { class: 'krans-svg', viewBox: `0 0 260 ${mini ? 128 : 156}`, 'aria-hidden': mini ? 'true' : null },
    [1, 2].map((i) => candle(cands[i], i)),
    svg('ellipse', { class: 'krans__ring', cx: 130, cy: 100, rx: 104, ry: 22 }),
    svg('ellipse', { class: 'krans__leaves', cx: 130, cy: 100, rx: 104, ry: 22 }),
    svg('ellipse', { class: 'krans__leaves2', cx: 130, cy: 97, rx: 98, ry: 18 }),
    berries,
    [0, 3].map((i) => candle(cands[i], i)));
}
