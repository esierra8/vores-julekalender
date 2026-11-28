# Supabase — vores-julekalender

- Account: the dedicated advent-calendar Supabase account (not the cruzn one). The Supabase MCP connector in Claude is linked to the cruzn account and **cannot** reach this project; use the dashboard SQL editor.
- Project ref: `zbotexatxsfalfbajibv` · URL `https://zbotexatxsfalfbajibv.supabase.co` · Free plan · eu-central-1 (Frankfurt)
- Publishable key lives in `assets/js/config.js` (public by design).

## Applied (Fri Nov 27, 2026)
Ran in one SQL-editor run: `migrations/0001_schema.sql`, `0002_rpc.sql`, `0003_storage.sql`, `seed/0001_base.sql`.
Later: `migrations/0004_names.sql` (2026-11-27) adds `jul_set_name`, so each person names themself at claim time or from the menu; the site asks anyone still called 'Ham'/'Hende'.
Applied later the same night: `seed/0002_seeds.sql` (25 tradition/word seeds per recipient, "Din jul, min jul").
Test data (placeholder notes, replies, test-clock and temporary sessions) was wiped before go-live: 0 sessions, 0 notes, 0 replies, 0 claimed. Two unreferenced test images remain in `jul-photos` (harmless; delete in Dashboard → Storage if you like).

Verified:
- 25 days, 50 empty doors, 10 `public.jul_*` RPCs, `jul-photos` bucket (public, insert-only policy).
- anon can execute `jul_*` but not `jul.*` helpers, has no USAGE on schema `jul`; `authenticated` cannot execute `jul_*`.
- Her door 0 unlocks 2026-11-28 23:00 UTC (= 17:00 CST / 00:00 CET).
- HTTP smoke tests: bad token → `unauthorized` (403); `jul_status` → both unclaimed; wrong passphrase → `bad_passphrase`; tables and `jul` schema not reachable (PGRST205 / PGRST106); bucket listing → `[]`.
- Security Advisor: 0 errors. Warnings = the 10 intentional public `jul_*` SECURITY DEFINER RPCs + Supabase's own `rls_auto_enable()`; Info = RLS-on/no-policy on `jul.*` (intentional).

## Content-privacy rule (M6)
Never `select` `note`, `gift_hint`, `date_idea`, `task`, `memory_caption` or `photo_path` for `recipient_id = 'him'` in any build/debug session. Use counts and `note is not null` only.

## Handy SQL
```sql
-- set display names
update jul.people set display_name = '...' where id = 'him';
update jul.people set display_name = '...' where id = 'her';
-- reset a forgotten passphrase (person re-claims in the browser)
update jul.people set pass_hash = null where id = 'her';
-- test clock session (dry-run), then clean up before go-live
insert into jul.sessions(person_id, fake_now) values ('her', '2026-12-24 12:00+01') returning token;
delete from jul.sessions where fake_now is not null;
```

## Gotcha: pasting SQL with non-ASCII characters
`pbcopy` without a UTF-8 locale mangles æ/ø/å (København became `K√∏benhavn` on Nov 27; fixed with `U&'K\00F8benhavn'`). Always copy with `LANG=en_US.UTF-8 pbcopy < file.sql`, or use `U&'...'` escapes for Danish letters in SQL.
