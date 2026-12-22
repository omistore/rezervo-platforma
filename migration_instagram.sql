-- Instagram i biznesit. Ekzekutoje një herë te Supabase → SQL Editor.
-- Shtesë e sigurt: nuk ndryshon asnjë funksion ekzistues, vetëm shton një kolonë dhe dy funksione.
alter table businesses add column if not exists instagram text;

create or replace function get_instagram(p_slug text) returns text
language sql stable security definer set search_path = public as $$
  select instagram from businesses where slug = p_slug limit 1
$$;

create or replace function set_instagram(p_token uuid, p_instagram text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token); u text := trim(both '@' from trim(coalesce(p_instagram, '')));
begin
  if u <> '' and u !~ '^[A-Za-z0-9._]{1,30}$' then raise exception 'Përdoruesi i Instagram-it nuk është i vlefshëm.'; end if;
  update businesses set instagram = nullif(u, '') where id = v;
  return '{}';
end $$;
