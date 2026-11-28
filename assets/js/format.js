// Shared by index and write pages: Intl helpers, pronouns, gloss/toast/banner helpers.
// (docs/ui-ux-design.md §12 "format.js"; nothing here talks to the network.)
import { h, $, now } from './util.js';
import { errorText } from './api.js';

export const DA = 'da-DK';
export const PRON = {
  her: { subj: 'hun', Subj: 'Hun', obj: 'hende', poss: 'hendes', Poss: 'Hendes', en: 'her', Ensubj: 'She' },
  him: { subj: 'han', Subj: 'Han', obj: 'ham', poss: 'hans', Poss: 'Hans', en: 'him', Ensubj: 'He' },
};
export const partnerOf = (id) => (id === 'him' ? 'her' : 'him');
export const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

// ---------------------------------------------------------------- Intl
const _dtf = new Map();
function dtf(tz, opts, loc = DA) {
  const k = loc + tz + JSON.stringify(opts);
  if (!_dtf.has(k)) _dtf.set(k, new Intl.DateTimeFormat(loc, { timeZone: tz, ...opts }));
  return _dtf.get(k);
}
export const fmtTime = (ms, tz) => dtf(tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);
export const fmtShort = (ms, tz) => dtf(tz, { weekday: 'short', day: 'numeric', month: 'short' }).format(ms);
export const fmtWeekday = (ms, tz) => dtf(tz, { weekday: 'long' }).format(ms);
export const ymdIn = (ms, tz) => dtf(tz, { year: 'numeric', month: '2-digit', day: '2-digit' }, 'en-CA').format(ms);
export const hmIn = (ms, tz) => {
  const [hh, mm] = dtf(tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, 'en-GB').format(ms).split(':').map(Number);
  return hh + mm / 60;
};
// "torsdag d. 3. december"
export function dateLong(ymd) {
  const ms = Date.parse(`${ymd}T12:00:00Z`);
  return `${dtf('UTC', { weekday: 'long' }).format(ms)} d. ${new Date(ms).getUTCDate()}. ${dtf('UTC', { month: 'long' }).format(ms)}`;
}
export function dayMonth(ymd) {
  const ms = Date.parse(`${ymd}T12:00:00Z`);
  return `${new Date(ms).getUTCDate()}. ${dtf('UTC', { month: 'long' }).format(ms)}`;
}
export function rel(ms) {
  if (ms <= 0) return 'nu';
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), hh = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (d > 0) return `${d} d ${hh} t`;
  if (hh > 0) return `${hh} t ${m} m`;
  if (m > 0) return `${m} m ${sec} s`;
  return `${sec} s`;
}
export function distanceKm(a, b) {
  const R = 6371, r = (x) => (x * Math.PI) / 180;
  const q = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(q));
}
export const kmText = (a, b) => new Intl.NumberFormat(DA).format(Math.round(distanceKm(a, b)));
export const ordEn = (n) => ['', '1st', '2nd', '3rd', '4th'][n] || String(n);
export function hello(ms, tz) {
  const hh = hmIn(ms, tz);
  return hh >= 5 && hh < 10 ? 'God morgen' : hh >= 10 && hh < 12 ? 'God formiddag' : hh >= 12 && hh < 17 ? 'God eftermiddag' : hh >= 17 && hh < 23 ? 'God aften' : 'Godnat';
}
export const HELLO_EN = { 'God morgen': 'Good morning', 'God formiddag': 'Good morning', 'God eftermiddag': 'Good afternoon', 'God aften': 'Good evening', Godnat: 'Good night' };

// ---------------------------------------------------------------- gloss (English under Danish)
export const gloss = (en) => h('span', { class: 'gloss', lang: 'en' }, en);
// bi('Danish', 'English') -> [text, gloss span] ready to spread into h() children.
export const bi = (da, en) => [da, gloss(en)];

// ---------------------------------------------------------------- root attributes: who / gloss / motion
const root = document.documentElement;
const GLOSS_KEY = 'jul.gloss';
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

export const isReduced = () => root.dataset.motion === 'reduce';

export function initRoot() {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const apply = () => { root.dataset.motion = mq.matches ? 'reduce' : ''; };
  apply();
  mq.addEventListener?.('change', apply);
  const pref = lsGet(GLOSS_KEY); // before sign-in: honour a saved choice
  if (pref) root.dataset.gloss = pref;
}
initRoot();

// English glosses: on for him, off for her, unless the person toggled it (persisted).
export function applyWho(me) {
  root.dataset.who = me.id;
  const pref = lsGet(GLOSS_KEY);
  root.dataset.gloss = (pref ? pref === 'on' : me.id === 'him') ? 'on' : 'off';
  document.dispatchEvent(new Event('jul:gloss'));
}
export function toggleGloss() {
  const on = root.dataset.gloss !== 'on';
  root.dataset.gloss = on ? 'on' : 'off';
  lsSet(GLOSS_KEY, on ? 'on' : 'off');
  document.dispatchEvent(new Event('jul:gloss'));
  return on;
}
export const glossIsOn = () => root.dataset.gloss === 'on';

// Visible "EN" switch for the header / sign-in card. Every copy stays in sync via 'jul:gloss'.
export function glossButton(extraClass = '') {
  const b = h('button', {
    type: 'button', class: `gloss-toggle ${extraClass}`.trim(), lang: 'en',
    title: 'Vis engelsk oversættelse · Show English translation',
    'aria-label': 'English translation',
    onclick: () => toggleGloss(),
  }, h('span', { class: 'gloss-toggle__txt', 'aria-hidden': 'true' }, 'EN'),
     h('span', { class: 'gloss-toggle__track', 'aria-hidden': 'true' }, h('span', { class: 'gloss-toggle__knob' })));
  const sync = () => b.setAttribute('aria-pressed', String(glossIsOn()));
  sync();
  document.addEventListener('jul:gloss', sync);
  return b;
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
  upload_failed: 'The photo couldn’t be uploaded.',
  bad_image: 'Please pick a JPG.',
};
export const codeOf = (e) => (e && e.code) || 'unknown';
// Danish text from api.js errorText(), English gloss from the table above.
export const errNodes = (e) => [errorText(e), ERR_EN[codeOf(e)] ? gloss(ERR_EN[codeOf(e)]) : null].filter(Boolean);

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
  showToast(errNodes(e), code === 'network' ? { sticky: true, assertive: true } : {});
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
  if (testClock && me) b.textContent = `TESTUR · viser ${fmtShort(now(), me.tz)} ${fmtTime(now(), me.tz)} · intet bliver gemt`;
}
