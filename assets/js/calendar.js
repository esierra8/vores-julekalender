// The calendar page: hero, adventskrans, door grid, door stage (swing) and letter view, replies.
// Ported from design/prototype.html (docs/ui-ux-design.md §12) onto the real api.* calls.
import { api, photoUrl } from './api.js?v=6';
import { ensureSignedIn, signOut, askName } from './auth.js?v=6';
import { h, $, setServerNow, now, sleep } from './util.js';
import { pickResizeUpload } from './photo.js';
import {
  PRON, t, ordEn, fmtWeekday, ymdIn, hmIn, dayMonth, rel, kmText, hello,
  isReduced, applyWho, langButton, setBanner, showToast, hideToast,
  handleError, errText, codeOf,
} from './format.js?v=6';
import { renderClocks, tickClocks } from './header.js?v=6';
import { svg, icon, kalenderlys, krans, kransDates } from './motifs.js?v=6';
import { initSheet, openSheet, sheetBody, stageTitle, buildLetter, renderReplies, snow } from './letter.js?v=6';

let ctx = null;          // jul_me(): {me, partner, test_clock}
let cal = null;          // jul_calendar()
let stageBusy = false;   // a door-open animation / jul_open is in flight: skip refreshes
let pollTimer = null;
let unlockTimer = null;
let backoff = 60e3;
let ticks = 0;
const localOpened = new Map(); // test-clock sessions are dry-run: remember doors opened in this tab

const stateLabel = (st) => ({
  locked: t('Låst', 'Locked'), soon: t('Kommer snart', 'Coming soon'), ready: t('Klar til at åbne', 'Ready to open'), opened: t('Åbnet', 'Opened'),
}[st]);
const tileState = (d) => (!d.unlocked ? 'locked' : d.opened_at ? 'opened' : !d.ready ? 'soon' : 'ready');
const isTogether = (d) => d.kind === 'sunday' && !!d.opened_at && !!d.partner_opened_at;
const doorByNo = (n) => (cal ? cal.doors.find((d) => d.door_no === n) : null);
const metaOf = (d) => ({ door_no: d.door_no, kind: d.kind, advent_sunday: d.advent_sunday, unlock_date: d.unlock_date, opened_at: d.opened_at, partner_opened_at: d.partner_opened_at });

main();

async function main() {
  skeleton();
  try {
    ctx = await ensureSignedIn();
  } catch (e) {
    fatal(e);
    return;
  }
  applyWho(ctx.me);
  setBanner(ctx.test_clock, ctx.me);
  renderChrome();
  renderClocks($('#clocks'), ctx.me, ctx.partner);
  initSheet(() => { if (cal) renderCalendar(); });
  wireEvents();
  await refresh();
}

function fatal(e) {
  $('#hero').replaceChildren(h('div', { style: 'grid-column:1/-1' },
    h('p', {}, errText(e)),
    h('button', { class: 'btn btn--primary', type: 'button', onclick: () => location.reload() }, t('Prøv igen', 'Try again'))));
}

// ---------------------------------------------------------------- chrome (nav, menu, global events)

function renderChrome() {
  const pr = PRON[ctx.partner.id];
  const link = $('#nav-write');
  link.replaceChildren(h('span', {}, t('✎ Skriv', '✎ Write'), h('span', { class: 'wide-only' }, t(` til ${pr.obj}`, ` for ${pr.en}`))));
  link.setAttribute('aria-label', t(`Skriv til ${pr.obj}`, `Write for ${pr.en}`));
  if (!$('.topbar .gloss-toggle')) link.before(langButton());
}

function wireEvents() {
  $('#grid').addEventListener('click', (e) => { const b = e.target.closest('.door'); if (b) onDoor(+b.dataset.n, b); });
  $('#krans').addEventListener('click', (e) => { const c = e.target.closest('.kcandle'); if (c) onDoor(+c.dataset.door, null); });
  $('#krans').addEventListener('keydown', (e) => {
    const c = e.target.closest('.kcandle');
    if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onDoor(+c.dataset.door, null); }
  });
  document.addEventListener('click', (e) => {
    const m = e.target.closest('[data-menu]');
    if (!m) return;
    if (m.dataset.menu === 'signout') signOut();
    if (m.dataset.menu === 'name') {
      if (ctx.test_clock) showToast(errText({ code: 'test_session_read_only' }));
      else askName(ctx, { cancellable: true }).then((info) => { if (info) location.reload(); });
    }
    const menu = m.closest('details');
    if (menu) menu.open = false;
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
  // One tick per second: countdowns, test banner; the hero is rebuilt once a minute.
  setInterval(() => {
    if (!ctx) return;
    document.querySelectorAll('[data-countdown]').forEach((el) => { el.textContent = rel(Date.parse(el.dataset.countdown) - now()); });
    if (ctx.test_clock) setBanner(true, ctx.me);
    if (++ticks % 60 === 0 && cal && !stageBusy) renderHero();
  }, 1000);
}

// ---------------------------------------------------------------- data + polling

// jul_calendar on load, every 60 s while visible, on visibilitychange, and at the next unlocks_at.
async function refresh() {
  if (stageBusy) { schedulePoll(); return; }
  let data;
  try {
    data = await api.calendar();
  } catch (e) {
    if (codeOf(e) === 'network') backoff = Math.min(backoff * 2, 300e3);
    handleError(e);
    schedulePoll();
    return;
  }
  if (backoff !== 60e3) hideToast();
  backoff = 60e3;
  cal = data;
  setServerNow(cal.server_now); // countdowns and clocks follow the server (or test) clock
  tickClocks();
  if (cal.test_clock != null) ctx.test_clock = cal.test_clock;
  applyLocalOpened();
  renderCalendar();
  scheduleUnlock();
  schedulePoll();
}
function schedulePoll() {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(() => { if (document.visibilityState === 'visible') refresh(); else schedulePoll(); }, backoff);
}
function scheduleUnlock() {
  clearTimeout(unlockTimer);
  const next = cal.doors.find((d) => !d.unlocked);
  if (!next) return;
  const ms = Date.parse(next.unlocks_at) - now() + 1500;
  if (ms < 2 ** 31 - 1) unlockTimer = setTimeout(refresh, Math.max(ms, 1000));
}
// Test-clock sessions never persist opened_at, so remember it locally for this page view.
function applyLocalOpened() {
  for (const [n, v] of localOpened) {
    const d = doorByNo(n);
    if (d && !d.opened_at) { d.opened_at = v.opened_at; d.content = v.content; }
  }
}

function renderCalendar() {
  renderGrid();
  renderHero();
  renderKrans();
  setBanner(ctx.test_clock, ctx.me);
}

// ---------------------------------------------------------------- grid

function skeleton() {
  $('#grid').replaceChildren(...Array.from({ length: 25 }, () => h('li', {}, h('div', { class: 'skeleton' }))));
}

function todayDoor() {
  const td = ymdIn(now(), ctx.me.tz);
  return cal.doors.find((d) => d.unlock_date === td && d.unlocked) || null;
}

function doorAria(d, today) {
  const st = tileState(d);
  const name = d.door_no === 0 ? t('Prolog', 'Prologue') : t(`Låge ${d.door_no}`, `Door ${d.door_no}`);
  let s = `${today ? t('I dag. ', 'Today. ') : ''}${name}, ${dayMonth(d.unlock_date)}.`;
  if (d.kind === 'sunday') s += t(` ${d.advent_sunday}. søndag i advent.`, ` ${ordEn(d.advent_sunday)} Sunday of Advent.`);
  if (d.kind === 'finale') s += t(' Juleaften.', ' Christmas Eve.');
  s += ` ${stateLabel(st)}`;
  if (st === 'locked') { const left = rel(Date.parse(d.unlocks_at) - now()); s += t(`, åbner om ${left}`, `, opens in ${left}`); }
  if (isTogether(d)) s += t(', åbnet af jer begge', ', opened by you both');
  return `${s}.`;
}

function tileEl(d, today) {
  const st = tileState(d), together = isTogether(d), n = d.door_no;
  const replied = !!(d.content && d.content.replies && d.content.replies.length);
  const face = d.kind === 'finale'
    ? [h('span', { class: 'door__corner' }, '24'), icon('i-heart', 'door__heart')]
    : n === 0 ? [icon('i-star', 'door__star')] : [h('span', { class: 'door__num' }, String(n))];
  const glyph = st === 'locked' ? icon('i-lock', 'door__glyph')
    : st === 'soon' ? icon('i-pencil', 'door__glyph')
    : st === 'ready' && d.kind !== 'finale' ? icon('i-bow', 'door__bow') : null;
  const sub = d.kind === 'sunday' ? h('span', { class: 'door__sub' }, n === 0 ? t('29/11 · 1. s.', 'Nov 29 · Adv. 1') : t(`${d.advent_sunday}. s. i advent`, `Advent ${d.advent_sunday}`)) : null;
  const cls = `door door--${st} door--${d.kind}${together ? ' door--together' : ''}${today ? ' door--today' : ''}`;
  return h('button', {
    type: 'button', class: cls, 'data-n': n, 'data-state': st, 'data-kind': d.kind,
    'data-today': today ? t('I dag', 'Today') : null, 'data-together': together ? '' : null,
    'aria-label': doorAria(d, today), 'aria-disabled': st === 'locked' ? 'true' : null,
    'data-sig': `${st}|${d.kind}|${together}|${today}|${replied}`,
  },
    h('span', { class: 'door__inside', 'aria-hidden': 'true' }, together ? '✦' : replied ? '♥' : ''),
    h('span', { class: 'door__panel', 'aria-hidden': 'true' }, face, glyph, sub));
}

// Re-render tiles in place; only tiles whose state changed are replaced.
function renderGrid() {
  const grid = $('#grid');
  if (grid.children.length !== cal.doors.length || grid.querySelector('.skeleton')) {
    grid.replaceChildren(...cal.doors.map(() => h('li')));
  }
  const td = todayDoor();
  cal.doors.forEach((d, i) => {
    const li = grid.children[i];
    const today = !!td && td.door_no === d.door_no;
    const cur = li.firstElementChild;
    const fresh = tileEl(d, today);
    if (cur && cur.dataset.sig === fresh.dataset.sig) {
      cur.setAttribute('aria-label', fresh.getAttribute('aria-label')); // countdown text moves on
      return;
    }
    const hadFocus = cur && document.activeElement === cur;
    if (cur && cur.dataset.state === 'locked' && fresh.dataset.state === 'ready' && !isReduced() && document.visibilityState === 'visible') fresh.classList.add('is-pop');
    li.replaceChildren(fresh);
    if (hadFocus) fresh.focus();
  });
}

// ---------------------------------------------------------------- hero (+ kalenderlys)

// Days burned since Advent Sunday (Nov 29, 00:00 local): 0 on Nov 29 -> 26 at the end of Christmas Eve.
const BURN_START = Date.UTC(2026, 10, 29), BURN_DAYS = 26;
function burnedDays(t, tz) {
  const [y, m, d] = ymdIn(t, tz).split('-').map(Number);
  const days = (Date.UTC(y, m - 1, d) - BURN_START) / 86400000 + hmIn(t, tz) / 24;
  return Math.max(0, Math.min(BURN_DAYS, days));
}
const countdownTo = (iso) => h('span', { 'data-countdown': iso }, rel(Date.parse(iso) - now()));

function renderHero() {
  const { me, partner } = ctx, nowMs = now();
  $('#greet').textContent = `${hello(nowMs, me.tz)}, ${me.name}`;

  const doors = cal.doors, td = todayDoor(), next = doors.find((d) => !d.unlocked);
  const missed = doors.filter((d) => tileState(d) === 'ready' && d !== td).length;
  let micro = t('I dag', 'Today'), title, text, cta = null;
  const subs = [];
  if (!doors[0].unlocked) {
    title = t('Snart…', 'Soon…');
    text = t('Kalenderen åbner søndag d. 29. november', 'The calendar opens Sunday, November 29');
    subs.push([t('Om ', 'In '), countdownTo(next.unlocks_at)]);
  } else if (td) {
    const st = tileState(td), n = td.door_no;
    title = td.kind === 'sunday' ? t(`${td.advent_sunday}. søndag i advent`, `${ordEn(td.advent_sunday)} Sunday of Advent`) : td.kind === 'finale' ? t('Juleaften', 'Christmas Eve') : dayMonth(td.unlock_date);
    if (st === 'ready') {
      text = td.kind === 'finale' ? t('Den sidste låge venter ♥', 'The last door is waiting ♥')
        : td.kind === 'sunday' && td.partner_opened_at
          ? t(`${partner.name} har åbnet sin — åbn din, så tænder I lyset sammen ✦`, `${partner.name} has opened theirs — open yours to light the candle together ✦`)
          : t('Dagens låge venter på dig ♥', 'Today’s door is waiting for you ♥');
      cta = h('button', { class: 'btn btn--primary', type: 'button', onclick: () => onDoor(n, null) },
        n === 0 ? t('Åbn søndagens låge', 'Open Sunday’s door') : t(`Åbn låge ${n}`, `Open door ${n}`));
    } else if (st === 'opened') {
      text = t('Dagens låge er åbnet.', 'Today’s door is open.');
      subs.push(next ? [t('Næste låge om ', 'Next door in '), countdownTo(next.unlocks_at)] : [t('Det var den sidste ♥', 'That was the last one ♥')]);
      cta = h('button', { class: 'btn btn--ghost btn--small', type: 'button', onclick: () => onDoor(n, null) }, t('Læs igen', 'Read again'));
    } else {
      text = t('Dagens låge bliver stadig pakket ind…', 'Today’s door is still being wrapped…');
      subs.push([t(`${partner.name} er i gang med den.`, `${partner.name} is working on it.`)]);
    }
  } else if (next) {
    title = dayMonth(ymdIn(nowMs, me.tz));
    text = t('Ingen låge i dag.', 'No door today.');
    subs.push([t('Næste låge om ', 'Next door in '), countdownTo(next.unlocks_at)]);
  } else {
    micro = t('Jul', 'Christmas');
    title = t('Glædelig jul ♥', 'Merry Christmas ♥');
    const left = doors.filter((d) => tileState(d) !== 'opened').length;
    text = left
      ? t(`${left} låge${left > 1 ? 'r' : ''} venter stadig på dig.`, `${left} ${left > 1 ? 'doors are' : 'door is'} still waiting for you.`)
      : t('Alle 25 låger er åbnet.', 'All 25 doors are open.');
  }
  if (missed && doors[0].unlocked) {
    subs.push(t(`Du har ${missed} ${missed > 1 ? 'uåbnede' : 'uåbnet'} låge${missed > 1 ? 'r' : ''}`, `You have ${missed} unopened door${missed > 1 ? 's' : ''}`));
  }
  const [, mm, dd] = ymdIn(nowMs, me.tz).split('-').map(Number);
  $('#hero').replaceChildren(
    kalenderlys(burnedDays(nowMs, me.tz), mm === 12 && dd <= 24 ? dd : null),
    h('div', {},
      h('span', { class: 'micro' }, micro),
      h('h2', {}, title),
      h('p', { class: 'hero__text' }, text),
      cta,
      subs.map((s) => h('p', { class: 'hero__sub' }, s))));
}

// ---------------------------------------------------------------- adventskrans

function kransData() {
  return [0, 6, 13, 20].map((n, i) => {
    const d = cal.doors[n];
    const lit = !!d.opened_at, together = isTogether(d), date = kransDates()[i];
    const state = together ? t('Tændt af jer begge.', 'Lit by you both.') : lit ? t('Tændt.', 'Lit.') : d.unlocked ? t('Klar.', 'Ready.') : t('Ikke endnu.', 'Not yet.');
    return {
      n, adv: i + 1, lit, together, label: date,
      aria: t(`${i + 1}. søndag i advent, ${date}. ${state}`, `${ordEn(i + 1)} Sunday of Advent, ${date}. ${state}`),
    };
  });
}
function renderKrans() {
  const c = kransData(), k = c.filter((x) => x.lit).length;
  $('#krans').replaceChildren(krans(c), h('p', { class: 'krans__cap' }, t(`${k} af 4 lys tændt`, `${k} of 4 candles lit`)));
}

// ---------------------------------------------------------------- door interactions

function onDoor(n, el) {
  const d = doorByNo(n);
  if (!d) return;
  const st = tileState(d), partner = ctx.partner;
  if (st === 'locked') {
    if (el && !isReduced()) { el.classList.remove('is-shaking'); void el.offsetWidth; el.classList.add('is-shaking'); }
    const ua = Date.parse(d.unlocks_at), left = rel(ua - now());
    showToast(t(`Ikke endnu! ${n === 0 ? 'Prologen' : `Låge ${n}`} åbner ${fmtWeekday(ua, ctx.me.tz)} kl. 00.00 — om ${left}.`, `Not yet! ${n === 0 ? 'The prologue' : `Door ${n}`} opens ${fmtWeekday(ua, ctx.me.tz)} at midnight — in ${left}.`));
    return;
  }
  if (st === 'soon') {
    showToast(t(`${partner.name} pakker stadig låge ${n} ind. Kig igen lidt senere ♥`, `${partner.name} is still wrapping door ${n}. Check back a little later ♥`));
    return;
  }
  if (st === 'opened') {
    if (d.content) showLetter(metaOf(d), d.content, {});
    else refresh();
    return;
  }
  showStage(metaOf(d));
}

function showStage(meta) {
  const n = meta.door_no;
  openSheet(stageTitle(meta), meta.kind === 'finale' ? 'night' : '');
  let face = [h('span', { class: 'stage__num' }, String(n))];
  if (meta.kind === 'finale') face = [icon('i-heart', 'stage__heart'), h('span', { class: 'stage__label' }, t('Juleaften', 'Christmas Eve'))];
  else if (n === 0) face = [icon('i-star', 'stage__star'), h('span', { class: 'stage__label' }, t('1. søndag i advent', '1st Sunday of Advent'))];
  else if (meta.kind === 'sunday') face.push(h('span', { class: 'stage__label' }, t(`${meta.advent_sunday}. søndag i advent`, `${ordEn(meta.advent_sunday)} Sunday of Advent`)));
  const sparks = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2, r = 70 + Math.random() * 60;
    return h('span', { class: 'spark', style: `--dx:${(Math.cos(a) * r).toFixed(0)}px;--dy:${(Math.sin(a) * r).toFixed(0)}px` });
  });
  const msg = h('p', { class: 'stage__msg', role: 'status' });
  const door = h('button', { class: 'stage__door', type: 'button', 'aria-label': t(`Åbn ${n === 0 ? 'prologen' : `låge ${n}`}`, `Open ${n === 0 ? 'the prologue' : `door ${n}`}`) },
    face, h('span', { class: 'stage__knob', 'aria-hidden': 'true' }));
  const stage = h('div', { class: 'stage', 'data-kind': meta.kind },
    h('div', { class: 'stage__frame' }, h('div', { class: 'stage__inside' }, h('div', { class: 'sparkles' }, sparks)), door),
    h('p', { class: 'stage__hint' }, t('Tryk på lågen for at åbne den', 'Tap the door to open it')),
    msg);
  sheetBody().replaceChildren(stage);
  door.focus();

  door.addEventListener('click', async () => {
    if (stageBusy) return;
    stageBusy = true;
    msg.replaceChildren();
    const reduce = isReduced();
    stage.classList.add(reduce ? 'is-fading' : 'is-opening'); // optimistic: swing in parallel with jul_open
    navigator.vibrate?.(12);
    const [res] = await Promise.allSettled([api.open(n), sleep(reduce ? 200 : 640)]);
    if (res.status === 'rejected') {
      stage.classList.remove('is-opening', 'is-fading');
      msg.textContent = errText(res.reason);
      stageBusy = false;
      if (codeOf(res.reason) === 'network' || codeOf(res.reason) === 'unauthorized') handleError(res.reason);
      refresh();
      return;
    }
    const content = res.value;
    const d = doorByNo(n);
    const openedAt = content.opened_at || new Date(now()).toISOString(); // test-clock sessions return null
    if (d) {
      d.content = content;
      d.opened_at = openedAt;
      d.ready = true;
    }
    if (!content.opened_at) localOpened.set(n, { opened_at: openedAt, content });
    showLetter({ ...meta, ...(d ? metaOf(d) : {}), opened_at: openedAt }, content, { rise: !reduce, justOpened: true });
    stageBusy = false;
    refresh();
  });
}

function showLetter(meta, c, opts) {
  const { el, replies, composer } = buildLetter(meta, c, {
    viewer: ctx.me,
    signer: ctx.partner,
    km: kmText(ctx.me, ctx.partner),
    krans: meta.kind === 'sunday' ? kransData().map((k) => (k.n === meta.door_no ? { ...k, lit: true, together: !!meta.partner_opened_at } : k)) : null,
    ...opts,
  });
  openSheet(stageTitle(meta), meta.kind === 'finale' ? 'night' : '');
  sheetBody().replaceChildren(el);
  if (meta.kind === 'finale' && !isReduced()) snow();
  renderReplies(replies, c.replies, t('Dine svar', 'Your replies'));
  renderComposer(composer, replies, meta, c);
  $('[data-act="close-sheet"]', $('#sheet')).focus({ preventScroll: true });
}

// ---------------------------------------------------------------- reply composer

function renderComposer(box, repliesBox, meta, c) {
  if (!box) return;
  const n = meta.door_no, partner = ctx.partner.name;
  const hasHeart = (c.replies || []).some((r) => r.kind === 'heart');
  const msg = h('p', { class: 'composer__msg', role: 'status' });

  const heart = h('button', {
    class: 'heart-btn', type: 'button', 'aria-pressed': String(hasHeart), 'aria-disabled': hasHeart ? 'true' : null,
    'aria-label': hasHeart ? t('Hjerte sendt', 'Heart sent') : t('Send et hjerte', 'Send a heart'),
  }, svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' },
    svg('path', { d: 'M12 20.5l-1.4-1.3C5.4 14.5 2 11.4 2 7.6 2 4.5 4.4 2 7.5 2c1.7 0 3.4.8 4.5 2.1C13.1 2.8 14.8 2 16.5 2 19.6 2 22 4.5 22 7.6c0 3.8-3.4 6.9-8.6 11.6L12 20.5z' })));
  const textForm = h('form', { class: 'composer__text', hidden: true });
  const photoPane = h('div', { class: 'composer__photo', hidden: true });
  const photoInput = h('input', { class: 'visually-hidden', type: 'file', accept: 'image/*' });
  const textarea = h('textarea', { id: 'reply-text', class: 'input', rows: '3', maxlength: '2000', lang: 'en', placeholder: t(`Et par ord til ${partner}…`, `A few words for ${partner}…`) });
  textForm.append(
    h('label', { class: 'visually-hidden', for: 'reply-text' }, t(`Svar til ${partner}`, `Reply to ${partner}`)),
    textarea,
    h('div', { class: 'composer__send' },
      h('button', { class: 'btn btn--ghost btn--small', type: 'button', onclick: () => { textForm.hidden = true; } }, t('Fortryd', 'Cancel')),
      h('button', { class: 'btn btn--primary btn--small', type: 'submit' }, t('Send', 'Send'))));

  const send = async (kind, body, path) => {
    msg.replaceChildren();
    try {
      const content = await api.reply(n, kind, body, path);
      c.replies = content.replies;
      const d = doorByNo(n);
      if (d) d.content = { ...(d.content || {}), ...content };
      renderReplies(repliesBox, c.replies, t('Dine svar', 'Your replies'));
      renderComposer(box, repliesBox, meta, c);
      refresh();
    } catch (e) {
      msg.textContent = errText(e);
      if (codeOf(e) === 'unauthorized') handleError(e);
    }
  };

  heart.addEventListener('click', () => {
    if (hasHeart) return; // one heart per door (there is no delete RPC)
    heart.setAttribute('aria-pressed', 'true');
    if (!isReduced()) heart.classList.add('is-pop');
    setTimeout(() => send('heart', null, null), isReduced() ? 0 : 380);
  });
  textForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const v = textarea.value.trim();
    if (v) send('text', v, null);
  });
  photoInput.addEventListener('change', async () => {
    const file = photoInput.files && photoInput.files[0];
    if (!file) return;
    msg.textContent = t('Gør billedet klar…', 'Getting the photo ready…');
    try {
      const path = await pickResizeUpload(file); // resize + upload; the preview below is the confirm step
      msg.replaceChildren();
      const cap = h('input', { id: 'photo-cap', class: 'input', maxlength: '2000', placeholder: t('Billedtekst (valgfri)', 'Caption (optional)') });
      const sendBtn = h('button', { class: 'btn btn--primary btn--small', type: 'button' }, t('Send billede', 'Send photo'));
      sendBtn.addEventListener('click', async () => {
        sendBtn.disabled = true;
        sendBtn.textContent = t('Sender…', 'Sending…');
        await send('photo', cap.value.trim() || null, path);
        if (sendBtn.isConnected) { sendBtn.disabled = false; sendBtn.textContent = t('Send billede', 'Send photo'); }
      });
      photoPane.hidden = false;
      photoPane.replaceChildren(
        h('figure', { class: 'polaroid' }, h('img', { src: photoUrl(path), alt: t('Valgt billede', 'Selected photo') })),
        h('label', { class: 'visually-hidden', for: 'photo-cap' }, t('Billedtekst', 'Caption')),
        cap,
        h('div', { class: 'composer__send' },
          h('button', { class: 'btn btn--ghost btn--small', type: 'button', onclick: () => { photoPane.hidden = true; photoPane.replaceChildren(); } }, t('Fortryd', 'Cancel')),
          sendBtn));
    } catch (e) {
      msg.textContent = errText(e);
    } finally {
      photoInput.value = '';
    }
  });

  box.replaceChildren(
    h('div', { class: 'composer__row' }, heart, h('span', { class: 'heart-label' }, hasHeart ? t('Hjerte sendt', 'Heart sent') : t('Send et hjerte', 'Send a heart'))),
    h('div', { class: 'composer__actions' },
      h('button', { class: 'btn btn--ghost btn--small', type: 'button', onclick: () => { textForm.hidden = false; textarea.focus(); } }, t('Skriv tilbage', 'Write back')),
      h('label', { class: 'btn btn--ghost btn--small' }, t('📷 Send et billede', '📷 Send a photo'), photoInput)),
    textForm, photoPane, msg);
}
