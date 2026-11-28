// Thin fetch wrapper around the passphrase-gated jul_* RPCs. No supabase-js needed.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, PHOTO_BUCKET } from './config.js';

const TOKEN_KEY = 'jul.token';
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => localStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export class ApiError extends Error {
  constructor(code, status) { super(code); this.code = code; this.status = status; }
}

// Danish-first, English in brackets where it helps her/him.
export const ERROR_TEXT = {
  network: 'Ingen forbindelse — prøv igen om lidt.',
  unauthorized: 'Du er blevet logget ud. Log ind igen.',
  bad_passphrase: 'Forkert adgangskode — prøv igen.',
  weak_passphrase: 'Adgangskoden skal være mindst 12 tegn (og forskellig fra din partners).',
  already_claimed: 'Den person har allerede valgt en adgangskode.',
  bad_identity: 'Ukendt person.',
  locked: 'Lågen er stadig låst.',
  not_ready: 'Kommer snart — der bliver stadig skrevet på den.',
  not_opened: 'Åbn lågen først.',
  not_editable: 'Lågen er allerede åbnet og kan ikke ændres.',
  no_such_door: 'Den låge findes ikke.',
  test_session_read_only: 'Testur: kun læsning.',
  bad_name: 'Skriv dit navn (højst 40 tegn).',
  upload_failed: 'Billedet kunne ikke uploades.',
  bad_image: 'Vælg venligst et JPG-billede.',
};
export const errorText = (e) => ERROR_TEXT[e?.code] || 'Noget gik galt — prøv igen.';

export async function rpc(fn, args = {}) {
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
  } catch {
    throw new ApiError('network', 0);
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const code = (data && data.message) || `http_${res.status}`;
    if (code === 'unauthorized') clearToken();
    throw new ApiError(code, res.status);
  }
  return data;
}

// Every signed-in RPC takes p_token first.
export const authed = (fn, args = {}) => rpc(fn, { p_token: getToken(), ...args });

export const api = {
  status: () => rpc('jul_status'),
  signIn: (pass) => rpc('jul_sign_in', { p_pass: pass }),
  claim: (who, pass) => rpc('jul_claim', { p_who: who, p_pass: pass }),
  signOut: () => authed('jul_sign_out'),
  me: () => authed('jul_me'),
  calendar: () => authed('jul_calendar'),
  open: (door) => authed('jul_open', { p_door: door }),
  reply: (door, kind, body = null, photoPath = null) =>
    authed('jul_reply', { p_door: door, p_kind: kind, p_body: body, p_photo_path: photoPath }),
  writing: () => authed('jul_writing'),
  setName: (name) => authed('jul_set_name', { p_name: name }),
  // Full-replace: always send every field.
  save: (door, fields) => authed('jul_save', { p_door: door, p: fields }),
};

export const photoUrl = (path) =>
  `${SUPABASE_URL}/storage/v1/object/public/${PHOTO_BUCKET}/${path}`;

// Insert-only bucket: path must be <uuid>.jpg|webp, content-type image/jpeg|webp, no upsert.
export async function uploadPhoto(path, blob) {
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/storage/v1/object/${PHOTO_BUCKET}/${path}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, 'Content-Type': blob.type || 'image/jpeg' },
      body: blob,
    });
  } catch {
    throw new ApiError('network', 0);
  }
  if (!res.ok) throw new ApiError('upload_failed', res.status);
  return path;
}
