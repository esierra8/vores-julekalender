-- Each person sets their own display name (at claim time, or later when it is still the
-- placeholder 'Ham'/'Hende'). The person comes from the token, never from a parameter.
create or replace function public.jul_set_name(p_token uuid, p_name text) returns json
language plpgsql security definer set search_path = '' as $$
declare
  s jul.sessions := jul.session(p_token);
  v text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if s.fake_now is not null then raise exception 'test_session_read_only'; end if;
  if char_length(v) < 1 or char_length(v) > 40 or v ~ '[[:cntrl:]]' then raise exception 'bad_name'; end if;
  update jul.people set display_name = v where id = s.person_id;
  return public.jul_me(p_token);
end $$;

revoke execute on function public.jul_set_name(uuid, text) from public, authenticated;
grant execute on function public.jul_set_name(uuid, text) to anon;
