// Shared helpers: DOM building, Danish date labels, toasts, server-clock offset.

// h('div', {class: 'x', onclick}, child, 'text') — text always goes in as text nodes (no innerHTML: XSS-safe).
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const $ = (sel, root = document) => root.querySelector(sel);

// ---- server clock: offset = server_now - Date.now(), set from each jul_calendar / jul_writing response
let offset = 0;
export const setServerNow = (iso) => { offset = Date.parse(iso) - Date.now(); };
export const now = () => Date.now() + offset;

// ---- Danish labels
const daDate = new Intl.DateTimeFormat('da-DK', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const ymdToUTC = (ymd) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };

export function doorTitle(day) {
  if (day.door_no === 24) return 'Juleaften';
  if (day.kind === 'sunday') return `${day.advent_sunday}. søndag i advent`;
  return `${day.door_no}. december`;
}
export const doorDate = (day) => daDate.format(ymdToUTC(day.unlock_date)); // "søndag den 29. november"
export const doorEnglish = (day) =>
  day.door_no === 24 ? 'Christmas Eve' : day.kind === 'sunday' ? `Advent Sunday ${day.advent_sunday}` : `December ${day.door_no}`;

export function formatInZone(iso, tz) {
  return new Intl.DateTimeFormat('da-DK', {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: tz,
  }).format(new Date(iso));
}

export function countdown(ms) {
  if (ms <= 0) return 'nu';
  const m = Math.floor(ms / 60000), d = Math.floor(m / 1440), hh = Math.floor((m % 1440) / 60), mm = m % 60;
  if (d > 0) return `${d} d ${hh} t`;
  if (hh > 0) return `${hh} t ${mm} min`;
  return `${Math.max(mm, 1)} min`;
}

// ---- toast
let toastTimer;
export function toast(msg, ms = 3200) {
  let el = document.getElementById('toast');
  if (!el) { el = h('div', { id: 'toast', class: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(el); }
  el.textContent = msg;
  el.classList.add('toast--show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('toast--show'), ms);
}

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
