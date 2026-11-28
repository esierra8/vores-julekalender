// Shared by index and write pages: language, Intl helpers, pronouns, toast/banner helpers.
// (docs/ui-ux-design.md §12 "format.js"; nothing here talks to the network.)
import { h, $, now } from './util.js';
import { errorText } from './api.js?v=6';

// ---------------------------------------------------------------- language (whole UI: Danish OR English)
// <html data-lang="da|en">. Every UI string goes through t('dansk', 'English'), evaluated at render time.
// Switching language saves the choice and reloads, so every screen re-renders in one language.
const root = document.documentElement;
const LANG_KEY = 'jul.gloss'; // legacy key name: 'on' = English, 'off' = Danish
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
export const isEn = () => root.dataset.lang === 'en';
export const t = (da, en) => (isEn() ? en : da);
export const loc = () => (isEn() ? 'en-US' : 'da-DK');
function setLang(en) {
  root.dataset.lang = en ? 'en' : 'da';
  root.lang = en ? 'en' : 'da';
  applyStatic();
}
// Static HTML: <span data-en="Sign out">Log ud</span>, <a data-en-label="Calendar" aria-label="Kalender">.
// The Danish original is kept in data-da so it can be restored.
export function applyStatic(scope = document) {
  scope.querySelectorAll('[data-en]').forEach((el) => {
    if (el.dataset.da == null) el.dataset.da = el.textContent;
    el.textContent = isEn() ? el.dataset.en : el.dataset.da;
  });
  scope.querySelectorAll('[data-en-label]').forEach((el) => {
    if (el.dataset.daLabel == null) el.dataset.daLabel = el.getAttribute('aria-label') || '';
    el.setAttribute('aria-label', isEn() ? el.dataset.enLabel : el.dataset.daLabel);
  });
  const ti = document.querySelector('title[data-en]');
  if (ti) document.title = ti.textContent;
}
let switching = false;
export const isSwitchingLang = () => switching; // write.js skips its beforeunload guard (drafts autosave)
export function toggleLang() {
  const en = !isEn();
  lsSet(LANG_KEY, en ? 'on' : 'off');
  switching = true;
  document.dispatchEvent(new Event('jul:beforelang'));
  location.reload();
}

export const DA = 'da-DK';
export const PRON = {
  her: { subj: 'hun', Subj: 'Hun', obj: 'hende', poss: 'hendes', Poss: 'Hendes', en: 'her', Ensubj: 'She', enposs: 'her' },
  him: { subj: 'han', Subj: 'Han', obj: 'ham', poss: 'hans', Poss: 'Hans', en: 'him', Ensubj: 'He', enposs: 'his' },
};
export const partnerOf = (id) => (id === 'him' ? 'her' : 'him');
// Seeded placeholders until each person picks their own name.
export const needsName = (p) => !p || !p.name || p.name === 'Ham' || p.name === 'Hende';
export const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

// ---------------------------------------------------------------- Intl
const _dtf = new Map();
function dtf(tz, opts, l = loc()) {
  const k = l + tz + JSON.stringify(opts);
  if (!_dtf.has(k)) _dtf.set(k, new Intl.DateTimeFormat(l, { timeZone: tz, ...opts }));
  return _dtf.get(k);
}
// Danish: 17.00 (24 h). English: 5:00 PM.
export const fmtTime = (ms, tz) => (isEn()
  ? dtf(tz, { hour: 'numeric', minute: '2-digit', hour12: true }).format(ms)
  : dtf(tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms));
export const fmtShort = (ms, tz) => dtf(tz, { weekday: 'short', day: 'numeric', month: 'short' }).format(ms);
export const fmtWeekday = (ms, tz) => dtf(tz, { weekday: 'long' }).format(ms);
export const ymdIn = (ms, tz) => dtf(tz, { year: 'numeric', month: '2-digit', day: '2-digit' }, 'en-CA').format(ms);
export const hmIn = (ms, tz) => {
  const [hh, mm] = dtf(tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, 'en-GB').format(ms).split(':').map(Number);
  return hh + mm / 60;
};
// "torsdag d. 3. december" / "Thursday, December 3"
export function dateLong(ymd) {
  const ms = Date.parse(`${ymd}T12:00:00Z`);
  if (isEn()) return dtf('UTC', { weekday: 'long', month: 'long', day: 'numeric' }).format(ms);
  return `${dtf('UTC', { weekday: 'long' }).format(ms)} d. ${new Date(ms).getUTCDate()}. ${dtf('UTC', { month: 'long' }).format(ms)}`;
}
// "3. december" / "December 3"
export function dayMonth(ymd) {
  const ms = Date.parse(`${ymd}T12:00:00Z`);
  if (isEn()) return dtf('UTC', { month: 'long', day: 'numeric' }).format(ms);
  return `${new Date(ms).getUTCDate()}. ${dtf('UTC', { month: 'long' }).format(ms)}`;
}
export function rel(ms) {
  if (ms <= 0) return t('nu', 'now');
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), hh = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (d > 0) return `${d} d ${hh} ${t('t', 'h')}`;
  if (hh > 0) return `${hh} ${t('t', 'h')} ${m} m`;
  if (m > 0) return `${m} m ${sec} s`;
  return `${sec} s`;
}
export function distanceKm(a, b) {
  const R = 6371, r = (x) => (x * Math.PI) / 180;
  const q = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(q));
}
export const kmText = (a, b) => new Intl.NumberFormat(loc()).format(Math.round(distanceKm(a, b)));
export const ordEn = (n) => ['', '1st', '2nd', '3rd', '4th'][n] || String(n);
export function hello(ms, tz) {
  const hh = hmIn(ms, tz);
  return hh >= 5 && hh < 10 ? t('God morgen', 'Good morning') : hh >= 10 && hh < 12 ? t('God formiddag', 'Good morning')
    : hh >= 12 && hh < 17 ? t('God eftermiddag', 'Good afternoon') : hh >= 17 && hh < 23 ? t('God aften', 'Good evening') : t('Godnat', 'Good night');
}

// ---------------------------------------------------------------- root attributes: who / lang / motion

export const isReduced = () => root.dataset.motion === 'reduce';

export function initRoot() {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const apply = () => { root.dataset.motion = mq.matches ? 'reduce' : ''; };
  apply();
  mq.addEventListener?.('change', apply);
  // Before sign-in: saved choice, else the browser's language (Danish phone -> Danish, otherwise English).
  const pref = lsGet(LANG_KEY);
  setLang(pref ? pref === 'on' : !/^da\b/i.test(navigator.language || ''));
}
initRoot();

// English for him, Danish for her, unless the person picked a language on this device (persisted).
// Call BEFORE rendering anything signed-in.
export function applyWho(me) {
  root.dataset.who = me.id;
  const pref = lsGet(LANG_KEY);
  setLang(pref ? pref === 'on' : me.id === 'him');
}

// Visible "EN" switch for the header / sign-in card: on = whole site in English.
export function langButton(extraClass = '') {
  return h('button', {
    type: 'button', class: `gloss-toggle ${extraClass}`.trim(), lang: 'en',
    title: isEn() ? 'Skift til dansk · Switch to Danish' : 'Switch to English · Skift til engelsk',
    'aria-label': 'English', 'aria-pressed': String(isEn()),
    onclick: () => toggleLang(),
  }, h('span', { class: 'gloss-toggle__txt', 'aria-hidden': 'true' }, 'EN'),
     h('span', { class: 'gloss-toggle__track', 'aria-hidden': 'true' }, h('span', { class: 'gloss-toggle__knob' })));
}

// ---------------------------------------------------------------- local JSON storage (drafts etc.)
export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

// ---------------------------------------------------------------- errors + toast
const ERR_EN = {
  network: 'No connection — trying again shortly.',
  unauthorized: 'You’ve been signed out.',
  bad_passphrase: 'I don’t know that one — try again.',
  weak_passphrase: 'At least 12 characters, and not the same as your partner’s.',
  already_claimed: 'Already claimed — sign in instead.',
  bad_identity: 'Pick where you are first.',
  locked: 'Not yet! Opens at midnight.',
  not_ready: 'It isn’t quite wrapped yet.',
  not_opened: 'Open the door first.',
  not_editable: 'It was already opened and can’t be changed.',
  no_such_door: 'That door doesn’t exist.',
  test_session_read_only: 'Test clock is on — nothing is saved.',
  bad_name: 'Type your name (40 characters max).',
  upload_failed: 'The photo couldn’t be uploaded.',
  bad_image: 'Please pick a JPG.',
};
export const codeOf = (e) => (e && e.code) || 'unknown';
// One string in the current language (Danish from api.js, English from the table above).
export const errText = (e) => (isEn() ? ERR_EN[codeOf(e)] || 'Something went wrong — try again.' : errorText(e));

let toastTimer;
export function showToast(content, { sticky = false, assertive = false } = {}) {
  let t = $('#toast');
  if (!t) { t = h('div', { id: 'toast', class: 'toast', role: 'status' }); document.body.append(t); }
  const host = document.querySelector('dialog[open]') || document.body; // dialogs sit in the top layer
  if (t.parentElement !== host) host.append(t);
  t.setAttribute('aria-live', assertive ? 'assertive' : 'polite');
  t.replaceChildren(...[content].flat().filter((x) => x != null && x !== false));
  t.classList.add('is-on');
  clearTimeout(toastTimer);
  if (!sticky) toastTimer = setTimeout(() => t.classList.remove('is-on'), 4000);
}
export function hideToast() { $('#toast')?.classList.remove('is-on'); }

// Shows an api error; unauthorized -> back to sign-in, network -> sticky assertive toast.
export function handleError(e) {
  const code = codeOf(e);
  if (code === 'unauthorized') { reloadSignedOut(); return; }
  showToast(errText(e), code === 'network' ? { sticky: true, assertive: true } : {});
}
export function reloadSignedOut() {
  try { sessionStorage.setItem('jul.notice', 'unauthorized'); } catch { /* ignore */ }
  location.reload();
}

// ---------------------------------------------------------------- test-clock banner
export function setBanner(testClock, me) {
  const b = $('#test-banner');
  if (!b) return;
  b.hidden = !testClock;
  root.style.setProperty('--banner-h', testClock ? '36px' : '0px');
  if (testClock && me) b.textContent = t(`TESTUR · viser ${fmtShort(now(), me.tz)} ${fmtTime(now(), me.tz)} · intet bliver gemt`,
    `TEST CLOCK · showing ${fmtShort(now(), me.tz)} ${fmtTime(now(), me.tz)} · nothing is saved`);
}
