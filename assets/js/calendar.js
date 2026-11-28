// The calendar page: door grid, unlock timing, open animation, door view, replies.
import { api, errorText, photoUrl } from './api.js';
import { ensureSignedIn, signOut } from './auth.js';
import { h, $, setServerNow, now, doorTitle, doorDate, doorEnglish, countdown, toast, reducedMotion, sleep } from './util.js';
import { renderClocks, renderDistance, renderKrans, renderKalenderlys } from './header.js';
import { pickResizeUpload } from './photo.js';

let who = null;      // jul_me()
let cal = null;      // jul_calendar()
let opening = false; // an open animation is in flight
let unlockTimer = null;

const STATE_LABEL = { locked: 'låst', soon: 'kommer snart', ready: 'klar til at åbne', opened: 'åbnet' };
const WEEKDAY = new Intl.DateTimeFormat('da-DK', { weekday: 'short', timeZone: 'UTC' });

main();

async function main() {
  try {
    who = await ensureSignedIn();
  } catch (e) {
    $('#next-unlock').textContent = errorText(e);
    return;
  }
  $('#test-banner').hidden = !who.test_clock;
  $('#hello').textContent = `Hej ${who.me.name} ♥`;
  const write = $('#write-link');
  write.textContent = `Skriv til ${who.partner.name}`;
  $('#sign-out').addEventListener('click', signOut);

  renderClocks($('#clocks'), who.me, who.partner);
  renderDistance($('#distance'), who.me, who.partner);

  const modal = $('#door-modal');
  modal.addEventListener('click', (ev) => { if (ev.target === modal) modal.close(); });

  await refresh();
  setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 60_000);
  setInterval(updateNextUnlock, 30_000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
}

// ---------------------------------------------------------------- data

async function refresh() {
  if (opening) return;
  let data;
  try {
    data = await api.calendar();
  } catch (e) {
    if (e.code === 'unauthorized') { location.reload(); return; }
    toast(errorText(e));
    return;
  }
  cal = data;
  setServerNow(cal.server_now);
  renderGrid();
  renderCandles();
  updateNextUnlock();
  scheduleUnlock();
}

const doorByNo = (n) => cal.doors.find((d) => d.door_no === n);
const isGiftDay = (d) => d.kind === 'sunday' || d.kind === 'finale';

function stateOf(d) {
  if (!d.unlocked) return 'locked';
  if (d.opened_at) return 'opened';
  if (!d.ready) return 'soon';
  return 'ready';
}

// Doors unlock at the recipient's midnight; refresh just after the next one.
function scheduleUnlock() {
  clearTimeout(unlockTimer);
  const next = cal.doors.find((d) => !d.unlocked);
  if (!next) return;
  const ms = Date.parse(next.unlocks_at) - now() + 1500;
  if (ms < 2 ** 31 - 1) unlockTimer = setTimeout(refresh, Math.max(ms, 1000));
}

// ---------------------------------------------------------------- header bits

function renderCandles() {
  const lit = cal.doors.filter((d) => d.kind === 'sunday' && d.unlocked).length;
  renderKrans($('#krans'), lit);
  const today = cal.doors.filter((d) => d.unlocked && d.door_no > 0).reduce((m, d) => Math.max(m, d.door_no), 0);
  renderKalenderlys($('#lys'), today);
}

function updateNextUnlock() {
  if (!cal) return;
  const el = $('#next-unlock');
  const next = cal.doors.find((d) => !d.unlocked);
  const waiting = cal.doors.filter((d) => stateOf(d) === 'ready').length;
  const parts = [];
  if (waiting === 1) parts.push('1 låge venter på dig ✨');
  else if (waiting > 1) parts.push(`${waiting} låger venter på dig ✨`);
  if (next) parts.push(`Næste låge (${doorTitle(next)}) åbner om ${countdown(Date.parse(next.unlocks_at) - now())}`);
  else parts.push('Glædelig jul, min skat ♥');
  el.textContent = parts.join(' · ');
}

// ---------------------------------------------------------------- grid

function renderGrid() {
  const grid = $('#grid');
  for (const d of cal.doors) {
    let btn = grid.querySelector(`[data-door="${d.door_no}"]`);
    if (!btn) {
      btn = buildDoor(d);
      grid.append(btn);
    }
    if (!btn.classList.contains('door--opening')) setDoorClasses(btn, d);
  }
}

function buildDoor(d) {
  const num = d.door_no === 0 ? '29' : String(d.door_no);
  const label = d.kind === 'finale' ? 'Juleaften'
    : d.kind === 'sunday' ? `${d.advent_sunday}. advent`
    : WEEKDAY.format(new Date(`${d.unlock_date}T12:00:00Z`)).replace('.', '');
  return h('button', { type: 'button', class: 'door', dataset: { door: d.door_no }, onclick: () => onDoor(d.door_no) },
    h('span', { class: 'door__inside', 'aria-hidden': 'true' }, '♥'),
    h('span', { class: 'door__panel' },
      h('span', { class: 'door__num' }, num),
      h('span', { class: 'door__label' }, label),
      h('span', { class: 'door__lock', 'aria-hidden': 'true' }, '🔒')));
}

function setDoorClasses(btn, d) {
  const st = stateOf(d);
  const together = isGiftDay(d) && d.opened_at && d.partner_opened_at;
  btn.className = [
    'door', `door--${st}`,
    d.kind === 'sunday' && 'door--sunday',
    d.kind === 'finale' && 'door--finale',
    d.door_no === 0 && 'door--prologue',
    together && 'door--together',
  ].filter(Boolean).join(' ');
  const extra = together ? ' — åbnet af jer begge ♥' : '';
  btn.setAttribute('aria-label', `${doorTitle(d)}, ${STATE_LABEL[st]}${extra}`);
}

function shake(btn) {
  btn.classList.remove('door--shake');
  void btn.offsetWidth; // restart the animation
  btn.classList.add('door--shake');
  setTimeout(() => btn.classList.remove('door--shake'), 600);
}

function onDoor(n) {
  const d = doorByNo(n);
  const btn = $(`#grid [data-door="${n}"]`);
  switch (stateOf(d)) {
    case 'locked':
      shake(btn);
      toast(`Ikke endnu ♥ ${doorTitle(d)} åbner om ${countdown(Date.parse(d.unlocks_at) - now())}`);
      break;
    case 'soon':
      shake(btn);
      toast(`Kommer snart — ${who.partner.name} skriver stadig på den 💌`);
      break;
    case 'opened':
      showDoor(d);
      break;
    case 'ready':
      openDoor(d, btn);
      break;
  }
}

async function openDoor(d, btn) {
  if (opening) return;
  opening = true;
  btn.classList.add('door--opening');
  btn.disabled = true;
  const anim = sleep(reducedMotion() ? 0 : 950);
  try {
    const [content] = await Promise.all([api.open(d.door_no), anim]);
    d.content = content;
    // Test-clock sessions are dry-run (opened_at stays null server-side); mark it locally anyway.
    d.opened_at = content.opened_at || new Date(now()).toISOString();
    btn.classList.remove('door--opening');
    setDoorClasses(btn, d);
    showDoor(d, { fresh: true });
  } catch (e) {
    await anim;
    btn.classList.remove('door--opening');
    shake(btn);
    toast(errorText(e));
    if (e.code === 'unauthorized') location.reload();
  } finally {
    btn.disabled = false;
    opening = false;
    updateNextUnlock();
  }
}

// ---------------------------------------------------------------- door view

function showDoor(d, { fresh = false } = {}) {
  const c = d.content;
  if (!c) { refresh(); return; }
  const modal = $('#door-modal');
  const kicker = d.kind === 'finale' ? 'Juleaften · Christmas Eve'
    : d.kind === 'sunday' ? `${d.advent_sunday}. søndag i advent · Gavedag 🎁`
    : `Låge ${d.door_no}`;

  modal.replaceChildren(...[
    h('button', { type: 'button', class: 'modal__close', 'aria-label': 'Luk', onclick: () => modal.close() }, '×'),
    h('p', { class: 'modal__kicker' }, kicker),
    h('h2', { id: 'modal-title', class: 'modal__title' }, doorTitle(d)),
    h('p', { class: 'modal__date' }, `${doorDate(d)} · ${doorEnglish(d)}`),
    h('section', { class: 'section section--note' },
      h('p', { class: 'note' }, c.note || ''),
      h('p', { class: 'note__from' }, `— ${who.partner.name}`)),
    ...giftSections(d, c),
    extraSection(d, c),
    wordSection(c),
    repliesSection(d),
  ].filter(Boolean));
  modal.classList.toggle('door-modal--fresh', fresh);
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}

function giftSections(d, c) {
  if (!isGiftDay(d)) return [];
  const out = [];
  if (c.gift_hint) {
    out.push(h('section', { class: 'section gift' },
      h('h3', { class: 'section__title' }, d.kind === 'finale' ? 'Juleaftens gave' : 'Dagens gave · Today’s gift'),
      h('p', {}, c.gift_hint)));
  }
  if (c.date_idea) {
    out.push(h('section', { class: 'section date-idea' },
      h('h3', { class: 'section__title' }, 'Dagens date-idé · Our date'),
      h('p', {}, c.date_idea)));
  }
  return out;
}

function extraSection(d, c) {
  const kind = c.extra_kind;
  if (kind === 'memory' && (c.photo_path || c.memory_caption)) {
    return h('section', { class: 'section extra extra--memory' },
      h('h3', { class: 'section__title' }, 'Et minde · A memory'),
      c.photo_path && h('img', { src: photoUrl(c.photo_path), alt: c.memory_caption || 'Et minde', loading: 'lazy' }),
      c.memory_caption && h('p', { class: 'extra__caption' }, c.memory_caption));
  }
  if (kind === 'task' && c.task) {
    return h('section', { class: 'section extra extra--task' },
      h('h3', { class: 'section__title' }, 'Dagens lille opgave · Tiny task'),
      h('p', {}, c.task));
  }
  // Tradition is also the fallback for an empty memory/task, and for gift days with no gift text.
  const s = c.seed;
  if (s && s.tradition_title && (kind === 'tradition' || kind === 'memory' || kind === 'task' || !isGiftDay(d) || (!c.gift_hint && !c.date_idea))) {
    return h('section', { class: 'section extra extra--tradition' },
      h('h3', { class: 'section__title' }, 'Dagens tradition'),
      h('p', { class: 'extra__title' }, s.tradition_title),
      s.tradition_body && h('p', {}, s.tradition_body));
  }
  return null;
}

function wordSection(c) {
  const s = c.seed;
  if (!s || !s.word) return null;
  return h('section', { class: 'section word' },
    h('h3', { class: 'section__title' }, 'Dagens ord · Word of the day'),
    h('p', { class: 'word__word' }, s.word),
    s.word_pronunciation && h('p', { class: 'word__say' }, `[${s.word_pronunciation}]`),
    s.word_translation && h('p', { class: 'word__means' }, s.word_translation));
}

// ---------------------------------------------------------------- replies

function repliesSection(d) {
  const sec = h('section', { class: 'section replies-wrap' });
  renderReplies(sec, d);
  return sec;
}

function renderReplies(sec, d) {
  const replies = d.content.replies || [];
  const list = h('ul', { class: 'replies' },
    replies.map((r) => h('li', { class: `reply reply--${r.kind}` },
      r.kind === 'heart' ? '♥'
        : r.kind === 'photo' ? h('img', { src: photoUrl(r.photo_path), alt: 'Dit billede', loading: 'lazy' })
        : r.body)));

  const text = h('textarea', { class: 'field__input', rows: '2', maxlength: '2000', placeholder: `Skriv et svar til ${who.partner.name}…` });
  const file = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden' });
  const composer = h('div', { class: 'reply-composer' },
    h('button', { type: 'button', class: 'btn btn--ghost reply-heart', onclick: () => send('heart') }, '♥ Send et hjerte'),
    h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Svar'), text),
    h('div', { class: 'reply-composer__row' },
      h('label', { class: 'btn btn--ghost photo-pick' }, '📷 Billede', file),
      h('button', { type: 'button', class: 'btn btn--primary', onclick: () => text.value.trim() && send('text', text.value) }, 'Send')));

  file.addEventListener('change', async () => {
    const f = file.files && file.files[0];
    if (!f) return;
    composer.classList.add('is-busy');
    try {
      const path = await pickResizeUpload(f);
      await send('photo', null, path);
    } catch (e) {
      toast(errorText(e));
    } finally {
      composer.classList.remove('is-busy');
      file.value = '';
    }
  });

  async function send(kind, body = null, photoPath = null) {
    try {
      d.content = await api.reply(d.door_no, kind, body, photoPath);
      toast(kind === 'heart' ? 'Hjerte sendt ♥' : 'Sendt ♥');
      if (kind === 'heart') floatHeart();
      renderReplies(sec, d);
    } catch (e) {
      toast(errorText(e));
      if (e.code === 'unauthorized') location.reload();
    }
  }

  sec.replaceChildren(...[
    h('h3', { class: 'section__title' }, `Dit svar til ${who.partner.name}`),
    replies.length ? list : null,
    composer,
  ].filter(Boolean));
}

function floatHeart() {
  if (reducedMotion()) return;
  const el = h('span', { class: 'float-heart', 'aria-hidden': 'true' }, '♥');
  $('#door-modal').append(el);
  setTimeout(() => el.remove(), 1600);
}
