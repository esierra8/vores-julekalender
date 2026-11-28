// The <dialog id="sheet"> and the letter inside it. Shared by the calendar (opening a door)
// and the write page ("Se som hende" preview). All server text goes in through textContent.
import { h, $ } from './util.js';
import { photoUrl } from './api.js?v=5';
import { icon, krans } from './motifs.js?v=5';
import { t, dateLong, ordEn } from './format.js?v=5';

// ---------------------------------------------------------------- sheet
let lastFocus = null;

export function initSheet(onClose) {
  const sheet = $('#sheet');
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet || e.target.closest('[data-act="close-sheet"]')) sheet.close();
  });
  sheet.addEventListener('close', () => {
    sheet.querySelector('.snow')?.remove();
    if (lastFocus && lastFocus.isConnected) lastFocus.focus();
    if (onClose) onClose();
  });
  return sheet;
}
export const sheetBody = () => $('#sheet-body');

export function openSheet(title, theme = '') {
  const sheet = $('#sheet');
  $('#sheet-title').textContent = title;
  sheet.dataset.theme = theme;
  sheet.querySelector('.snow')?.remove();
  if (!sheet.open) { lastFocus = document.activeElement; sheet.showModal(); }
  sheet.scrollTop = 0;
}

export function snow() {
  const flakes = Array.from({ length: 40 }, () => h('i', {
    class: 'flake',
    style: `left:${(Math.random() * 100).toFixed(1)}%;--sz:${(2 + Math.random() * 4).toFixed(1)}px;--dur:${(12 + Math.random() * 8).toFixed(1)}s;--delay:-${(Math.random() * 20).toFixed(1)}s;--sway:${(Math.random() * 40 - 20).toFixed(0)}px`,
  }));
  $('#sheet').prepend(h('div', { class: 'snow', 'aria-hidden': 'true' }, flakes));
}

export const stageTitle = (m) => `${m.door_no === 0 ? t('Prolog', 'Prologue') : t(`Låge ${m.door_no}`, `Door ${m.door_no}`)} · ${dateLong(m.unlock_date)}`;

// ---------------------------------------------------------------- letter blocks
export function wordBlock(seed, viewerId) {
  if (!seed || !seed.word) return null;
  const da = viewerId === 'him';
  return h('div', { class: 'word' },
    h('span', { class: 'micro' }, t('Dagens ord', 'Word of the day')),
    h('p', {},
      h('b', { class: 'word__w', lang: da ? 'da' : 'en' }, seed.word),
      seed.word_pronunciation ? [' ', h('span', { class: 'word__p' }, `[${seed.word_pronunciation}]`)] : null,
      seed.word_translation ? [' ', h('span', { lang: da ? 'en' : 'da' }, `— ${seed.word_translation}`)] : null),
    da && seed.word_pronunciation ? h('span', { class: 'help' }, t('cirka udtale', 'approximate pronunciation')) : null);
}

function extraBlock(c, seed, viewerId) {
  let k = c.extra_kind;
  if (k === 'memory' && !c.photo_path && !c.memory_caption) k = 'tradition'; // contract §3.4 fallback
  if (k === 'task' && !c.task) k = 'tradition'; // client rule: empty task falls back too
  if (k === 'memory') {
    return h('div', { class: 'extra', 'data-kind': 'memory' },
      h('span', { class: 'micro' }, t('Kan du huske…?', 'Do you remember…?')),
      h('figure', { class: 'polaroid' },
        c.photo_path ? h('img', { src: photoUrl(c.photo_path), alt: t('Minde', 'Memory') }) : null,
        c.memory_caption ? h('figcaption', { lang: 'en' }, c.memory_caption) : null));
  }
  if (k === 'task') {
    return h('div', { class: 'extra', 'data-kind': 'task' },
      h('span', { class: 'micro' }, t('Dagens lille opgave', 'Today’s little task')),
      h('p', { class: 'extra__task', lang: 'en' }, c.task),
      h('p', { class: 'help' }, t('Send et ♥ når den er klaret.', 'Send a ♥ when it’s done.')));
  }
  if (!seed || !seed.tradition_title) return null;
  const him = viewerId === 'him';
  return h('div', { class: 'extra', 'data-kind': 'tradition' },
    h('span', { class: 'micro' }, him ? t('Dansk jul', 'Danish Christmas') : t('Amerikansk jul', 'American Christmas')),
    h('h3', { lang: him ? 'da' : 'en' }, seed.tradition_title),
    seed.tradition_body ? h('p', { lang: 'en' }, seed.tradition_body) : null);
}

function togetherBlock(meta, partnerName) {
  if (meta.opened_at && meta.partner_opened_at) {
    return h('p', { class: 'together' }, h('span', { 'aria-hidden': 'true' }, '✦'),
      h('span', {}, t(`${partnerName} har også åbnet sin. I har tændt lyset sammen.`, `${partnerName} has opened theirs too. You lit the candle together.`)));
  }
  return h('p', { class: 'together together--waiting' }, h('span', { 'aria-hidden': 'true' }, '🕯'),
    h('span', {}, t(`Når ${partnerName} åbner sin, tænder I lyset sammen.`, `When ${partnerName} opens theirs, you light the candle together.`)));
}

// meta: {door_no, kind, advent_sunday, unlock_date, opened_at, partner_opened_at}
// c: content (jul_open / door_content shape)
// opts: {viewer:{id,name}, signer:{id,name}, km, krans?, justOpened?, rise?, preview?}
// Returns {el, replies, composer} (replies/composer are null in preview mode).
export function buildLetter(meta, c, opts) {
  const viewer = opts.viewer, signer = opts.signer, seed = c.seed || null;
  const sun = meta.kind === 'sunday', fin = meta.kind === 'finale';
  const kids = [];
  if (opts.preview) kids.push(h('div', { class: 'ribbon' }, t('Forhåndsvisning', 'Preview')));
  if (sun) {
    const cands = opts.krans || [0, 6, 13, 20].map((n, i) => ({ n, adv: i + 1, lit: n === meta.door_no, together: false }));
    kids.push(h('header', { class: 'advent-head' },
      krans(cands, { mini: true, lighting: opts.justOpened ? meta.door_no : null }),
      h('h2', {}, t(`${meta.advent_sunday}. søndag i advent`, `${ordEn(meta.advent_sunday)} Sunday of Advent`))));
  }
  if (fin) {
    kids.push(h('header', { class: 'finale-head' }, icon('i-heart', 'finale-heart'),
      h('h2', {}, t(`Glædelig jul, ${viewer.name}`, `Merry Christmas, ${viewer.name}`))));
  }
  kids.push(h('p', { class: 'micro letter__date' }, dateLong(meta.unlock_date)));
  kids.push(h('div', { class: 'letter__note', lang: 'en' }, c.note || ''));
  kids.push(h('p', { class: 'letter__sig', 'aria-label': t(`fra ${signer.name}`, `from ${signer.name}`) }, `— ${signer.name}`));
  if (sun || fin) {
    if (c.gift_hint) kids.push(h('div', { class: 'gift' }, h('span', { class: 'micro' }, t('Gaven', 'The gift')), h('div', { class: 'gift-tag', lang: 'en' }, c.gift_hint)));
    if (c.date_idea) kids.push(h('div', { class: 'date-card' }, h('span', { class: 'micro' }, t('Dagens date', 'Today’s date')), h('p', { lang: 'en' }, c.date_idea)));
    if (sun && !opts.preview) kids.push(togetherBlock(meta, signer.name));
  } else {
    kids.push(extraBlock(c, seed, viewer.id));
  }
  kids.push(wordBlock(seed, viewer.id));
  if (fin) kids.push(h('p', { class: 'finale-foot' }, t(`Tak for en jul sammen — på ${opts.km} km afstand.`, `Thank you for a Christmas together, ${opts.km} km apart.`)));
  const replies = opts.preview ? null : h('section', { class: 'replies', 'aria-label': t('Dine svar', 'Your replies') });
  const composer = opts.preview ? null : h('section', { class: 'composer', 'aria-label': t('Svar', 'Reply') });
  kids.push(replies, composer);
  const el = h('article', { class: `letter${opts.rise ? ' rise' : opts.justOpened ? ' fade-in' : ''}`, 'data-kind': meta.kind },
    kids.filter((x) => x != null));
  return { el, replies, composer };
}

// Replies list: hearts as a row, text in Fraunces italic, photos as polaroids.
export function renderReplies(box, replies, heading) {
  if (!box) return;
  box.replaceChildren();
  if (!replies || !replies.length) return;
  const items = replies.map((r) => {
    const li = h('li', { class: `reply reply--${r.kind}` });
    if (r.kind === 'heart') { li.textContent = '♥'; li.setAttribute('aria-label', t('Hjerte', 'Heart')); }
    else if (r.kind === 'text') { li.textContent = r.body || ''; li.lang = 'en'; }
    else {
      li.append(h('figure', { class: 'polaroid' },
        r.photo_path ? h('img', { src: photoUrl(r.photo_path), alt: t('Billede', 'Photo'), loading: 'lazy' }) : null,
        r.body ? h('figcaption', { lang: 'en' }, r.body) : null));
    }
    return li;
  });
  box.append(h('span', { class: 'micro' }, heading), h('ul', { class: 'reply-list' }, items));
}
