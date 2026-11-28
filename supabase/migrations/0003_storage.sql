-- From docs/technical-review.md §3.5
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('jul-photos', 'jul-photos', true, 5242880, array['image/jpeg','image/webp'])
on conflict (id) do nothing;

create policy "jul-photos insert only" on storage.objects
  for insert to anon
  with check (bucket_id = 'jul-photos' and name ~ '^[0-9a-f-]{36}\.(jpg|webp)$');
-- Deliberately NO select / update / delete policies: no listing, no overwrite, no delete.
-- Public read URL: `${SUPABASE_URL}/storage/v1/object/public/jul-photos/${path}`
-- Upload with upsert:false (default) — upsert would need SELECT+UPDATE and must not be enabled.
