// Header widgets: two clocks, distance arc, adventskrans, kalenderlys.
import { h } from './util.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
function s(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const c of children) if (c != null) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

// ---------------------------------------------------------------- clocks

export function renderClocks(el, me, partner) {
  const people = [me, partner];
  const timeFmt = people.map((p) => new Intl.DateTimeFormat('da-DK', { hour: '2-digit', minute: '2-digit', timeZone: p.tz }));
  const hourFmt = people.map((p) => new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: p.tz }));

  const blocks = people.map((p) => ({
    time: h('span', { class: 'clock__time' }),
    note: h('span', { class: 'clock__note', 'aria-hidden': 'true' }),
  }));
  el.replaceChildren(...people.map((p, i) =>
    h('div', { class: 'clock' }, h('span', { class: 'clock__city' }, p.city), blocks[i].time, blocks[i].note)));

  const tick = () => {
    const d = new Date();
    people.forEach((p, i) => {
      blocks[i].time.textContent = timeFmt[i].format(d);
      const hour = parseInt(hourFmt[i].format(d), 10);
      blocks[i].note.textContent = hour >= 7 && hour < 19 ? '☀︎' : '☾';
    });
  };
  tick();
  const id = setInterval(tick, 15_000);
  return () => clearInterval(id);
}

// ---------------------------------------------------------------- distance

export function haversineKm(a, b) {
  const R = 6371, rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const q = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(q));
}

export function renderDistance(el, me, partner) {
  const km = Math.round(haversineKm(me, partner));
  const kmText = new Intl.NumberFormat('da-DK').format(km);
  const svg = s('svg', { viewBox: '0 0 240 78', role: 'img', 'aria-label': `${me.city} til ${partner.city}` },
    s('path', { class: 'distance__arc', d: 'M24 44 Q120 -14 216 44' }),
    s('circle', { class: 'distance__dot', cx: 24, cy: 44, r: 5 }),
    s('circle', { class: 'distance__dot', cx: 216, cy: 44, r: 5 }),
    s('text', { class: 'distance__heart', x: 120, y: 20, 'text-anchor': 'middle' }, '♥'),
    s('text', { x: 24, y: 66, 'text-anchor': 'middle' }, me.city),
    s('text', { x: 216, y: 66, 'text-anchor': 'middle' }, partner.city));
  el.replaceChildren(svg,
    h('p', { class: 'distance__line' }, h('span', { class: 'distance__km' }, `${kmText} km`), ' mellem os'));
}

// ---------------------------------------------------------------- adventskrans

export function renderKrans(el, lit) {
  const n = Math.max(0, Math.min(4, Math.floor(Number(lit) || 0)));
  const xs = [28, 54, 86, 112];
  const base = [74, 68, 68, 74];
  const candles = xs.map((x, i) => {
    const y = base[i];
    return s('g', { class: i < n ? 'krans__candle krans__candle--lit' : 'krans__candle' },
      s('rect', { x: x - 4.5, y: y - 28, width: 9, height: 28, rx: 1.5 }),
      s('line', { x1: x, x2: x, y1: y - 28, y2: y - 32, stroke: '#2a211c', 'stroke-width': 1 }),
      s('path', { class: 'krans__flame', d: `M${x} ${y - 46} C${x + 5.5} ${y - 40} ${x + 4.5} ${y - 33} ${x} ${y - 32} C${x - 4.5} ${y - 33} ${x - 5.5} ${y - 40} ${x} ${y - 46}Z` }));
  });
  const svg = s('svg', { viewBox: '0 0 140 100', 'aria-hidden': 'true' },
    s('ellipse', { class: 'krans__wreath', cx: 70, cy: 78, rx: 54, ry: 17 }),
    s('ellipse', { class: 'krans__wreath krans__wreath--2', cx: 70, cy: 78, rx: 54, ry: 17 }),
    ...candles,
    s('path', { class: 'krans__bow', d: 'M70 92 L58 85 L58 97 Z M70 92 L82 85 L82 97 Z' }),
    s('circle', { class: 'krans__bow', cx: 70, cy: 92, r: 3 }));
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', `${n} af 4 adventslys tændt`);
  el.replaceChildren(svg);
}

// ---------------------------------------------------------------- kalenderlys

// day 0..24: wax has burnt down to the mark for `day`.
export function renderKalenderlys(el, day) {
  const d = Math.max(0, Math.min(24, Math.floor(Number(day) || 0)));
  const top = 14, step = 3.5, left = 6, width = 12, bottom = top + 24 * step; // 98
  const markY = (i) => top + (i - 1) * step;
  const waxTop = d === 0 ? top : markY(d);

  const marks = [];
  for (let i = 1; i <= 24; i++) {
    const long = i === 1 || i % 6 === 0;
    marks.push(s('line', { class: 'kalenderlys__mark', x1: left, x2: left + (long ? 5 : 3), y1: markY(i), y2: markY(i) }));
    if (long) marks.push(s('text', { class: 'kalenderlys__num', x: left + 6.5, y: markY(i) + 1.4 }, i));
  }
  const fy = waxTop;
  const svg = s('svg', { viewBox: '0 0 24 100', 'aria-hidden': 'true' },
    s('rect', { class: 'kalenderlys__burnt', x: left, y: top, width, height: Math.max(0, waxTop - top), rx: 1, opacity: 0.35 }),
    s('rect', { class: 'kalenderlys__body', x: left, y: waxTop, width, height: Math.max(1, bottom - waxTop), rx: 1.2 }),
    ...marks,
    s('line', { x1: 12, x2: 12, y1: fy - 4, y2: fy, stroke: '#2a211c', 'stroke-width': 0.9 }),
    s('path', { class: 'kalenderlys__flame', d: `M12 ${fy - 16} C16.5 ${fy - 10} 15.5 ${fy - 5} 12 ${fy - 4} C8.5 ${fy - 5} 7.5 ${fy - 10} 12 ${fy - 16}Z` }));
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', `Kalenderlys: ${d} af 24`);
  el.replaceChildren(svg);
}
