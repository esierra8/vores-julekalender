# Vores Julekalender — Adversarial Technical Review

Reviewed: Fri Nov 27 2026, 18:10 CST (Sat 01:10 CET)
Scope: technical plan only (UI/UX is a separate session). Nothing has been built or provisioned.

---

## 1. Verdict

**PASS WITH CHANGES**

The plan holds up: GitHub Pages plus Supabase, with every read and write going through `security definer` RPCs and the date gate checked on the server. It will work for two people and costs nothing. Two findings must change before building:

1. **The deadline is a day earlier than planned.** Her door 0 unlocks at Copenhagen midnight, which is **Sat Nov 28, 17:00 CST**, about 23 hours from the time of review.
2. **A shared passphrase plus a "who am I" picker breaks the no-peeking promise in one click.** Either person can pick the other identity, open the write page, and read every door written for themselves. The fix is a passphrase per person, where the passphrase itself determines who you are. This is just as easy for the users and costs no extra code.

Everything else below is a severity-ranked fix that slots into the build sequence in section 3.

---

## 2. Issues found

| # | Severity | Issue | Fix |
|---|---|---|---|
| C1 | **Critical** | **The deadline is Saturday, not Sunday.** Doors unlock at the *recipient's* midnight. Her door 0 (Nov 29) unlocks Sun 00:00 Europe/Copenhagen, which is **Sat Nov 28 17:00 America/Chicago**. His door 0 unlocks Sun 00:00 CST (07:00 CPH). She has to *write* his door 0 before then, so the write page must be live while it's still Saturday evening in Copenhagen, around Sat 12:00 CST. | Re-plan around these times. **Target: MVP live by Sat Nov 28 12:00 CST.** He writes her door 0 by 17:00 CST. She writes his by Sat 24:00 CST (Sun 07:00 CPH). If a door is unlocked before its content exists, `jul_open` refuses with `not_ready` and nothing is recorded (see H3), so a late note degrades gracefully. |
| C2 | **Critical** | **The "who am I" picker leaks every surprise.** With one shared passphrase, picking the other identity opens their write page, which by design shows every door written *for you*: future notes, gift hints, date ideas. This takes one click, not dev tools, so the honor system doesn't cover it. | **One passphrase per person, no picker.** `jul_sign_in(passphrase)` works out who you are from which hash matches. First visit: a "First time here? Set your password" flow calls `jul_claim(who, passphrase)`, which only succeeds while that identity is still unclaimed. He claims "him" right after deploy and sends her the link to claim "her". Neither passphrase ever goes through chat, the repo or SQL files. To reset: `update jul.people set pass_hash = null where id = 'her';` in the Supabase SQL editor. |
| H1 | High | **Secrets ending up in the public repo or chat.** A bcrypt hash committed in a migration or seed can be cracked offline. A passphrase typed into chat for Claude to `execute_sql` breaks the user's "never through chat" rule. | Migrations and seeds contain **no** hashes and no personal notes, only schema and generic seed content. Passphrases are set only through the claim flow in the browser. |
| H2 | High | **Testing future dates has no safe path.** A global fake clock would unlock future doors for the real users once the site is live. Testing as a real person also writes `opened_at` (it burns the "first open") and shows the tester the content. | **Per-session test clock.** `jul.sessions.fake_now` can only be set through SQL, for one token. A session with `fake_now` is automatically **dry-run**: `jul_open` doesn't persist `opened_at`, and `jul_reply` / `jul_save` are rejected. The UI shows a red "TEST CLOCK" banner when `test_clock` is true. After content is written, test only as **"her"**, since he wrote her content and testing doesn't spoil it. Go-live checklist: `delete from jul.sessions where fake_now is not null;` |
| H3 | High | **Edits after opening, and empty doors at unlock.** A writer could change a note after the recipient has read it. A door could also unlock with no content, which wastes the click-to-open moment. | `jul_save` only updates rows where `opened_at is null`, so content freezes once opened. `jul_open` raises `not_ready` if `note` is empty, and the calendar sends `ready: false` so the UI can show "kommer snart" (coming soon) instead of an openable door. |
| M1 | Medium | **Photo privacy without real auth.** Signed URLs need either a service role, meaning an Edge Function and a second hop with expiring URLs, or a public bucket. iPhone photos are 3–6 MB, may be HEIC, and carry **GPS EXIF**. Supabase image transformations are not available on the Free plan. | **Public bucket `jul-photos`, unguessable paths, insert-only.** Paths are `crypto.randomUUID() + '.jpg'` (122 bits of randomness) and are only ever returned by passphrase-gated RPCs. There's no SELECT policy, so the bucket can't be listed, and no UPDATE/DELETE policy, so nothing can be overwritten or deleted. Plain uploads need only INSERT. Bucket limits: 5 MB, `image/jpeg` and `image/webp` only. **Resize and re-encode on the client:** `createImageBitmap(file, {imageOrientation:'from-image'})`, draw to a canvas with the long side ≤ 1600 px, then `toBlob('image/jpeg', 0.82)`. This produces files of about 200–400 KB, **strips EXIF/GPS**, and fixes rotation. iOS Safari hands over JPEG/decodable HEIC. If decoding fails (HEIC in desktop Chrome), show "please pick a JPG". Accepted risk: anyone with the public key could upload junk files. If that ever happens, the upgrade is an Edge Function that mints signed upload URLs. |
| M2 | Medium | **Realtime won't work under this design.** `postgres_changes` follows RLS, and anon has no table access by design. Broadcast channels would add a second, unauthenticated surface. | **Use polling, not Realtime.** Call `jul_calendar` every 60 s while `document.visibilityState === 'visible'`, immediately on `visibilitychange`, and once at the next `unlocks_at` boundary through `setTimeout`. That keeps the "opened together" glow and midnight unlocks live with no new infrastructure. Load is about 2 people × 1 call/min, which is negligible. |
| M3 | Medium | **Seed content is pointed the wrong way.** "Danish tradition of the day" and "Danish word of the day" are teaching moments for **him**. Sending her generic Danish Christmas facts tells a Dane about her own Christmas. | Key seeds by **(recipient, door)**. His calendar gets Danish traditions and words. Hers gets a mirror, such as American/Iowa Christmas traditions and English or Midwest words, or lines written in his voice like "the Danish word I learned this week". The schema supports either. **The exact framing is for the UI/UX session and the user to decide.** The build only has to keep `jul.seeds` per recipient. |
| M4 | Medium | **Supabase Free plan gotchas.** (a) Free projects pause after about 7 days of low activity. Daily use in December prevents this, but it *will* pause in early January. Current docs give a restore window of up to a year. (b) There are 2 active free projects per org. (c) Egress is 5 GB shared across the org, storage 1 GB, database 500 MB, all far above what this needs. | Create a **new dedicated project** (`vores-julekalender`, region `eu-central-1`). Confirm the $0 cost through the MCP `get_cost` → `confirm_cost`. If the org already has 2 active projects, all objects are namespaced (`jul` schema, `jul_*` RPCs, `jul-photos` bucket) so they can safely live in an existing project instead. Before Jan 1, add a **"Gem vores jul" (save our Christmas) export**: `jul_export` returns all doors and replies as JSON, the page downloads that plus the photos, and the keepsake no longer depends on the project. |
| M5 | Medium | **`security definer` pitfalls.** (a) Supabase installs `pgcrypto` in the `extensions` schema, so with `search_path = ''`, `crypt()` must be written `extensions.crypt`. (b) Postgres grants EXECUTE to PUBLIC on new functions, so private helpers have to have it revoked. (c) Tables sitting in `public` would be reachable through REST and GraphQL if RLS were ever misconfigured. | Put all tables and helpers in a **non-exposed schema `jul`** (never add it to the Data API's exposed schemas), with schema USAGE revoked from anon. Only the `public.jul_*` RPCs are callable. Every function uses `set search_path = ''` and fully qualified names. Run `get_advisors` (security) after migrating. |
| M6 | Medium | **The builder can leak content.** Any `execute_sql` that selects `jul.doors` content with `recipient_id = 'him'` prints her notes into *his* Claude chat. | Rule for every build or debug session: **never select `note`, `gift_hint`, `date_idea`, `task`, `memory_caption` or `photo_path` for recipient `'him'`.** Debug with counts and `note is not null` booleans only. |
| L1 | Low | **GitHub Pages behaviour.** Responses are cached for about 10 minutes (`max-age=600`). Jekyll ignores underscore files. SPA deep links return 404. | Two real pages (`index.html`, `write.html`), so there's no SPA routing. Add `.nojekyll`. Use relative asset paths, because the site lives under `/<repo>/`. Bump `?v=N` on the CSS and the entry `<script type="module">` on each deploy. **RPC changes are additive only** (new functions, or new parameters with defaults), so a stale cached client never breaks. |
| L2 | Low | **Client clock tampering.** | Not a risk, since the server decides `unlocked`. The client only shows countdowns, using `offset = server_now − Date.now()` from each response. |
| L3 | Low | **Daylight saving time.** | No transitions fall between Nov 29 and Dec 24 for either zone (the US switched Nov 1, the EU Oct 25), so the gap stays 7 h. Still use IANA zone names in `jul.people.tz`, never fixed offsets. |
| L4 | Low | **XSS through notes or replies.** | Render all user text with `textContent`, never `innerHTML`. Line breaks come from CSS `white-space: pre-wrap`. |
| L5 | Low | **Lost sign-ins on iOS.** Safari can drop site storage for a site not visited in 7 days. "Add to Home Screen" apps have their own separate storage. | The token lives in `localStorage`. On an `unauthorized` error, clear it and show sign-in again, so losing it costs one re-entry of the passphrase. Mention that the home-screen icon needs its own sign-in. |
| L6 | Low | **Brute force and DoS.** The public key is in the repo, and the RPCs are reachable by anyone. | bcrypt (cost 10) plus a required minimum of 12 characters (suggest 3–4 random words) makes online guessing hopeless. Skip rate limiting: in Postgres it adds state and lockout risk for no real gain here. Accepted: someone could hammer sign-in to slow the free instance. |
| L7 | Low | **Supabase key format.** New projects issue `sb_publishable_…` keys, and older supabase-js versions assume a JWT anon key. | Use supabase-js from jsDelivr ESM, **pinned to the exact latest 2.x version on npm at build time** (`https://cdn.jsdelivr.net/npm/@supabase/supabase-js@<exact>/+esm`). The very first build step is a smoke test: call `jul_me` with a random UUID and expect an `unauthorized` error, not a 401. |
| L8 | Low | **After Dec 24.** | Doors never relock. `unlocked` stays true forever, and replies stay allowed. The export (M4) is the long-term archive. |

### Defensible as is
- **Static hosting with no build step.** Plain HTML, CSS and ES modules on Pages is the right call under a 1-day deadline. Vite would add a build and a deploy pipeline for no benefit.
- **Date gate inside the RPC.** `now() >= (unlock_date::timestamp AT TIME ZONE recipient_tz)` is correct, and immune to the client's clock.
- **Mirrored ownership.** The writer comes from the token, never from a parameter. `jul_writing` and `jul_save` filter on `recipient = partner(me) AND writer = me`. No RPC can return a door where `recipient = me` unless it is unlocked *and* opened through `jul_open`.

---

## 3. Revised final implementation plan

### 3.1 Stack
- **Frontend:** plain HTML, CSS and ES modules, with no bundler. supabase-js pinned through jsDelivr ESM. Hosted on GitHub Pages from `main` / root of a public repo `vores-julekalender`.
- **Backend:** a new Supabase project on the Free plan in `eu-central-1`. All logic is in Postgres RPCs, with no Edge Functions and no Realtime.
- **Auth:** a passphrase per person, which yields an opaque session token (uuid) kept in `localStorage['jul.token']`. Every RPC takes `p_token`.
- **Media:** the public Storage bucket `jul-photos`, with UUID filenames, insert-only, and client-side resize to JPEG.

### 3.2 File structure
```
vores-julekalender/
├── index.html              # calendar: sign-in/claim overlay, header (two clocks + distance), 25 doors, door modal
├── write.html              # "Skriv til hende / ham": list of the 25 partner doors + editor
├── .nojekyll
├── assets/
│   ├── css/app.css
│   └── js/
│       ├── config.js       # SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, PHOTO_BUCKET, VERSION
│       ├── api.js          # createClient, token storage, rpc() wrapper, error-code mapping, photoUrl(path)
│       ├── calendar.js     # render grid, polling, unlock timers, open flow, replies
│       ├── write.js        # door list, editor, autosave-draft (localStorage), save
│       ├── photo.js        # pick → resize/re-encode → upload → returns path
│       └── header.js       # Intl clocks for America/Chicago + Europe/Copenhagen, distance (7,172 km)
├── supabase/
│   ├── migrations/
│   │   ├── 0001_schema.sql
│   │   ├── 0002_rpc.sql
│   │   └── 0003_storage.sql
│   └── seed/
│       ├── 0001_base.sql   # people (no hashes), days, empty door rows
│       └── 0002_seeds.sql  # per-recipient traditions / words (generic, public-safe)
└── README.md               # setup, reset-passphrase SQL, test-clock SQL, go-live checklist, content-privacy rule (M6)
```

### 3.3 SQL — `0001_schema.sql`
```sql
create extension if not exists pgcrypto with schema extensions;

create schema if not exists jul;                       -- never add to Data API exposed schemas
revoke all on schema jul from public, anon, authenticated;

create table jul.people (
  id           text primary key check (id in ('him','her')),
  display_name text not null,
  tz           text not null,                          -- IANA name
  city         text not null,
  lat          double precision not null,
  lon          double precision not null,
  pass_hash    text                                    -- null until claimed via jul_claim
);

create table jul.sessions (
  token      uuid primary key default gen_random_uuid(),
  person_id  text not null references jul.people(id),
  fake_now   timestamptz,                              -- TEST ONLY; set via SQL; implies dry-run
  created_at timestamptz not null default now(),
  last_seen  timestamptz not null default now()
);

create table jul.days (
  door_no       int primary key check (door_no between 0 and 24),
  unlock_date   date not null unique,
  kind          text not null check (kind in ('daily','sunday','finale')),
  advent_sunday int  check (advent_sunday between 1 and 4),
  default_extra text not null check (default_extra in ('tradition','memory','task','none'))
);

create table jul.seeds (                                -- pre-written, per recipient
  recipient_id       text references jul.people(id),
  door_no            int  references jul.days(door_no),
  tradition_title    text,
  tradition_body     text,
  word               text,
  word_translation   text,
  word_pronunciation text,
  primary key (recipient_id, door_no)
);

create table jul.doors (
  recipient_id   text not null references jul.people(id),
  door_no        int  not null references jul.days(door_no),
  writer_id      text not null references jul.people(id),
  note           text check (char_length(note) <= 4000),
  extra_kind     text check (extra_kind in ('tradition','memory','task')),  -- null = use days.default_extra
  memory_caption text check (char_length(memory_caption) <= 500),
  photo_path     text check (photo_path ~ '^[0-9a-f-]{36}\.(jpg|webp)$'),
  task           text check (char_length(task) <= 500),
  gift_hint      text check (char_length(gift_hint) <= 500),
  date_idea      text check (char_length(date_idea) <= 500),
  updated_at     timestamptz not null default now(),
  opened_at      timestamptz,
  primary key (recipient_id, door_no),
  check (writer_id <> recipient_id)
);

create table jul.replies (
  id           bigint generated always as identity primary key,
  recipient_id text not null,
  door_no      int  not null,
  author_id    text not null references jul.people(id),
  kind         text not null check (kind in ('heart','text','photo')),
  body         text check (char_length(body) <= 2000),
  photo_path   text check (photo_path ~ '^[0-9a-f-]{36}\.(jpg|webp)$'),
  created_at   timestamptz not null default now(),
  foreign key (recipient_id, door_no) references jul.doors(recipient_id, door_no),
  check (kind = 'heart'
      or (kind = 'text'  and body is not null)
      or (kind = 'photo' and photo_path is not null))
);

-- Defence in depth: RLS on, no policies (schema is unreachable anyway).
alter table jul.people   enable row level security;
alter table jul.sessions enable row level security;
alter table jul.days     enable row level security;
alter table jul.seeds    enable row level security;
alter table jul.doors    enable row level security;
alter table jul.replies  enable row level security;
```

### 3.4 SQL — `0002_rpc.sql`
Private helpers are in `jul`. Only the `public.jul_*` functions are callable by anon.

```sql
-- ---------- private helpers ----------
create or replace function jul.partner(p text) returns text
language sql immutable set search_path = '' as $$
  select case p when 'him' then 'her' when 'her' then 'him' end $$;

create or replace function jul.session(p_token uuid) returns jul.sessions
language plpgsql set search_path = '' as $$
declare s jul.sessions;
begin
  update jul.sessions set last_seen = now() where token = p_token returning * into s;
  if s.token is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  return s;
end $$;

create or replace function jul.unlocks_at(p_person text, p_door int) returns timestamptz
language sql stable set search_path = '' as $$
  select (d.unlock_date::timestamp at time zone p.tz)
  from jul.days d, jul.people p where d.door_no = p_door and p.id = p_person $$;

create or replace function jul.door_content(p_recipient text, p_door int) returns json
language sql stable set search_path = '' as $$
  select json_build_object(
    'door_no', d.door_no, 'note', d.note,
    'extra_kind', coalesce(d.extra_kind, nullif(dy.default_extra, 'none')),
    'memory_caption', d.memory_caption, 'photo_path', d.photo_path, 'task', d.task,
    'gift_hint', d.gift_hint, 'date_idea', d.date_idea, 'opened_at', d.opened_at,
    'seed', (select json_build_object('tradition_title', s.tradition_title, 'tradition_body', s.tradition_body,
                                      'word', s.word, 'word_translation', s.word_translation,
                                      'word_pronunciation', s.word_pronunciation)
             from jul.seeds s where s.recipient_id = p_recipient and s.door_no = p_door),
    'replies', coalesce((select json_agg(json_build_object('id', r.id, 'kind', r.kind, 'body', r.body,
                                         'photo_path', r.photo_path, 'created_at', r.created_at)
                                         order by r.created_at)
                         from jul.replies r where r.recipient_id = p_recipient and r.door_no = p_door), '[]'::json))
  from jul.doors d join jul.days dy on dy.door_no = d.door_no
  where d.recipient_id = p_recipient and d.door_no = p_door $$;
-- Client display rule: extra_kind 'memory' with no photo_path and no caption → fall back to seed tradition.

-- ---------- public API ----------
create or replace function public.jul_claim(p_who text, p_pass text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_token uuid;
begin
  if p_who not in ('him','her') then raise exception 'bad_identity'; end if;
  if char_length(coalesce(p_pass, '')) < 12 then raise exception 'weak_passphrase'; end if;
  if exists (select 1 from jul.people where id <> p_who and pass_hash is not null
             and pass_hash = extensions.crypt(p_pass, pass_hash)) then
    raise exception 'weak_passphrase';                 -- must differ from partner's
  end if;
  update jul.people set pass_hash = extensions.crypt(p_pass, extensions.gen_salt('bf', 10))
   where id = p_who and pass_hash is null;
  if not found then raise exception 'already_claimed'; end if;
  insert into jul.sessions(person_id) values (p_who) returning token into v_token;
  return v_token;
end $$;

create or replace function public.jul_sign_in(p_pass text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_who text; v_token uuid;
begin
  select id into v_who from jul.people
   where pass_hash is not null and pass_hash = extensions.crypt(p_pass, pass_hash);
  if v_who is null then raise exception 'bad_passphrase'; end if;
  insert into jul.sessions(person_id) values (v_who) returning token into v_token;
  return v_token;
end $$;

create or replace function public.jul_sign_out(p_token uuid) returns void
language sql security definer set search_path = '' as $$
  delete from jul.sessions where token = p_token $$;

create or replace function public.jul_status() returns json       -- pre-auth: which identities are unclaimed
language sql security definer set search_path = '' as $$
  select json_object_agg(id, pass_hash is null) from jul.people $$;

create or replace function public.jul_me(p_token uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare s jul.sessions := jul.session(p_token);
begin
  return json_build_object(
    'me',      (select json_build_object('id', id, 'name', display_name, 'tz', tz, 'city', city, 'lat', lat, 'lon', lon)
                from jul.people where id = s.person_id),
    'partner', (select json_build_object('id', id, 'name', display_name, 'tz', tz, 'city', city, 'lat', lat, 'lon', lon)
                from jul.people where id = jul.partner(s.person_id)),
    'test_clock', s.fake_now is not null);
end $$;

create or replace function public.jul_calendar(p_token uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare s jul.sessions := jul.session(p_token);
        v_me text := s.person_id; v_now timestamptz := coalesce(s.fake_now, now());
begin
  return json_build_object(
    'server_now', v_now, 'test_clock', s.fake_now is not null,
    'doors', (select json_agg(json_build_object(
        'door_no', d.door_no, 'unlock_date', d.unlock_date, 'kind', d.kind, 'advent_sunday', d.advent_sunday,
        'unlocks_at', jul.unlocks_at(v_me, d.door_no),
        'unlocked', v_now >= jul.unlocks_at(v_me, d.door_no),
        'ready', mine.note is not null,
        'opened_at', mine.opened_at,
        'partner_opened_at', theirs.opened_at,                   -- drives "opened together" glow
        'content', case when mine.opened_at is not null then jul.door_content(v_me, d.door_no) end)
        order by d.door_no)
      from jul.days d
      join jul.doors mine   on mine.recipient_id = v_me                   and mine.door_no = d.door_no
      join jul.doors theirs on theirs.recipient_id = jul.partner(v_me)    and theirs.door_no = d.door_no));
end $$;

create or replace function public.jul_open(p_token uuid, p_door int) returns json
language plpgsql security definer set search_path = '' as $$
declare s jul.sessions := jul.session(p_token); v jul.doors;
begin
  select * into v from jul.doors where recipient_id = s.person_id and door_no = p_door for update;
  if not found then raise exception 'no_such_door'; end if;
  if coalesce(s.fake_now, now()) < jul.unlocks_at(s.person_id, p_door) then raise exception 'locked'; end if;
  if v.note is null then raise exception 'not_ready'; end if;
  if v.opened_at is null and s.fake_now is null then              -- test sessions are dry-run
    update jul.doors set opened_at = now() where recipient_id = s.person_id and door_no = p_door;
  end if;
  return jul.door_content(s.person_id, p_door);
end $$;

create or replace function public.jul_reply(p_token uuid, p_door int, p_kind text,
                                            p_body text default null, p_photo_path text default null) returns json
language plpgsql security definer set search_path = '' as $$
declare s jul.sessions := jul.session(p_token);
begin
  if s.fake_now is not null then raise exception 'test_session_read_only'; end if;
  if not exists (select 1 from jul.doors where recipient_id = s.person_id and door_no = p_door
                 and opened_at is not null) then raise exception 'not_opened'; end if;
  insert into jul.replies(recipient_id, door_no, author_id, kind, body, photo_path)
  values (s.person_id, p_door, s.person_id, p_kind, nullif(btrim(p_body), ''), p_photo_path);
  return jul.door_content(s.person_id, p_door);
end $$;

create or replace function public.jul_writing(p_token uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare s jul.sessions := jul.session(p_token); v_to text := jul.partner(s.person_id);
begin
  return json_build_object(
    'server_now', coalesce(s.fake_now, now()), 'recipient', v_to,
    'doors', (select json_agg(json_build_object(
        'door_no', d.door_no, 'unlock_date', dy.unlock_date, 'kind', dy.kind,
        'advent_sunday', dy.advent_sunday, 'default_extra', dy.default_extra,
        'unlocks_at', jul.unlocks_at(v_to, d.door_no),
        'editable', d.opened_at is null,
        'content', jul.door_content(v_to, d.door_no))            -- includes partner's replies
        order by d.door_no)
      from jul.doors d join jul.days dy on dy.door_no = d.door_no
      where d.recipient_id = v_to and d.writer_id = s.person_id));
end $$;

create or replace function public.jul_save(p_token uuid, p_door int, p jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare s jul.sessions := jul.session(p_token); v_to text := jul.partner(s.person_id);
begin
  if s.fake_now is not null then raise exception 'test_session_read_only'; end if;
  update jul.doors set
    note           = nullif(btrim(p->>'note'), ''),
    extra_kind     = nullif(p->>'extra_kind', ''),
    memory_caption = nullif(btrim(p->>'memory_caption'), ''),
    photo_path     = nullif(p->>'photo_path', ''),
    task           = nullif(btrim(p->>'task'), ''),
    gift_hint      = nullif(btrim(p->>'gift_hint'), ''),
    date_idea      = nullif(btrim(p->>'date_idea'), ''),
    updated_at     = now()
  where recipient_id = v_to and door_no = p_door and writer_id = s.person_id and opened_at is null;
  if not found then raise exception 'not_editable'; end if;    -- already opened, or not your door
  return jul.door_content(v_to, p_door);
end $$;
-- Full-replace semantics: the client always sends every field.

-- Phase 3 (before Jan 1): public.jul_export(p_token uuid) returns json — both calendars, all content + replies,
-- callable only when now() >= '2026-12-24' in the caller's tz (no early peeking via export).

-- ---------- privileges ----------
revoke execute on all functions in schema jul from public, anon, authenticated;
revoke execute on function
  public.jul_claim(text,text), public.jul_sign_in(text), public.jul_sign_out(uuid), public.jul_status(),
  public.jul_me(uuid), public.jul_calendar(uuid), public.jul_open(uuid,int),
  public.jul_reply(uuid,int,text,text,text), public.jul_writing(uuid), public.jul_save(uuid,int,jsonb)
  from public, authenticated;
grant execute on function
  public.jul_claim(text,text), public.jul_sign_in(text), public.jul_sign_out(uuid), public.jul_status(),
  public.jul_me(uuid), public.jul_calendar(uuid), public.jul_open(uuid,int),
  public.jul_reply(uuid,int,text,text,text), public.jul_writing(uuid), public.jul_save(uuid,int,jsonb)
  to anon;
```

**Error codes the client maps** (raised as `exception '<code>'`): `unauthorized` (clear the token, show sign-in), `bad_passphrase`, `weak_passphrase`, `already_claimed`, `bad_identity`, `locked`, `not_ready`, `not_opened`, `not_editable`, `no_such_door`, `test_session_read_only`.

### 3.5 SQL — `0003_storage.sql`
```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('jul-photos', 'jul-photos', true, 5242880, array['image/jpeg','image/webp'])
on conflict (id) do nothing;

create policy "jul-photos insert only" on storage.objects
  for insert to anon
  with check (bucket_id = 'jul-photos' and name ~ '^[0-9a-f-]{36}\.(jpg|webp)$');
-- Deliberately NO select / update / delete policies: no listing, no overwrite, no delete.
-- Public read URL: `${SUPABASE_URL}/storage/v1/object/public/jul-photos/${path}`
-- Upload with upsert:false (default) — upsert would need SELECT+UPDATE and must not be enabled.
```

### 3.6 Seed data approach
- **`0001_base.sql`** (committed, contains no secrets):
  - `jul.people`: `('him','<his name>','America/Chicago','Des Moines',41.5868,-93.6250,null)` and `('her','<her name>','Europe/Copenhagen','København',55.6761,12.5683,null)`. The display names can be placeholders, updated by SQL once the user supplies them.
  - `jul.days`:
    - door 0 = `2026-11-29`, `sunday`, `advent_sunday` 1
    - doors 1–24 = `2026-12-01`…`2026-12-24`
    - doors 6, 13, 20 = `sunday`, `advent_sunday` 2/3/4
    - door 24 = `finale`
    - Sundays and the finale have `default_extra = 'none'`, since gift hint and date idea take that slot.
    - Daily doors rotate `default_extra` so tasks stay occasional: tradition, memory, tradition, memory, task, repeating.
  - Empty door rows for both recipients: `insert into jul.doors(recipient_id, door_no, writer_id) select p.id, d.door_no, jul.partner(p.id) from jul.people p cross join jul.days d;`
- **`0002_seeds.sql`** (committed): 25 rows per recipient of tradition title/body and word/translation/pronunciation, written by the build session. The direction follows M3. **Door 0 seeds are needed for the MVP. Doors 1–24 are needed by Mon Nov 30 17:00 CST.**
- **Personal content** (notes, gift hints, date ideas, photos) only ever enters through `write.html`. It never appears in the repo or in SQL.
- **Migrations:** apply through MCP `apply_migration` (0001 → 0003), then run the seeds through `execute_sql`. Keep the same files in `supabase/migrations` as the record. During the season, **additive changes only**: new columns with defaults, `create or replace function` with compatible signatures. Never drop or rename columns that hold data, and never reset `opened_at`.

### 3.7 Client contract notes (the boundary for the UI/UX session)
- **Sign-in screen:** `jul_status()` shows "set your password" for unclaimed identities. Otherwise it's a single password field that calls `jul_sign_in`.
- **Calendar:** `jul_me` once, then `jul_calendar` on load, every 60 s while visible, on `visibilitychange`, and at the next `unlocks_at`. Door states:
  - `locked` (`!unlocked`)
  - `coming soon` (`unlocked && !ready`)
  - `ready to open` (`unlocked && ready && !opened_at`)
  - `opened`
  - The glow shows when `kind == 'sunday' && opened_at && partner_opened_at`.
- **Open:** call `jul_open`, then play the animation with the returned content. The UI can start the animation optimistically while the call is in flight.
- **Photos:** resize, upload to `jul-photos/<uuid>.jpg`, then pass the path to `jul_save` or `jul_reply`. Abandoned uploads stay as orphan files, which is harmless.
- **Header:** `Intl.DateTimeFormat` with `timeZone` for both clocks. The distance is the haversine distance between the `people` coordinates, **7,172 km**. Neither needs the server beyond `jul_me`.

### 3.8 Deployment steps
1. **Supabase project:**
   - MCP `list_organizations` / `list_projects`, then `get_cost` and `confirm_cost`. The user approves $0.
   - `create_project` `vores-julekalender` in `eu-central-1`, and wait for `ACTIVE_HEALTHY`.
   - Check that the Data API exposed schemas don't include `jul`.
2. **Database:**
   - `apply_migration` 0001, 0002, 0003, then `execute_sql` for the seeds.
   - **The SQL in this review has not been executed** (there was no local Postgres). Expect small fixes on the first apply.
   - If `create policy … on storage.objects` fails with an ownership error, create the same INSERT-only policy in Dashboard → Storage → Policies.
   - `get_advisors` (security), and fix anything flagged.
3. **Keys and smoke test:**
   - `get_project_url` and `get_publishable_keys`, written into `assets/js/config.js`. These are public by design.
   - Smoke test: `curl -s -X POST "$URL/rest/v1/rpc/jul_me" -H "apikey: $KEY" -H "Content-Type: application/json" -d '{"p_token":"00000000-0000-0000-0000-000000000000"}'`. It should return an `unauthorized` error.
   - Also confirm that `curl "$URL/rest/v1/doors"` and `.../jul.doors` are not reachable.
4. **Local test:** `python3 -m http.server 8000`. localhost counts as a secure context, so `crypto.randomUUID` works there.
5. **Testing future dates before real content exists:** create a test session through SQL: `insert into jul.sessions(person_id, fake_now) values ('her', '2026-12-24 12:00+01') returning token;`. Put the token into `localStorage['jul.token']` and check every door state. Then `delete from jul.sessions where fake_now is not null;`.
6. **GitHub:**
   - `git init`, commit, then `gh repo create vores-julekalender --public --source . --push`.
   - `gh api -X POST repos/{owner}/vores-julekalender/pages -f 'source[branch]=main' -f 'source[path]=/'`.
   - Wait for the first build (1–2 min). The site is at `https://<user>.github.io/vores-julekalender/`.
7. **Go-live checklist:**
   - No sessions with `fake_now`.
   - No placeholder notes (`select recipient_id, door_no from jul.doors where note is not null;`, which reads booleans only and doesn't break M6).
   - Display names set.
   - He claims "him" in the browser and sends her the link. She claims "her".
8. **Content-privacy rule (M6):** add it to the README and repeat it to every later build session.

### 3.9 Ordered build sequence

**Must ship by Sat Nov 28, 12:00 CST.** Hard stops: her door 0 at 17:00 CST, his door 0 at Sun 00:00 CST.
1. Supabase project, migrations 0001–0003, base seed, door-0 seeds for both recipients. Run the advisors check.
2. `config.js` + `api.js`, with the smoke test passing (L7).
3. `index.html` + `calendar.js`: sign-in/claim overlay, 25-door grid with all four states, open flow showing the note, gift hint, date idea and seed word/tradition. Polling plus the unlock timer.
4. `write.html` + `write.js`: list of the partner's 25 doors and an editor for note, gift hint, date idea, extra kind and task (text only, no photo yet), with `localStorage` draft autosave and a locked state after opening.
5. `header.js`: two clocks (cheap enough to ship now).
6. Tidy base styling: cream / red / pine, readable on phones. The full aesthetic comes later from the UI/UX session.
7. Test with a test-clock session, delete it, push to Pages, go-live checklist. He claims "him".
8. He writes her door 0. She claims "her" and writes his door 0.

**Later this week.** Nothing here changes the RPC contract, and all of it is additive.
- **By Mon Nov 30, 17:00 CST** (her door 1):
  - seeds for doors 1–24, both recipients
  - `photo.js` with memory photos on the write page
  - replies (heart, text, photo) on opened doors
  - the writer sees replies and opened status on the write page
- **By Sat Dec 5** (before the 2nd Advent Sunday):
  - opened-together glow and adventskrans candle state
  - distance line
  - the UI/UX session's full aesthetic pass on CSS and markup (same element hooks, same RPCs)
- **By Dec 24:** finale treatment for door 24.
- **Before Jan 1:** `jul_export` plus a "Gem vores jul" download of JSON and photos, before the project goes idle and pauses (M4).

---

## Sources
- Supabase, [Project Pausing](https://supabase.com/docs/guides/platform/free-project-pausing): Free plan pauses after about 7 days of low activity, with a restore window.
- Supabase, [Pricing](https://supabase.com/pricing) and [About billing](https://supabase.com/docs/guides/platform/billing-on-supabase): Free plan quotas of 500 MB DB, 1 GB storage, 5 GB egress and 2 active projects.
- Supabase, [Storage Access Control](https://supabase.com/docs/guides/storage/security/access-control): uploads need only INSERT, upsert needs SELECT + UPDATE, and public buckets need no SELECT policy to read.
- Supabase, [Storage 403 on upload (KB)](https://supabase.com/kb/troubleshooting/storage-error-403-forbidden-new-row-violates-row-level-security-policy-on-upload-a94384): why upsert needs SELECT.
