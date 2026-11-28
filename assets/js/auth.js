// Sign-in / first-time claim overlay. One passphrase per person; the passphrase decides who you are.
import { api, getToken, setToken, clearToken, errorText } from './api.js';
import { h } from './util.js';

const WHO_LABEL = { him: 'Ham — Des Moines', her: 'Hende — København' };

// Resolves to jul_me(): { me:{id,name,tz,city,lat,lon}, partner:{...}, test_clock }
export async function ensureSignedIn() {
  if (getToken()) {
    try { return await api.me(); }
    catch (e) { if (e.code !== 'unauthorized') throw e; }
  }
  await showSignIn();
  return api.me();
}

export async function signOut() {
  try { await api.signOut(); } catch { /* token may already be gone */ }
  clearToken();
  location.reload();
}

async function showSignIn() {
  let status = {};
  try { status = (await api.status()) || {}; } catch { /* offline: still show the form */ }
  const unclaimed = Object.keys(status).filter((k) => status[k]);

  return new Promise((resolve) => {
    const done = (token) => { setToken(token); overlay.remove(); document.body.classList.remove('is-locked'); resolve(); };

    // --- returning: one password field
    const passInput = h('input', { type: 'password', name: 'pass', autocomplete: 'current-password', required: true, class: 'field__input' });
    const signErr = h('p', { class: 'form-error', role: 'alert' });
    const signForm = h('form', { class: 'signin__form' },
      h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Din adgangskode'), passInput),
      h('button', { type: 'submit', class: 'btn btn--primary btn--block' }, 'Log ind'),
      signErr);
    signForm.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      signErr.textContent = '';
      busy(signForm, true);
      try { done(await api.signIn(passInput.value)); }
      catch (e) { signErr.textContent = errorText(e); passInput.select(); }
      finally { busy(signForm, false); }
    });

    // --- first time: pick an UNCLAIMED identity + set a password
    let first = null;
    if (unclaimed.length) {
      const radios = unclaimed.map((who, i) =>
        h('label', { class: 'choice' },
          h('input', { type: 'radio', name: 'who', value: who, required: true, checked: unclaimed.length === 1 && i === 0 }),
          h('span', {}, WHO_LABEL[who] || who)));
      const p1 = h('input', { type: 'password', autocomplete: 'new-password', minlength: '12', required: true, class: 'field__input' });
      const p2 = h('input', { type: 'password', autocomplete: 'new-password', minlength: '12', required: true, class: 'field__input' });
      const firstErr = h('p', { class: 'form-error', role: 'alert' });
      const claimForm = h('form', { class: 'signin__form' },
        h('fieldset', { class: 'choices' }, h('legend', { class: 'field__label' }, 'Hvem er du?'), radios),
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Vælg en adgangskode'), p1),
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Gentag adgangskoden'), p2),
        h('p', { class: 'field__hint' }, 'Mindst 12 tegn. Tip: 3–4 tilfældige ord, fx “gran-kakao-sne-lys”. Den er kun din — del den ikke.'),
        h('button', { type: 'submit', class: 'btn btn--primary btn--block' }, 'Gem og log ind'),
        firstErr);
      claimForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        firstErr.textContent = '';
        const who = claimForm.querySelector('input[name=who]:checked')?.value;
        if (p1.value !== p2.value) { firstErr.textContent = 'De to adgangskoder er ikke ens.'; return; }
        busy(claimForm, true);
        try { done(await api.claim(who, p1.value)); }
        catch (e) { firstErr.textContent = errorText(e); }
        finally { busy(claimForm, false); }
      });
      first = h('details', { class: 'signin__first', open: unclaimed.length === 2 },
        h('summary', {}, 'Første gang her? Vælg din adgangskode'), claimForm);
    }

    const overlay = h('div', { class: 'signin', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'signin-title' },
      h('div', { class: 'signin__card' },
        h('div', { class: 'signin__ornament', 'aria-hidden': 'true' }),
        h('h1', { id: 'signin-title', class: 'signin__title' }, 'Vores Julekalender'),
        h('p', { class: 'signin__sub' }, 'Des Moines ♥ København'),
        signForm,
        first));
    document.body.classList.add('is-locked');
    document.body.append(overlay);
    (unclaimed.length === 2 ? overlay.querySelector('input[name=who]') : passInput)?.focus();
  });
}

function busy(form, on) {
  form.querySelectorAll('button, input').forEach((el) => { el.disabled = on; });
  form.classList.toggle('is-busy', on);
}
