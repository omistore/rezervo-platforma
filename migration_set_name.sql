-- Biznesi mund ta ndryshojë emrin (linku/slug mbetet i njëjtë). Ekzekutoje një herë te Supabase SQL Editor.
create or replace function set_name(p_token uuid, p_name text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token); n text := trim(coalesce(p_name, ''));
begin
  if length(n) < 3 or length(n) > 50 then raise exception 'Emri i biznesit duhet të ketë 3 deri 50 shkronja.'; end if;
  update businesses set name = n where id = v;
  return '{}';
end $$;

grant execute on function set_name(uuid, text) to anon, authenticated;
