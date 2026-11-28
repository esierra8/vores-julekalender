// The calendar page: hero, adventskrans, door grid, door stage (swing) and letter view, replies.
// Ported from design/prototype.html (docs/ui-ux-design.md §12) onto the real api.* calls.
import { api, photoUrl } from './api.js';
import { ensureSignedIn, signOut } from './auth.js?v=2';
import { h, $, setServerNow, now, sleep } from './util.js';
import { pickResizeUpload } from './photo.js';
import {
  PRON, fmtWeekday, ymdIn, hmIn, dayMonth, rel, kmText, hello, HELLO_EN,
  gloss, bi, isReduced, applyWho, toggleGloss, glossIsOn, setBanner, showToast, hideToast,
  handleError, errNodes, codeOf,
} from './format.js?v=2';
import { renderClocks, tickClocks } from './header.js?v=2';
import { svg, icon, kalenderlys, krans, KRANS_DATES } from './motifs.js?v=2';
import { initSheet, openSheet, sheetBody, stageTitle, buildLetter, renderReplies, snow } from './letter.js?v=2';

let ctx = null;          // jul_me(): {me, partner, test_clock}
let cal = null;          // jul_calendar()
let stageBusy = false;   // a door-open animation / jul_open is in flight: skip refreshes
let pollTimer = null;
let unlockTimer = null;
let backoff = 60e3;
let ticks = 0;
const localOpened = new Map(); // test-clock sessions are dry-run: remember doors opened in this tab

const STATE_DA = { locked: 'Låst', soon: 'Kommer snart', ready: 'Klar til at åbne', opened: 'Åbnet' };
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
    h('p', {}, ...errNodes(e)),
    h('button', { class: 'btn btn--primary', type: 'button', onclick: () => location.reload() }, ...bi('Prøv igen', 'Try again'))));
}

// ---------------------------------------------------------------- chrome (nav, menu, global events)

function renderChrome() {
  const pr = PRON[ctx.partner.id];
  const link = $('#nav-write');
  link.replaceChildren(h('span', {}, '✎ Skriv', h('span', { class: 'wide-only' }, ` til ${pr.obj}`)), gloss(`Write for ${pr.en}`));
  link.setAttribute('aria-label', `Skriv til ${pr.obj}`);
  syncMenu();
}
function syncMenu() {
  const s = $('[data-menu-state="gloss"]');
  if (s) s.textContent = glossIsOn() ? 'til' : 'fra';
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
    if (m.dataset.menu === 'gloss') { toggleGloss(); syncMenu(); }
    if (m.dataset.menu === 'signout') signOut();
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
  let s = `${today ? 'I dag. ' : ''}${d.door_no === 0 ? 'Prolog' : `Låge ${d.door_no}`}, ${dayMonth(d.unlock_date)}.`;
  if (d.kind === 'sunday') s += ` ${d.advent_sunday}. søndag i advent.`;
  if (d.kind === 'finale') s += ' Juleaften.';
  s += ` ${STATE_DA[st]}`;
  if (st === 'locked') s += `, åbner om ${rel(Date.parse(d.unlocks_at) - now())}`;
  if (isTogether(d)) s += ', åbnet af jer begge';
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
  const sub = d.kind === 'sunday' ? h('span', { class: 'door__sub' }, n === 0 ? '29/11 · 1. s.' : `${d.advent_sunday}. s. i advent`) : null;
  const cls = `door door--${st} door--${d.kind}${together ? ' door--together' : ''}${today ? ' door--today' : ''}`;
  return h('button', {
    type: 'button', class: cls, 'data-n': n, 'data-state': st, 'data-kind': d.kind,
    'data-today': today ? '' : null, 'data-together': together ? '' : null,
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

function burnedDays(t, tz) {
  const [y, m, d] = ymdIn(t, tz).split('-').map(Number);
  if (y < 2026 || (y === 2026 && m < 12)) return 0;
  if (y > 2026 || d > 24) return 24;
  return Math.min(24, d - 1 + hmIn(t, tz) / 24);
}
const countdownTo = (iso) => h('span', { 'data-countdown': iso }, rel(Date.parse(iso) - now()));

function renderHero() {
  const { me, partner } = ctx, t = now();
  const hi = hello(t, me.tz);
  $('#greet').replaceChildren(`${hi}, ${me.name}`, gloss(HELLO_EN[hi]));

  const doors = cal.doors, td = todayDoor(), next = doors.find((d) => !d.unlocked);
  const missed = doors.filter((d) => tileState(d) === 'ready' && d !== td).length;
  let micro = 'I dag', title, text, cta = null;
  const subs = [];
  if (!doors[0].unlocked) {
    title = 'Snart…';
    text = bi('Kalenderen åbner søndag d. 29. november', 'The calendar opens Sunday 29 November');
    subs.push(['Om ', countdownTo(next.unlocks_at)]);
  } else if (td) {
    const st = tileState(td), n = td.door_no;
    title = td.kind === 'sunday' ? `${td.advent_sunday}. søndag i advent` : td.kind === 'finale' ? 'Juleaften' : dayMonth(td.unlock_date);
    if (st === 'ready') {
      text = td.kind === 'finale' ? bi('Den sidste låge venter ♥', 'The last door is waiting')
        : td.kind === 'sunday' && td.partner_opened_at
          ? bi(`${partner.name} har åbnet sin — åbn din, så tænder I lyset sammen ✦`, `${partner.name} has opened theirs — open yours to light the candle together`)
          : bi('Dagens låge venter på dig ♥', 'Today’s door is waiting for you');
      cta = h('button', { class: 'btn btn--primary', type: 'button', onclick: () => onDoor(n, null) },
        ...(n === 0 ? bi('Åbn søndagens låge', 'Open Sunday’s door') : bi(`Åbn låge ${n}`, `Open door ${n}`)));
    } else if (st === 'opened') {
      text = bi('Dagens låge er åbnet.', 'Today’s door is open.');
      subs.push(next ? ['Næste låge om ', countdownTo(next.unlocks_at)] : ['Det var den sidste ♥']);
      cta = h('button', { class: 'btn btn--ghost btn--small', type: 'button', onclick: () => onDoor(n, null) }, ...bi('Læs igen', 'Read again'));
    } else {
      text = bi('Dagens låge bliver stadig pakket ind…', 'Today’s door is still being wrapped…');
      subs.push([`${partner.name} er i gang med den.`]);
    }
  } else if (next) {
    title = dayMonth(ymdIn(t, me.tz));
    text = bi('Ingen låge i dag.', 'No door today.');
    subs.push(['Næste låge om ', countdownTo(next.unlocks_at)]);
  } else {
    micro = 'Jul';
    title = 'Glædelig jul ♥';
    const left = doors.filter((d) => tileState(d) !== 'opened').length;
    text = left ? [`${left} låge${left > 1 ? 'r' : ''} venter stadig på dig.`] : bi('Alle 25 låger er åbnet.', 'All 25 doors are open.');
  }
  if (missed && doors[0].unlocked) {
    subs.push(bi(`Du har ${missed} uåbnet${missed > 1 ? 'e' : ''} låge${missed > 1 ? 'r' : ''}`, `You have ${missed} unopened door${missed > 1 ? 's' : ''}`));
  }
  const [, mm, dd] = ymdIn(t, me.tz).split('-').map(Number);
  $('#hero').replaceChildren(
    kalenderlys(burnedDays(t, me.tz), mm === 12 && dd <= 24 ? dd : null),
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
    const lit = !!d.opened_at, together = isTogether(d);
    return {
      n, adv: i + 1, lit, together, label: KRANS_DATES[i],
      aria: `${i + 1}. søndag i advent, ${KRANS_DATES[i]}. ${together ? 'Tændt af jer begge.' : lit ? 'Tændt.' : d.unlocked ? 'Klar.' : 'Ikke endnu.'}`,
    };
  });
}
function renderKrans() {
  const c = kransData(), k = c.filter((x) => x.lit).length;
  $('#krans').replaceChildren(krans(c), h('p', { class: 'krans__cap' }, ...bi(`${k} af 4 lys tændt`, `${k} of 4 candles lit`)));
}

// ---------------------------------------------------------------- door interactions

function onDoor(n, el) {
  const d = doorByNo(n);
  if (!d) return;
  const st = tileState(d), partner = ctx.partner;
  if (st === 'locked') {
    if (el && !isReduced()) { el.classList.remove('is-shaking'); void el.offsetWidth; el.classList.add('is-shaking'); }
    const ua = Date.parse(d.unlocks_at), left = rel(ua - now());
    showToast([`Ikke endnu! ${n === 0 ? 'Prologen' : `Låge ${n}`} åbner ${fmtWeekday(ua, ctx.me.tz)} kl. 00.00 — om ${left}.`, gloss(`Not yet! Opens at midnight — in ${left}.`)]);
    return;
  }
  if (st === 'soon') {
    showToast([`${partner.name} pakker stadig låge ${n} ind. Kig igen lidt senere ♥`, gloss(`${partner.name} is still wrapping door ${n}.`)]);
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
  if (meta.kind === 'finale') face = [icon('i-heart', 'stage__heart'), h('span', { class: 'stage__label' }, 'Juleaften')];
  else if (n === 0) face = [icon('i-star', 'stage__star'), h('span', { class: 'stage__label' }, '1. søndag i advent')];
  else if (meta.kind === 'sunday') face.push(h('span', { class: 'stage__label' }, `${meta.advent_sunday}. søndag i advent`));
  const sparks = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2, r = 70 + Math.random() * 60;
    return h('span', { class: 'spark', style: `--dx:${(Math.cos(a) * r).toFixed(0)}px;--dy:${(Math.sin(a) * r).toFixed(0)}px` });
  });
  const msg = h('p', { class: 'stage__msg', role: 'status' });
  const door = h('button', { class: 'stage__door', type: 'button', 'aria-label': `Åbn ${n === 0 ? 'prologen' : `låge ${n}`}` },
    face, h('span', { class: 'stage__knob', 'aria-hidden': 'true' }));
  const stage = h('div', { class: 'stage', 'data-kind': meta.kind },
    h('div', { class: 'stage__frame' }, h('div', { class: 'stage__inside' }, h('div', { class: 'sparkles' }, sparks)), door),
    h('p', { class: 'stage__hint' }, ...bi('Tryk på lågen for at åbne den', 'Tap the door to open it')),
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
      msg.replaceChildren(...errNodes(res.reason));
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
  renderReplies(replies, c.replies, 'Dine svar');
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
    'aria-label': hasHeart ? 'Hjerte sendt' : 'Send et hjerte',
  }, svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' },
    svg('path', { d: 'M12 20.5l-1.4-1.3C5.4 14.5 2 11.4 2 7.6 2 4.5 4.4 2 7.5 2c1.7 0 3.4.8 4.5 2.1C13.1 2.8 14.8 2 16.5 2 19.6 2 22 4.5 22 7.6c0 3.8-3.4 6.9-8.6 11.6L12 20.5z' })));
  const textForm = h('form', { class: 'composer__text', hidden: true });
  const photoPane = h('div', { class: 'composer__photo', hidden: true });
  const photoInput = h('input', { class: 'visually-hidden', type: 'file', accept: 'image/*' });
  const textarea = h('textarea', { id: 'reply-text', class: 'input', rows: '3', maxlength: '2000', lang: 'en', placeholder: `Et par ord til ${partner}…` });
  textForm.append(
    h('label', { class: 'visually-hidden', for: 'reply-text' }, `Svar til ${partner}`),
    textarea,
    h('div', { class: 'composer__send' },
      h('button', { class: 'btn btn--ghost btn--small', type: 'button', onclick: () => { textForm.hidden = true; } }, 'Fortryd'),
      h('button', { class: 'btn btn--primary btn--small', type: 'submit' }, 'Send')));

  const send = async (kind, body, path) => {
    msg.replaceChildren();
    try {
      const content = await api.reply(n, kind, body, path);
      c.replies = content.replies;
      const d = doorByNo(n);
      if (d) d.content = { ...(d.content || {}), ...content };
      renderReplies(repliesBox, c.replies, 'Dine svar');
      renderComposer(box, repliesBox, meta, c);
      refresh();
    } catch (e) {
      msg.replaceChildren(...errNodes(e));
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
    msg.textContent = 'Gør billedet klar…';
    try {
      const path = await pickResizeUpload(file); // resize + upload; the preview below is the confirm step
      msg.replaceChildren();
      const cap = h('input', { id: 'photo-cap', class: 'input', maxlength: '2000', placeholder: 'Billedtekst (valgfri)' });
      const sendBtn = h('button', { class: 'btn btn--primary btn--small', type: 'button' }, 'Send billede');
      sendBtn.addEventListener('click', async () => {
        sendBtn.disabled = true;
        sendBtn.textContent = 'Sender…';
        await send('photo', cap.value.trim() || null, path);
        if (sendBtn.isConnected) { sendBtn.disabled = false; sendBtn.textContent = 'Send billede'; }
      });
      photoPane.hidden = false;
      photoPane.replaceChildren(
        h('figure', { class: 'polaroid' }, h('img', { src: photoUrl(path), alt: 'Valgt billede' })),
        h('label', { class: 'visually-hidden', for: 'photo-cap' }, 'Billedtekst'),
        cap,
        h('div', { class: 'composer__send' },
          h('button', { class: 'btn btn--ghost btn--small', type: 'button', onclick: () => { photoPane.hidden = true; photoPane.replaceChildren(); } }, 'Fortryd'),
          sendBtn));
    } catch (e) {
      msg.replaceChildren(...errNodes(e));
    } finally {
      photoInput.value = '';
    }
  });

  box.replaceChildren(
    h('div', { class: 'composer__row' }, heart, h('span', { class: 'heart-label' }, ...(hasHeart ? bi('Hjerte sendt', 'Heart sent') : bi('Send et hjerte', 'Send a heart')))),
    h('div', { class: 'composer__actions' },
      h('button', { class: 'btn btn--ghost btn--small', type: 'button', onclick: () => { textForm.hidden = false; textarea.focus(); } }, ...bi('Skriv tilbage', 'Write back')),
      h('label', { class: 'btn btn--ghost btn--small' }, ...bi('📷 Send et billede', 'Send a photo'), photoInput)),
    textForm, photoPane, msg);
}
