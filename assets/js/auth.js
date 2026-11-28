// Sign-in / first-time claim overlay (docs/ui-ux-design.md §6.1, §6.2).
// One passphrase per person; the passphrase decides who you are. Pre-auth we only know ids,
// so the claim choice is labelled by city, never by name.
import { api, getToken, setToken, clearToken } from './api.js';
import { h, $, sleep } from './util.js';
import { icon } from './motifs.js?v=4';
import { t, errText, codeOf, isReduced, langButton } from './format.js?v=4';

// Evaluated at render time so the language is already decided.
const CITY = () => ({
  him: [t('Des Moines', 'Des Moines'), t('Iowa, USA', 'Iowa, USA')],
  her: [t('København', 'Copenhagen'), t('Danmark', 'Denmark')],
});

// Resolves to jul_me(): { me:{id,name,tz,city,lat,lon}, partner:{...}, test_clock }
export async function ensureSignedIn() {
  if (getToken()) {
    try { return await api.me(); }
    catch (e) { if (e.code !== 'unauthorized') throw e; }
  }
  const overlay = await showSignIn();
  try {
    const info = await api.me();
    await greet(info.me.name);
    return info;
  } finally {
    overlay.remove();
    document.body.classList.remove('is-locked');
  }
}

export async function signOut() {
  try { await api.signOut(); } catch { /* token may already be gone */ }
  clearToken();
  location.reload();
}

async function greet(name) {
  const g = h('div', { class: 'greeting', role: 'status' }, t(`Hej ${name} ♥`, `Hi ${name} ♥`));
  document.body.append(g);
  await sleep(isReduced() ? 300 : 650);
  g.remove();
}

function pwField(id, labelKids, autocomplete, helpKids) {
  const input = h('input', { id, class: 'input', type: 'password', autocomplete, minlength: '12', required: true, 'aria-describedby': helpKids ? `${id}-help` : null });
  const toggle = h('button', { type: 'button', 'aria-controls': id, onclick: () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    toggle.textContent = show ? t('Skjul', 'Hide') : t('Vis', 'Show');
  } }, t('Vis', 'Show'));
  return {
    input,
    el: h('div', { class: 'field' },
      h('label', { for: id }, labelKids),
      h('div', { class: 'pw' }, input, toggle),
      helpKids ? h('p', { class: 'help', id: `${id}-help` }, helpKids) : null),
  };
}

const busy = (form, on) => {
  form.querySelectorAll('button, input').forEach((el) => { el.disabled = on; });
  form.classList.toggle('is-busy', on);
};

async function showSignIn() {
  let status = {};
  try { status = (await api.status()) || {}; } catch { /* offline: still show the form */ }
  const unclaimed = ['him', 'her'].filter((w) => status[w]);
  let notice = null;
  try {
    if (sessionStorage.getItem('jul.notice') === 'unauthorized') notice = errText({ code: 'unauthorized' });
    sessionStorage.removeItem('jul.notice');
  } catch { /* ignore */ }

  return new Promise((resolve) => {
    const box = h('div', { class: 'auth card', 'aria-live': 'polite' });
    const overlay = h('div', { class: 'auth-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('Log ind', 'Sign in') },
      langButton('gloss-toggle--corner'),
      h('div', { class: 'auth-wrap' }, box));
    const done = (token) => { setToken(token); resolve(overlay); };
    const head = (title, lead) => [
      icon('i-heart', 'auth__heart icon-heart'),
      h('h1', {}, title),
      h('p', { class: 'auth__lead' }, lead),
    ];

    function renderSignIn(msg) {
      const pw = pwField('pw', t('Din adgangskode', 'Your password'), 'current-password');
      const err = h('p', { class: 'err', role: 'alert' }, msg || '');
      const form = h('form', { novalidate: true },
        pw.el, err,
        h('button', { class: 'btn btn--primary', type: 'submit' }, t('Lås op', 'Unlock')));
      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        err.replaceChildren();
        if (!pw.input.value) return;
        busy(form, true);
        try { done(await api.signIn(pw.input.value)); }
        catch (e) {
          err.textContent = errText(e);
          if (!isReduced()) { pw.input.classList.remove('is-shaking'); void pw.input.offsetWidth; pw.input.classList.add('is-shaking'); }
          busy(form, false);
          pw.input.select();
        }
      });
      box.replaceChildren(
        ...head(t('Velkommen hjem', 'Welcome home'), t('Vores Julekalender', 'Our Christmas Calendar')),
        form,
        h('p', { class: 'auth__foot' }, t('Lagt på hjemmeskærmen? Så skal du logge ind én gang dér også.', 'Added to your home screen? Sign in there once too.')),
        unclaimed.length
          ? h('p', { class: 'auth__foot' }, h('button', { class: 'link', type: 'button', onclick: () => renderClaim() }, t('Første gang her? Vælg din adgangskode', 'First time here? Choose your password')))
          : null);
      pw.input.focus();
    }

    function renderClaim() {
      const cities = CITY();
      const radios = unclaimed.flatMap((w) => [
        h('input', { type: 'radio', name: 'who', id: `who-${w}`, value: w, checked: unclaimed.length === 1 }),
        h('label', { for: `who-${w}` }, t(`Jeg er i ${cities[w][0]}`, `I’m in ${cities[w][0]}`), h('small', {}, cities[w][1])),
      ]);
      const p1 = pwField('pw1', t('Vælg din adgangskode', 'Choose your password'), 'new-password',
        [t('Mindst 12 tegn. Tip: 3–4 tilfældige ord, fx »kakao sne lygte vinter«. ', 'At least 12 characters. Tip: 3–4 random words, e.g. “cocoa snow lantern winter”. '), h('b', { id: 'pw-count' }, '0 / 12')]);
      const p2 = pwField('pw2', t('Gentag adgangskoden', 'Repeat password'), 'new-password');
      const err = h('p', { class: 'err', role: 'alert' });
      const submit = h('button', { class: 'btn btn--primary', type: 'submit', disabled: true }, t('Gem og gå ind', 'Save and enter'));
      const form = h('form', { novalidate: true },
        h('fieldset', { class: 'choice' }, h('legend', {}, t('Hvor er du?', 'Where are you?')), radios),
        p1.el, p2.el, err,
        h('p', { class: 'help' }, t('Skriv den ned et sikkert sted — den kan ikke gendannes herfra.', 'Write it down somewhere safe — it can’t be recovered from here.')),
        submit);
      const picked = () => form.querySelector('input[name=who]:checked')?.value;
      const validate = () => {
        const a = p1.input.value, b = p2.input.value;
        $('#pw-count', form).textContent = `${Math.min(a.length, 99)} / 12`;
        err.textContent = b && a !== b ? t('De to adgangskoder er ikke ens.', 'The two passwords don’t match.') : '';
        submit.disabled = !(picked() && a.length >= 12 && a === b);
      };
      form.addEventListener('input', validate);
      form.addEventListener('change', validate);
      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        if (submit.disabled) return;
        err.replaceChildren();
        busy(form, true);
        try { done(await api.claim(picked(), p1.input.value)); }
        catch (e) {
          busy(form, false);
          err.textContent = errText(e);
          if (codeOf(e) === 'already_claimed') setTimeout(() => { unclaimed.splice(unclaimed.indexOf(picked()), 1); renderSignIn(); }, 1500);
          validate();
        }
      });
      box.replaceChildren(
        ...head(t('Vores Julekalender', 'Our Christmas Calendar'), t('Første gang her?', 'First time here?')),
        form,
        h('p', { class: 'auth__foot' }, t('Har du allerede en adgangskode? ', 'Already have a password? '), h('button', { class: 'link', type: 'button', onclick: () => renderSignIn() }, t('Log ind', 'Sign in'))));
      (unclaimed.length === 1 ? p1.input : form.querySelector('input[name=who]'))?.focus();
    }

    document.body.classList.add('is-locked');
    document.body.append(overlay);
    renderSignIn(notice || '');
  });
}
