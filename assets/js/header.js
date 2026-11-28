// Header band: two clocks (west -> east) with the hand-drawn distance line between them.
import { h, now } from './util.js';
import { svg } from './motifs.js?v=5';
import { t, isEn, fmtTime, fmtShort, kmText, isReduced } from './format.js?v=5';

let currentTick = () => {};
// Re-read the clocks now (call after the server/test clock offset changes).
export const tickClocks = () => currentTick();

// Returns a stop function. Clocks show the (server / test-clock) time, not the device time.
export function renderClocks(el, me, partner) {
  const [west, east] = [me, partner].slice().sort((a, b) => a.lon - b.lon);
  const km = kmText(west, east);
  const clock = (p, right) => h('div', { class: `clock${right ? ' clock--right' : ''}` },
    h('span', { class: 'clock__city' }, isEn() && p.city === 'København' ? 'Copenhagen' : p.city),
    h('span', { class: 'clock__time', 'data-clock': p.tz }),
    h('span', { class: 'clock__date', 'data-clockdate': p.tz }),
    p.id === me.id ? h('span', { class: 'clock__you' }, t('(dig)', '(you)')) : null);

  const d = 'M14 34 C 52 6, 84 50, 110 28 S 170 6, 206 32';
  const line = svg('svg', { class: 'distance', viewBox: '0 0 220 62', role: 'img', 'aria-label': t(`${km} kilometer mellem jer`, `${km} kilometers between you`) },
    svg('path', { class: 'distance__path', d }),
    svg('circle', { class: 'distance__dot--a', cx: 14, cy: 34, r: 4.5 }),
    svg('circle', { class: 'distance__dot--b', cx: 206, cy: 32, r: 4.5 }),
    svg('g', { class: 'distance__heart' },
      svg('path', { d: 'M0 -2.4C-1.2-4.4-4.4-4.1-4.4-1.4-4.4.9-1.4 2.6 0 4c1.4-1.4 4.4-3.1 4.4-5.4 0-2.7-3.2-3-4.4-1z' }),
      svg('animateMotion', { dur: '12s', repeatCount: 'indefinite', keyPoints: '0;1;1', keyTimes: '0;0.67;1', calcMode: 'linear', path: d })),
    svg('text', { class: 'distance__label', x: 110, y: 57, 'text-anchor': 'middle' }, `${km} km`));

  el.replaceChildren(clock(west, false), line, clock(east, true));
  if (isReduced() && line.pauseAnimations) { line.pauseAnimations(); line.setCurrentTime(4); }

  const tick = () => {
    const nowMs = now();
    el.querySelectorAll('[data-clock]').forEach((n) => { n.textContent = fmtTime(nowMs, n.dataset.clock); });
    el.querySelectorAll('[data-clockdate]').forEach((n) => { n.textContent = fmtShort(nowMs, n.dataset.clockdate); });
  };
  currentTick = tick;
  tick();
  const id = setInterval(tick, 5000);
  return () => clearInterval(id);
}
