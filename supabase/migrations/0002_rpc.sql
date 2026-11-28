-- From docs/technical-review.md §3.4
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
