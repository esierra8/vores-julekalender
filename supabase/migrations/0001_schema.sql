-- From docs/technical-review.md §3.3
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
