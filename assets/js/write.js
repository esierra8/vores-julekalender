// "Skriv til hende / Skriv til ham": the writer's page. Lists the 25 doors the partner will open and edits them.
import { api, errorText, photoUrl } from './api.js';
import { ensureSignedIn } from './auth.js';
import { h, $, setServerNow, now, doorTitle, doorDate, doorEnglish, formatInZone, toast, reducedMotion } from './util.js';
import { pickResizeUpload } from './photo.js';

const FIELD_KEYS = ['note', 'extra_kind', 'memory_caption', 'photo_path', 'task', 'gift_hint', 'date_idea'];
const EXTRAS = ['tradition', 'memory', 'task'];
const SOON_MS = 48 * 3600 * 1000;
const draftKey = (n) => `jul.draft.${n}`;

let who = null;        // jul_me()
let doors = [];        // jul_writing().doors, sorted
let current = null;    // door_no being edited, or null
let form = null;       // live form values for `current` (editable doors only)
let saving = false;
let uploading = false;
let lastFocus = null;

const isGift = (d) => d.kind === 'sunday' || d.kind === 'finale';
const byNo = (n) => doors.find((d) => d.door_no === n);
const listEl = () => $('#write-list');
const editorEl = () => $('#editor');
const narrow = window.matchMedia('(max-width: 959px)');

main();

async function main() {
  try {
    who = await ensureSignedIn();
  } catch (e) {
    showLoadError(e);
    return;
  }
  $('#test-banner').hidden = !who.test_clock;
  $('#write-title').textContent = `Skriv til ${who.partner.name}`;
  $('#write-sub').textContent =
    `Her skriver du lågerne, ${who.partner.name} åbner. Du kan rette en låge, indtil ${who.partner.name} har åbnet den.`;
  document.title = `Skriv til ${who.partner.name} · Vores Julekalender`;

  try {
    await load();
  } catch (e) {
    showLoadError(e);
    return;
  }
  const first = listEl().querySelector('.write-item--empty');
  if (first) first.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !saving) load().catch(() => {});
  });
  window.addEventListener('beforeunload', (ev) => {
    if (isDirty()) { ev.preventDefault(); ev.returnValue = ''; }
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && current !== null) closeEditor();
  });
}

function showLoadError(e) {
  if (e && e.code === 'unauthorized') { location.reload(); return; }
  listEl().replaceChildren(
    h('p', { class: 'form-error', role: 'alert' }, errorText(e)),
    h('button', { type: 'button', class: 'btn btn--primary', onclick: () => location.reload() }, 'Prøv igen'));
}

// ---------------------------------------------------------------- data

async function load() {
  let data;
  try {
    data = await api.writing();
  } catch (e) {
    if (e.code === 'unauthorized') { location.reload(); }
    throw e;
  }
  setServerNow(data.server_now);
  const before = current !== null ? byNo(current) : null;
  const beforeSnapshot = before ? JSON.stringify([before.editable, before.content]) : null;
  doors = (data.doors || []).slice().sort((a, b) => a.door_no - b.door_no);
  renderList();

  // An open editor: only redraw if the server changed something under it (door got opened, new replies).
  if (current !== null) {
    const now_ = byNo(current);
    if (!now_) { closeEditor({ force: true }); return; }
    const snapshot = JSON.stringify([now_.editable, now_.content]);
    if (snapshot !== beforeSnapshot) {
      if (before && before.editable && !now_.editable) {
        clearDraft(current);
        form = null;
        toast(`${who.partner.name} har åbnet lågen — den kan ikke ændres længere ♥`);
        renderEditor();
      } else if (!now_.editable) {
        renderEditor();
      }
    }
  }
}

// ---------------------------------------------------------------- list

function statusOf(d) {
  if (!d.editable) return 'frozen';
  return d.content && d.content.note ? 'done' : 'empty';
}

function renderList() {
  listEl().replaceChildren(...doors.map(buildItem));
}

function refreshItem(d) {
  const old = listEl().querySelector(`[data-door="${d.door_no}"]`);
  const fresh = buildItem(d);
  if (old) old.replaceWith(fresh); else listEl().append(fresh);
}

function buildItem(d) {
  const st = statusOf(d);
  const c = d.content || {};
  const replies = (c.replies || []).length;
  const untilUnlock = Date.parse(d.unlocks_at) - now();
  const soon = st === 'empty' && untilUnlock > 0 && untilUnlock < SOON_MS;
  const missing = st === 'empty' && untilUnlock <= 0;
  const statusText = st === 'frozen' ? 'Åbnet ♥' : st === 'done' ? 'Skrevet ✓' : 'Tom';
  const badge = d.kind === 'sunday' ? h('span', { class: 'badge badge--sunday' }, 'Gavedag')
    : d.kind === 'finale' ? h('span', { class: 'badge badge--finale' }, 'Juleaften') : null;

  return h('button', {
    type: 'button',
    class: `write-item write-item--${st}${current === d.door_no ? ' is-current' : ''}`,
    dataset: { door: d.door_no },
    onclick: () => openEditor(d.door_no),
  },
    h('span', { class: 'write-item__head' },
      h('span', { class: 'write-item__title' }, doorTitle(d)),
      badge,
      h('span', { class: 'write-item__status' }, statusText)),
    h('span', { class: 'write-item__date' }, doorDate(d)),
    h('span', { class: 'write-item__when' },
      `Åbner for ${who.partner.name}: ${formatInZone(d.unlocks_at, who.partner.tz)} · din tid: ${formatInZone(d.unlocks_at, who.me.tz)}`),
    soon ? h('span', { class: 'write-item__soon' }, 'snart!') : null,
    missing ? h('span', { class: 'write-item__soon' }, `${who.partner.name} venter på den!`) : null,
    replies > 0 ? h('span', { class: 'write-item__replies' }, `♥ ${replies} svar`) : null);
}

// ---------------------------------------------------------------- draft + form state

function serverFields(d) {
  const c = d.content || {};
  const gift = isGift(d);
  let extra = '';
  if (!gift) {
    extra = c.extra_kind || d.default_extra;
    if (!EXTRAS.includes(extra)) extra = 'tradition';
  }
  return {
    note: c.note || '',
    extra_kind: extra,
    memory_caption: gift ? '' : c.memory_caption || '',
    photo_path: gift ? '' : c.photo_path || '',
    task: gift ? '' : c.task || '',
    gift_hint: gift ? c.gift_hint || '' : '',
    date_idea: gift ? c.date_idea || '' : '',
  };
}

const sameFields = (a, b) => FIELD_KEYS.every((k) => (a[k] || '') === (b[k] || ''));

function isDirty() {
  if (current === null || !form) return false;
  const d = byNo(current);
  return !!d && d.editable && !sameFields(form, serverFields(d));
}

function readDraft(n) {
  try {
    const raw = localStorage.getItem(draftKey(n));
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object') return null;
    const out = {};
    for (const k of FIELD_KEYS) out[k] = typeof obj[k] === 'string' ? obj[k] : '';
    return out;
  } catch { return null; }
}
function writeDraft() {
  if (current === null || !form) return;
  try {
    const d = byNo(current);
    if (d && sameFields(form, serverFields(d))) localStorage.removeItem(draftKey(current));
    else localStorage.setItem(draftKey(current), JSON.stringify(form));
  } catch { /* storage full or blocked: drafts are best-effort */ }
}
function clearDraft(n) {
  try { localStorage.removeItem(draftKey(n)); } catch { /* ignore */ }
}

// Full-replace payload: every key, '' for empty. Only the chosen extra keeps its field.
function payloadFor(d) {
  const gift = isGift(d);
  const kind = gift ? '' : form.extra_kind;
  return {
    note: form.note,
    extra_kind: kind,
    memory_caption: kind === 'memory' ? form.memory_caption : '',
    photo_path: kind === 'memory' ? form.photo_path : '',
    task: kind === 'task' ? form.task : '',
    gift_hint: gift ? form.gift_hint : '',
    date_idea: gift ? form.date_idea : '',
  };
}

// ---------------------------------------------------------------- editor

function openEditor(n) {
  if (current === n) return;
  if (current !== null && !closeEditor()) return;
  const d = byNo(n);
  if (!d) return;
  lastFocus = document.activeElement;
  current = n;
  form = null;
  let restored = false;
  if (d.editable) {
    const server = serverFields(d);
    const draft = readDraft(n);
    if (draft && !sameFields(draft, server)) { form = draft; restored = true; }
    else { form = server; if (draft) clearDraft(n); }
  }
  document.body.classList.add('editor-open');
  if (narrow.matches) listEl().inert = true;
  renderEditor({ restored });
  const ed = editorEl();
  ed.hidden = false;
  ed.scrollTop = 0;
  listEl().querySelectorAll('.is-current').forEach((el) => el.classList.remove('is-current'));
  listEl().querySelector(`[data-door="${n}"]`)?.classList.add('is-current');
  ed.querySelector('.editor__header h2')?.focus();
}

// Returns false if the user chose to stay.
function closeEditor({ force = false } = {}) {
  if (current === null) return true;
  if (!force && isDirty() && !window.confirm('Du har ændringer, der ikke er gemt. Luk alligevel? (Din kladde bliver gemt på denne enhed.)')) return false;
  const n = current;
  current = null;
  form = null;
  editorEl().hidden = true;
  editorEl().replaceChildren();
  document.body.classList.remove('editor-open');
  listEl().inert = false;
  listEl().querySelectorAll('.is-current').forEach((el) => el.classList.remove('is-current'));
  const item = listEl().querySelector(`[data-door="${n}"]`);
  (item || lastFocus)?.focus?.({ preventScroll: true });
  return true;
}

function editorHeader(d) {
  return h('div', { class: 'editor__header' },
    h('button', { type: 'button', class: 'link-btn', onclick: () => closeEditor() }, '← Tilbage til listen'),
    h('h2', { tabindex: '-1' }, doorTitle(d)),
    h('p', {}, `${doorDate(d)} · ${doorEnglish(d)}`),
    h('p', {}, `Åbner for ${who.partner.name}: ${formatInZone(d.unlocks_at, who.partner.tz)} (din tid: ${formatInZone(d.unlocks_at, who.me.tz)})`));
}

function renderEditor({ restored = false } = {}) {
  const d = byNo(current);
  const ed = editorEl();
  if (!d) return;
  if (!d.editable) { ed.replaceChildren(editorHeader(d), ...readOnlyBody(d)); return; }

  const kids = [editorHeader(d)];

  if (restored) {
    const note = h('div', { class: 'draft-note', role: 'status' },
      h('span', {}, 'Kladde gendannet'),
      h('button', {
        type: 'button', class: 'link-btn',
        onclick: () => {
          clearDraft(d.door_no);
          form = serverFields(d);
          renderEditor();
        },
      }, 'Kassér kladde'));
    kids.push(note);
  }

  kids.push(textField('note', 'Din besked (note)', { rows: 8, max: 4000, hint: 'Uden en besked kan lågen ikke åbnes.' }));

  if (isGift(d)) {
    kids.push(textField('gift_hint', 'Gaven — et lille hint (gift hint)', { rows: 3, max: 500 }));
    kids.push(textField('date_idea', 'Dagens date-idé (date idea)', { rows: 3, max: 500 }));
  } else {
    kids.push(extraSection(d));
  }

  const word = wordPreview(d);
  if (word) kids.push(word);

  const saveBtn = h('button', { type: 'submit', class: 'btn btn--primary' }, 'Gem');
  kids.push(h('div', { class: 'editor__actions' },
    h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => closeEditor() }, 'Luk'),
    saveBtn));

  const formEl = h('form', { class: 'editor__form', novalidate: true }, kids.slice(1));
  formEl.addEventListener('submit', (ev) => { ev.preventDefault(); save(d, saveBtn); });
  ed.replaceChildren(kids[0], formEl);
}

function textField(key, label, { rows = 3, max = 500, hint = null } = {}) {
  const ta = h('textarea', { class: 'field__input', rows: String(rows), maxlength: String(max) }, form[key]);
  ta.addEventListener('input', () => { form[key] = ta.value; writeDraft(); });
  return h('label', { class: 'field' },
    h('span', { class: 'field__label' }, label),
    ta,
    h('span', { class: 'field__hint' }, [hint, `Højst ${max} tegn.`].filter(Boolean).join(' ')));
}

function extraSection(d) {
  const box = h('div', { class: 'editor__extra' });
  const draw = () => {
    const kind = form.extra_kind;
    if (kind === 'memory') box.replaceChildren(memoryFields());
    else if (kind === 'task') box.replaceChildren(textField('task', 'Dagens lille opgave (task)', { rows: 3, max: 500 }));
    else box.replaceChildren(traditionPreview(d));
  };
  const choice = (value, label) => {
    const input = h('input', { type: 'radio', name: 'extra', value, checked: form.extra_kind === value });
    input.addEventListener('change', () => {
      if (!input.checked) return;
      form.extra_kind = value;
      writeDraft();
      draw();
    });
    return h('label', { class: 'choice' }, input, h('span', {}, label));
  };
  draw();
  return h('div', { class: 'editor__extra-wrap' },
    h('fieldset', { class: 'choices' },
      h('legend', { class: 'field__label' }, 'Ekstra'),
      choice('tradition', 'Tradition'),
      choice('memory', 'Minde (memory)'),
      choice('task', 'Lille opgave (task)')),
    box);
}

function traditionPreview(d) {
  const s = d.content && d.content.seed;
  if (!s || !s.tradition_title) return h('p', { class: 'field__hint' }, 'Traditionen er på vej.');
  return h('div', { class: 'extra--tradition' },
    h('h3', { class: 'section__title' }, 'Dagens tradition (kan ikke ændres)'),
    h('p', { class: 'extra__title' }, s.tradition_title),
    s.tradition_body ? h('p', {}, s.tradition_body) : null);
}

function wordPreview(d) {
  const s = d.content && d.content.seed;
  if (!s || !s.word) return null;
  return h('section', { class: 'section word' },
    h('h3', { class: 'section__title' }, 'Dagens ord (følger med automatisk)'),
    h('p', { class: 'word__word' }, s.word),
    s.word_pronunciation ? h('p', { class: 'word__say' }, `[${s.word_pronunciation}]`) : null,
    s.word_translation ? h('p', { class: 'word__means' }, s.word_translation) : null);
}

function memoryFields() {
  const preview = h('img', { class: 'photo-preview', alt: 'Forhåndsvisning af billedet' });
  const removeBtn = h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => { form.photo_path = ''; writeDraft(); drawPhoto(); } }, 'Fjern billede');
  const pickText = h('span', {}, '');
  const file = h('input', { type: 'file', accept: 'image/*' });
  const pick = h('label', { class: 'btn btn--ghost photo-pick' }, pickText, file);

  function drawPhoto() {
    if (form.photo_path) {
      preview.src = photoUrl(form.photo_path);
      preview.hidden = false;
      removeBtn.hidden = false;
    } else {
      preview.removeAttribute('src');
      preview.hidden = true;
      removeBtn.hidden = true;
    }
    pickText.textContent = uploading ? 'Uploader…' : form.photo_path ? '📷 Vælg et andet billede' : '📷 Vælg billede';
  }

  file.addEventListener('change', async () => {
    const f = file.files && file.files[0];
    if (!f) return;
    uploading = true;
    pick.classList.add('is-busy');
    drawPhoto();
    const forDoor = current;
    try {
      const path = await pickResizeUpload(f);
      if (current === forDoor && form) { form.photo_path = path; writeDraft(); }
    } catch (e) {
      toast(errorText(e));
    } finally {
      uploading = false;
      file.value = '';
      pick.classList.remove('is-busy');
      if (pick.isConnected) drawPhoto();
    }
  });

  drawPhoto();
  return h('div', { class: 'editor__memory' },
    textField('memory_caption', 'Billedtekst / minde (caption)', { rows: 3, max: 500 }),
    h('div', { class: 'photo-row' }, pick, removeBtn),
    preview);
}

async function save(d, btn) {
  if (saving) return;
  if (uploading) { toast('Vent et øjeblik — billedet uploades…'); return; }
  saving = true;
  btn.disabled = true;
  btn.classList.add('is-busy');
  try {
    const content = await api.save(d.door_no, payloadFor(d));
    d.content = content;
    clearDraft(d.door_no);
    toast('Gemt ✓');
    refreshItem(d);
    closeEditor({ force: true });
  } catch (e) {
    toast(errorText(e));
    if (e.code === 'unauthorized') { location.reload(); return; }
    if (e.code === 'not_editable') load().catch(() => {});
  } finally {
    saving = false;
    btn.disabled = false;
    btn.classList.remove('is-busy');
  }
}

// ---------------------------------------------------------------- frozen (already opened) view

function readOnlyBody(d) {
  const c = d.content || {};
  const out = [];
  const openedAt = c.opened_at ? formatInZone(c.opened_at, who.me.tz) : '';
  out.push(h('p', { class: 'draft-note' }, `Åbnet${openedAt ? ` ${openedAt}` : ''} — kan ikke ændres længere ♥`));
  out.push(h('section', { class: 'section section--note' }, h('p', { class: 'note' }, c.note || '')));

  if (isGift(d)) {
    if (c.gift_hint) out.push(h('section', { class: 'section gift' }, h('h3', { class: 'section__title' }, 'Gaven'), h('p', {}, c.gift_hint)));
    if (c.date_idea) out.push(h('section', { class: 'section date-idea' }, h('h3', { class: 'section__title' }, 'Date-idé'), h('p', {}, c.date_idea)));
  } else if (c.extra_kind === 'memory' && (c.photo_path || c.memory_caption)) {
    out.push(h('section', { class: 'section extra--memory' },
      h('h3', { class: 'section__title' }, 'Minde'),
      c.photo_path ? h('img', { src: photoUrl(c.photo_path), alt: c.memory_caption || 'Minde', loading: 'lazy' }) : null,
      c.memory_caption ? h('p', { class: 'extra__caption' }, c.memory_caption) : null));
  } else if (c.extra_kind === 'task' && c.task) {
    out.push(h('section', { class: 'section extra--task' }, h('h3', { class: 'section__title' }, 'Lille opgave'), h('p', {}, c.task)));
  } else if (c.seed && c.seed.tradition_title) {
    out.push(h('section', { class: 'section extra--tradition' },
      h('h3', { class: 'section__title' }, 'Dagens tradition'),
      h('p', { class: 'extra__title' }, c.seed.tradition_title),
      c.seed.tradition_body ? h('p', {}, c.seed.tradition_body) : null));
  }

  const word = wordPreview(d);
  if (word) { word.querySelector('.section__title').textContent = 'Dagens ord'; out.push(word); }

  const replies = c.replies || [];
  out.push(h('section', { class: 'section' },
    h('h3', { class: 'section__title' }, `${who.partner.name}s svar`),
    replies.length
      ? h('ul', { class: 'replies' }, replies.map((r) => h('li', { class: `reply reply--${r.kind}` },
        r.kind === 'heart' ? '♥'
          : r.kind === 'photo' && r.photo_path ? h('img', { src: photoUrl(r.photo_path), alt: 'Billede', loading: 'lazy' })
          : r.body || '')))
      : h('p', { class: 'field__hint' }, 'Ingen svar endnu.')));

  out.push(h('div', { class: 'editor__actions' }, h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => closeEditor() }, 'Luk')));
  return out;
}
