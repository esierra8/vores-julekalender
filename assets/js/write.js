// "Skriv til hende / Skriv til ham": list + editor + frozen view. Ported from design/prototype.html
// (docs/ui-ux-design.md §6.7, §9.4, §12) onto the real api.* calls.
import { api, photoUrl } from './api.js';
import { ensureSignedIn } from './auth.js?v=3';
import { h, $, setServerNow, now } from './util.js';
import { pickResizeUpload } from './photo.js';
import {
  PRON, cap, fmtTime, fmtShort, fmtWeekday, dateLong, rel, kmText,
  gloss, bi, applyWho, glossButton, setBanner, showToast, handleError, errNodes, codeOf, store, isReduced,
} from './format.js?v=3';
import { icon } from './motifs.js?v=3';
import { initSheet, openSheet, sheetBody, stageTitle, buildLetter, renderReplies, wordBlock, snow } from './letter.js?v=3';

const FIELD_KEYS = ['note', 'extra_kind', 'memory_caption', 'photo_path', 'task', 'gift_hint', 'date_idea'];
const EXTRAS = ['tradition', 'memory', 'task'];
const EXTRA_LABEL = { tradition: 'Tradition', memory: 'Minde', task: 'Opgave' };
const draftKey = (n) => `jul.draft.${n}`;
const DAY = 24 * 3600e3;

// §9.4 idea lists ("Giv mig en idé")
const TASK_IDEAS = ['Send me a photo of the view from your window right now.', 'Light a candle tonight and send me a picture of it.', 'Make a hot drink at the same time as me, then call.', 'Tell me the first place you’d take me if I were there today.', 'Take a photo of something red today.', 'Learn one word in my language and use it in a text.', 'Wear something Christmassy on our next call.', 'Draw a tiny nisse and send it to me.', 'Tell me your favourite Christmas memory from when you were little.', 'Go for a short walk and send me the coldest-looking photo.', 'Write down three things you love about this December.', 'Bake one cookie from my Christmas this week.'];
const DATE_IDEAS = ['Same Christmas film, same time. I’ll count us down on FaceTime.', 'Æbleskiver (or pancakes) together on a video call.', 'Gløgg and cocoa call: same drink, two kitchens.', 'Walk our cities’ Christmas lights while we call.', 'Wrap presents together on video, no peeking.', 'One recipe, two kitchens: cook it and eat together on a call.', 'Gingerbread house build-off, judged live.', 'Cut julehjerter together. I’ll send you the template.'];

let ctx = null;        // jul_me()
let doors = [];        // jul_writing().doors, sorted by door_no
let editingN = null;
let formEl = null;     // the live <form> for an editable door
let saving = false;
let uploading = false;
const wide = () => window.matchMedia('(min-width: 900px)').matches;
const byNo = (n) => doors.find((d) => d.door_no === n);
const isDaily = (d) => d.kind === 'daily';

main();

async function main() {
  try {
    ctx = await ensureSignedIn();
  } catch (e) {
    $('#write-list').replaceChildren(h('li', {}, h('p', {}, ...errNodes(e)),
      h('button', { class: 'btn btn--primary', type: 'button', onclick: () => location.reload() }, ...bi('Prøv igen', 'Try again'))));
    return;
  }
  applyWho(ctx.me);
  if (!$('.topbar .gloss-toggle')) $('.topbar__nav').prepend(glossButton());
  setBanner(ctx.test_clock, ctx.me);
  initSheet();
  wireEvents();
  try {
    await load({ keepEditor: false });
  } catch (e) {
    handleError(e);
    return;
  }
  // Scroll the first empty door into view.
  const first = $('#write-list .wrow[data-status="empty"]');
  if (first) first.scrollIntoView({ block: 'center' });
}

function wireEvents() {
  $('#write-list').addEventListener('click', (e) => { const b = e.target.closest('.wrow'); if (b) openEditor(+b.dataset.n); });
  $('#editor').addEventListener('click', (e) => { if (e.target.closest('[data-act="back"]')) closeEditor(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !saving) load().catch(handleError);
  });
  window.addEventListener('beforeunload', (e) => { if (isDirty()) { e.preventDefault(); e.returnValue = ''; } });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && editingN != null && !$('#sheet').open && !wide()) closeEditor();
  });
  setInterval(() => {
    document.querySelectorAll('[data-countdown]').forEach((el) => { el.textContent = rel(Date.parse(el.dataset.countdown) - now()); });
    if (ctx && ctx.test_clock) setBanner(true, ctx.me);
  }, 1000);
}

// ---------------------------------------------------------------- data

async function load({ keepEditor = true } = {}) {
  const before = editingN != null ? byNo(editingN) : null;
  const beforeSig = before ? JSON.stringify([before.editable, before.content]) : null;
  const data = await api.writing();
  setServerNow(data.server_now);
  doors = (data.doors || []).slice().sort((a, b) => a.door_no - b.door_no);
  renderList();
  if (keepEditor && editingN != null) {
    const d = byNo(editingN);
    if (!d) { closeEditor(); return; }
    const sig = JSON.stringify([d.editable, d.content]);
    if (sig !== beforeSig && (!d.editable || (before && !before.editable))) {
      if (before && before.editable && !d.editable) showToast(bi(`${PRON[ctx.partner.id].Subj} har åbnet lågen — den kan ikke ændres længere ♥`, 'It was opened — it can’t be changed any more.'));
      openEditor(editingN, { keepOpen: true }); // frozen view or fresh replies
    }
  } else if (wide() && editingN == null) {
    showEmptyEditor();
  }
}

const rowStatus = (d) => (!d.editable ? 'opened' : d.content && d.content.note ? 'written' : 'empty');

// Both fields exactly as the server holds them (used for dirty / draft comparison).
function serverFields(d) {
  const c = d.content || {};
  let extra = '';
  if (isDaily(d)) {
    extra = c.extra_kind || d.default_extra;
    if (!EXTRAS.includes(extra)) extra = 'tradition';
  }
  return {
    note: c.note || '', extra_kind: extra, memory_caption: c.memory_caption || '', photo_path: c.photo_path || '',
    task: c.task || '', gift_hint: c.gift_hint || '', date_idea: c.date_idea || '',
  };
}
const sameFields = (a, b) => FIELD_KEYS.every((k) => (a[k] || '') === (b[k] || ''));
function rawFromForm(form) {
  const fd = new FormData(form);
  const out = {};
  for (const k of FIELD_KEYS) out[k] = String(fd.get(k) || '');
  return out;
}
// Full-replace payload: every key, '' for empty; only the chosen extra keeps its field; Sunday/finale send extra_kind ''.
function payloadOf(raw, d) {
  const gift = !isDaily(d), kind = gift ? '' : raw.extra_kind;
  return {
    note: raw.note,
    extra_kind: kind,
    memory_caption: kind === 'memory' ? raw.memory_caption : '',
    photo_path: kind === 'memory' ? raw.photo_path : '',
    task: kind === 'task' ? raw.task : '',
    gift_hint: gift ? raw.gift_hint : '',
    date_idea: gift ? raw.date_idea : '',
  };
}
function isDirty() {
  if (editingN == null || !formEl || !formEl.isConnected) return false;
  const d = byNo(editingN);
  return !!d && d.editable && !sameFields(rawFromForm(formEl), serverFields(d));
}
function readDraft(n) {
  const obj = store.get(draftKey(n));
  if (!obj || typeof obj !== 'object') return null;
  const out = {};
  for (const k of FIELD_KEYS) out[k] = typeof obj[k] === 'string' ? obj[k] : '';
  return out;
}

// ---------------------------------------------------------------- list + summary

function renderList() {
  const pr = PRON[ctx.partner.id], me = ctx.me, partner = ctx.partner, t = now();
  $('#write-title').replaceChildren(`Skriv til ${pr.obj}`, gloss(`Write for ${pr.en}`));

  const written = doors.filter((d) => d.content && d.content.note).length;
  const late = doors.find((d) => d.editable && !(d.content && d.content.note) && Date.parse(d.unlocks_at) <= t);
  const next = doors.find((d) => d.editable && !(d.content && d.content.note) && Date.parse(d.unlocks_at) > t);
  let due;
  if (late) {
    due = h('p', { class: 'next-due next-due--late' },
      h('b', {}, `${pr.Subj} kan se låge ${late.door_no} nu — og den er tom.`), ' Den viser »kommer snart«, indtil du skriver.',
      gloss(`${pr.Ensubj} can see door ${late.door_no} now and it’s empty.`));
  } else if (next) {
    const ua = Date.parse(next.unlocks_at);
    due = h('p', { class: 'next-due' },
      'Næste: ', h('b', {}, `låge ${next.door_no}`), ` åbner for ${pr.obj} `,
      h('b', {}, `${fmtShort(ua, partner.tz)} kl. ${fmtTime(ua, partner.tz)}`),
      ` ${pr.poss} tid (${fmtShort(ua, me.tz)} kl. ${fmtTime(ua, me.tz)} din tid) — om `,
      h('span', { 'data-countdown': next.unlocks_at }, rel(ua - t)), '.',
      gloss('Next door to write, with both time zones.'));
  } else {
    due = h('p', { class: 'next-due' }, ...bi('Alle låger er skrevet ✓', 'All doors are written.'));
  }
  $('#write-summary').replaceChildren(
    h('p', {}, ...bi(`${written} af 25 låger skrevet`, `${written} of 25 doors written`)),
    h('div', { class: 'progress', 'aria-hidden': 'true' }, h('span', { style: `width:${(written / 25) * 100}%` })),
    due);

  $('#write-list').replaceChildren(...doors.map((d) => h('li', {}, rowEl(d, pr, t))));
}

function rowEl(d, pr, t) {
  const st = rowStatus(d), ua = Date.parse(d.unlocks_at), until = ua - t, n = d.door_no, c = d.content || {};
  const replies = (c.replies || []).length;
  const chip = d.kind === 'sunday' ? h('span', { class: 'chip chip--sunday' }, 'Søndag') : d.kind === 'finale' ? h('span', { class: 'chip chip--finale' }, 'Juleaften') : null;
  const pill = st === 'opened' ? [h('span', { class: 'pill pill--opened' }, 'Åbnet 🔒'), replies ? h('span', { class: 'urgent urgent--soon' }, `♥ ${replies}`) : null]
    : st === 'written' ? h('span', { class: 'pill pill--written' }, 'Skrevet ✓') : h('span', { class: 'pill pill--empty' }, 'Tom');
  let urgent = null;
  if (st === 'empty') {
    if (until <= 0) urgent = h('span', { class: 'urgent' }, `${ctx.partner.name} venter på den!`);
    else if (until < DAY) urgent = h('span', { class: 'urgent' }, `snart! Åbner om ${rel(until)}`);
    else if (until < 2 * DAY) urgent = h('span', { class: 'urgent urgent--soon' }, 'snart! Åbner i morgen');
  }
  const metaText = `${n === 0 ? 'Prolog · ' : ''}${isDaily(d) ? EXTRA_LABEL[c.extra_kind] || '' : 'Gave + date'}`;
  return h('button', {
    type: 'button', class: 'wrow', 'data-n': n, 'data-kind': d.kind, 'data-status': st,
    'aria-current': editingN === n ? 'true' : null,
  },
    h('span', { class: 'wrow__tile', 'aria-hidden': 'true' }, d.kind === 'finale' ? '♥' : n === 0 ? '★' : String(n)),
    h('span', {},
      h('span', { class: 'wrow__date' }, cap(fmtShort(Date.parse(`${d.unlock_date}T12:00:00Z`), 'UTC'))), chip,
      h('span', { class: 'wrow__meta' }, metaText),
      h('span', { class: 'wrow__meta wrow__when' },
        `Åbner for ${pr.obj}: ${fmtShort(ua, ctx.partner.tz)} ${fmtTime(ua, ctx.partner.tz)} · din tid: ${fmtShort(ua, ctx.me.tz)} ${fmtTime(ua, ctx.me.tz)}`)),
    h('span', { class: 'wrow__status' }, pill, urgent));
}

// ---------------------------------------------------------------- editor

function showEmptyEditor() {
  $('#editor').replaceChildren(h('div', { class: 'editor__empty' }, h('div', {},
    icon('i-heart', ''), h('p', {}, 'Vælg en låge til venstre.'), gloss('Pick a door on the left.'))));
}

function closeEditor() {
  const n = editingN;
  $('#editor').classList.remove('is-open');
  document.body.classList.remove('editor-open');
  editingN = null;
  formEl = null;
  renderList();
  $(`#write-list .wrow[data-n="${n}"]`)?.focus();
  if (wide()) showEmptyEditor();
}

function editorHead(d) {
  const n = d.door_no, pr = PRON[ctx.partner.id], ua = Date.parse(d.unlocks_at);
  const micro = n === 0 ? 'Prolog · 1. søndag i advent' : d.kind === 'sunday' ? `Låge ${n} · ${d.advent_sunday}. søndag i advent` : d.kind === 'finale' ? 'Låge 24 · juleaften' : `Låge ${n}`;
  return [
    h('div', { class: 'editor__head' },
      h('button', { class: 'icon-btn editor__back', type: 'button', 'data-act': 'back', 'aria-label': 'Tilbage til listen' }, '←'),
      h('div', {}, h('span', { class: 'micro' }, micro), h('h2', { tabindex: '-1' }, cap(dateLong(d.unlock_date))))),
    h('p', { class: 'unlock-line' }, `Åbner for ${pr.obj}: `,
      h('b', {}, `${fmtShort(ua, ctx.partner.tz)} kl. ${fmtTime(ua, ctx.partner.tz)}`), ` (${pr.poss} tid) = `,
      h('b', {}, `${fmtShort(ua, ctx.me.tz)} kl. ${fmtTime(ua, ctx.me.tz)}`), ' (din tid)'),
  ];
}

function openEditor(n, { keepOpen = false } = {}) {
  const d = byNo(n);
  if (!d) return;
  editingN = n;
  const ed = $('#editor');
  ed.replaceChildren(...editorHead(d), ...(d.editable ? editableBody(d) : frozenBody(d)));
  ed.classList.add('is-open');
  document.body.classList.add('editor-open');
  $('#write-list').querySelectorAll('.wrow').forEach((b) => {
    if (+b.dataset.n === n) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
  });
  if (!keepOpen) (ed.querySelector('textarea, input:not([type=hidden])') || ed.querySelector('h2') || ed).focus({ preventScroll: wide() });
  if (!keepOpen) ed.scrollTop = 0;
}

// ---- frozen (already opened): read-only + partner's replies
function frozenBody(d) {
  formEl = null;
  const c = d.content || {}, pr = PRON[ctx.partner.id];
  const op = Date.parse(c.opened_at);
  const ro = (label, text) => h('div', { class: 'ro-block' }, h('span', { class: 'micro' }, label), h('div', { class: 'ro', lang: 'en' }, text));
  const replies = h('section', { class: 'replies ro-block' });
  renderReplies(replies, c.replies, `${pr.Poss} svar`);
  if (!(c.replies || []).length) replies.append(h('p', { class: 'help' }, `${pr.Subj} har ikke svaret endnu.`));
  return [
    h('div', { class: 'frozen-banner' }, h('span', { 'aria-hidden': 'true' }, '🔒'),
      h('span', {}, c.opened_at ? `${pr.Subj} åbnede denne ${fmtWeekday(op, ctx.me.tz)} kl. ${fmtTime(op, ctx.me.tz)}. Den kan ikke længere ændres.` : `${pr.Subj} har åbnet denne. Den kan ikke længere ændres.`,
        gloss(`${pr.Ensubj} opened this; it can’t be changed now.`))),
    ro('Dit brev', c.note || ''),
    c.gift_hint ? ro('Gave-hint', c.gift_hint) : null,
    c.date_idea ? ro('Dagens date', c.date_idea) : null,
    isDaily(d) && c.extra_kind === 'task' && c.task ? ro('Opgave', c.task) : null,
    isDaily(d) && c.extra_kind === 'memory' && c.photo_path
      ? h('div', { class: 'ro-block' }, h('span', { class: 'micro' }, 'Minde'), h('figure', { class: 'polaroid' }, h('img', { src: photoUrl(c.photo_path), alt: 'Minde', loading: 'lazy' }))) : null,
    isDaily(d) && c.extra_kind === 'memory' && c.memory_caption ? ro('Billedtekst', c.memory_caption) : null,
    replies,
    h('div', { style: 'height:var(--s5)' }),
  ].filter((x) => x != null);
}

// ---- editable
function editableBody(d) {
  const n = d.door_no, c = d.content || {}, pr = PRON[ctx.partner.id], seed = c.seed || {};
  const server = serverFields(d);
  const draft = readDraft(n);
  const restored = !!draft && !sameFields(draft, server);
  if (draft && !restored) store.del(draftKey(n));
  const v = restored ? draft : server;
  const daily = isDaily(d);

  const status = h('span', { class: 'save-status', id: 'save-status', role: 'status' }, c.note ? 'Gemt ✓' : '');
  const noteHelp = h('p', { id: 'note-help', class: 'help' }, ...bi('Det vigtigste. Resten er valgfrit. Uden brev viser lågen »kommer snart«.', 'The main thing. Without a letter the door shows “coming soon”.'));
  const photoMsg = h('p', { class: 'help', id: 'photo-msg', role: 'status' });
  const photoPrev = h('span', { id: 'photo-prev' });
  const photoHidden = h('input', { type: 'hidden', name: 'photo_path' });
  const removeBtn = h('button', { class: 'btn btn--ghost btn--small', type: 'button' }, 'Fjern billede');

  const drawPhoto = () => {
    const path = photoHidden.value;
    photoPrev.replaceChildren(path ? h('figure', { class: 'polaroid' }, h('img', { src: photoUrl(path), alt: 'Valgt billede' })) : '');
    removeBtn.hidden = !path;
  };
  removeBtn.addEventListener('click', () => { photoHidden.value = ''; photoMsg.textContent = ''; drawPhoto(); formEl.dispatchEvent(new Event('input')); });

  const ideaBtn = (kind) => h('div', { class: 'idea-row' },
    h('button', { class: 'link', type: 'button', 'data-idea': kind }, ...bi('Giv mig en idé', 'Give me an idea')));

  const extraBlock = daily ? h('fieldset', { class: 'field' },
    h('legend', {}, ...bi('Lille ekstra', 'A little extra')),
    h('div', { class: 'seg', role: 'radiogroup' }, EXTRAS.flatMap((k) => [
      h('input', { type: 'radio', id: `ek-${k}`, name: 'extra_kind', value: k }),
      h('label', { for: `ek-${k}` }, EXTRA_LABEL[k]),
    ])),
    h('div', { class: 'panel', 'data-panel': 'tradition' },
      h('div', { class: 'seed-preview' },
        h('span', { class: 'micro' }, `${pr.Subj} får denne`), gloss(`${pr.Ensubj} gets this one`),
        seed.tradition_title
          ? [h('h3', {}, seed.tradition_title), h('p', { lang: 'en' }, seed.tradition_body || '')]
          : h('p', {}, ...bi('Traditionen er på vej.', 'The tradition is on its way.')))),
    h('div', { class: 'panel', 'data-panel': 'memory' },
      h('div', { class: 'photo-pick' }, photoPrev,
        h('label', { class: 'btn btn--ghost btn--small' }, ...bi('📷 Vælg billede', 'Pick a photo'),
          h('input', { class: 'visually-hidden', type: 'file', accept: 'image/*', id: 'f-photo' })),
        removeBtn),
      photoMsg, photoHidden,
      h('div', { class: 'field', style: 'margin:var(--s3) 0 0' },
        h('label', { for: 'f-cap' }, ...bi('Billedtekst', 'Caption')),
        h('input', { id: 'f-cap', name: 'memory_caption', class: 'input', maxlength: '500', lang: 'en', placeholder: 'fx Bænken ved havnen' })),
      h('p', { class: 'help' }, `Uden billede og tekst får ${pr.obj} traditionen i stedet.`)),
    h('div', { class: 'panel', 'data-panel': 'task' },
      h('label', { class: 'visually-hidden', for: 'f-task' }, 'Opgave'),
      h('textarea', { id: 'f-task', name: 'task', class: 'input', rows: '2', maxlength: '500', lang: 'en', placeholder: 'En lille ting at gøre i dag…' }),
      ideaBtn('task')))
    : [
      h('input', { type: 'hidden', name: 'extra_kind', value: '' }),
      h('div', { class: 'field' }, h('label', { for: 'f-gift' }, ...bi('Gave-hint', 'Gift hint')),
        h('input', { id: 'f-gift', name: 'gift_hint', class: 'input', maxlength: '500', lang: 'en', placeholder: 'fx Kig i postkassen… 📬' })),
      h('div', { class: 'field' }, h('label', { for: 'f-date' }, ...bi('Dagens date', 'Today’s date')),
        h('textarea', { id: 'f-date', name: 'date_idea', class: 'input', rows: '2', maxlength: '500', lang: 'en', placeholder: 'fx Same film, same time, on FaceTime' }),
        ideaBtn('date')),
    ];

  const saveBtn = h('button', { class: 'btn btn--primary btn--small', type: 'submit', disabled: ctx.test_clock ? true : null, title: ctx.test_clock ? 'Testur — der gemmes ikke' : null }, 'Gem');
  const previewBtn = h('button', { class: 'btn btn--ghost btn--small', type: 'button', 'data-act': 'preview' }, `Se som ${pr.obj}`);
  const wordField = seed.word ? h('div', { class: 'field' }, h('span', { class: 'label' }, `Dagens ord (${pr.subj} får)`), wordBlock(seed, ctx.partner.id)) : null;

  const form = h('form', { id: 'editor-form', novalidate: true },
    h('div', { class: 'field' },
      h('label', { for: 'f-note' }, ...bi('Dit brev', 'Your letter')),
      h('textarea', { id: 'f-note', name: 'note', class: 'input input--note', maxlength: '4000', lang: 'en', 'aria-describedby': 'note-help', placeholder: `Skriv til ${pr.obj}…` }),
      noteHelp),
    extraBlock,
    wordField,
    h('div', { class: 'actionbar' }, status, previewBtn, saveBtn));
  formEl = form;

  // fill values (textContent-safe: .value only)
  for (const k of FIELD_KEYS) {
    const el = form.elements[k];
    if (el) el.value = v[k] || '';
  }
  const syncPanels = () => {
    const k = form.elements.extra_kind ? form.elements.extra_kind.value : '';
    form.querySelectorAll('.panel').forEach((p) => { p.hidden = p.dataset.panel !== k; });
  };
  if (daily) syncPanels();
  drawPhoto();

  form.addEventListener('change', (e) => { if (e.target.name === 'extra_kind') syncPanels(); });
  // Draft autosave on every input; identical-to-server clears the draft.
  form.addEventListener('input', () => {
    const raw = rawFromForm(form);
    if (sameFields(raw, server)) { store.del(draftKey(n)); status.textContent = c.note ? 'Gemt ✓' : ''; }
    else { store.set(draftKey(n), raw); status.textContent = 'Kladde gemt på telefonen'; }
  });
  form.addEventListener('change', () => form.dispatchEvent(new Event('input')));
  form.querySelectorAll('[data-idea]').forEach((b) => b.addEventListener('click', () => {
    const list = b.dataset.idea === 'task' ? TASK_IDEAS : DATE_IDEAS;
    const el = form.elements[b.dataset.idea === 'task' ? 'task' : 'date_idea'];
    el.value = list[Math.floor(Math.random() * list.length)];
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.focus();
  }));

  const fileInput = form.querySelector('#f-photo');
  if (fileInput) {
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      uploading = true;
      photoMsg.textContent = 'Gør billedet klar…';
      try {
        const path = await pickResizeUpload(file);
        photoHidden.value = path;
        drawPhoto();
        photoMsg.textContent = 'Klar (uden GPS-data).';
        form.dispatchEvent(new Event('input'));
      } catch (e) {
        photoMsg.replaceChildren(...errNodes(e));
      } finally {
        uploading = false;
        fileInput.value = '';
      }
    });
  }

  previewBtn.addEventListener('click', () => {
    const p = payloadOf(rawFromForm(form), d);
    const content = { ...c, ...p, extra_kind: p.extra_kind || null, replies: [] };
    const meta = { door_no: n, kind: d.kind, advent_sunday: d.advent_sunday, unlock_date: d.unlock_date };
    const { el } = buildLetter(meta, content, { viewer: ctx.partner, signer: ctx.me, km: kmText(ctx.me, ctx.partner), preview: true });
    openSheet(stageTitle(meta), d.kind === 'finale' ? 'night' : '');
    sheetBody().replaceChildren(el);
    if (d.kind === 'finale' && !isReduced()) snow();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (saving) return;
    if (uploading) { status.textContent = 'Vent — billedet gøres klar…'; return; }
    const p = payloadOf(rawFromForm(form), d);
    saving = true;
    saveBtn.disabled = true;
    status.textContent = 'Gemmer…';
    try {
      const content = await api.save(n, p);
      d.content = content; // local state from the returned content
      store.del(draftKey(n));
      showToast(['Gemt ✓']);
      renderList();
      openEditor(n, { keepOpen: true });
      const st = $('#save-status');
      if (st) st.textContent = `Gemt ✓ ${fmtTime(now(), ctx.me.tz)}`;
    } catch (err) {
      const code = codeOf(err);
      if (code === 'not_editable') {
        store.set(`jul.lostDraft.${n}`, p);
        try { await navigator.clipboard?.writeText(p.note); } catch { /* clipboard may be blocked */ }
        showToast(bi(`${pr.Subj} nåede at åbne den først. Din sidste ændring er kopieret, så den ikke går tabt.`, 'Your last change was copied so it isn’t lost.'));
        saving = false;
        try { await load({ keepEditor: true }); } catch (e2) { handleError(e2); }
      } else {
        status.replaceChildren(...errNodes(err));
        if (code === 'unauthorized') handleError(err);
      }
    } finally {
      saving = false;
      saveBtn.disabled = !!ctx.test_clock;
    }
  });

  return [
    restored ? h('div', { class: 'draft-note', role: 'status' },
      h('span', {}, 'Kladde gendannet'),
      h('button', { class: 'link', type: 'button', onclick: () => { store.del(draftKey(n)); openEditor(n, { keepOpen: true }); } }, 'Kassér kladde')) : null,
    form,
  ].filter((x) => x != null);
}
