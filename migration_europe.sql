-- Shton "Evropë (euro)" (kodi EU) te regjistrimi i bizneseve.
-- Ora e serverit për EU bie te "else" = Europe/Tirane, që është ora e Evropës Qendrore (CET/CEST), pra funksionet e rezervimit nuk ndryshojnë.
-- Prefiksi i telefonit për EU mbetet bosh; biznesi e vendos te Profili ("Prefiksi i shtetit për WhatsApp").
-- Ekzekutoje një herë te Supabase > SQL Editor.

alter table public.businesses drop constraint if exists businesses_country_check;
alter table public.businesses
  add constraint businesses_country_check check (country in ('XK', 'AL', 'TR', 'DE', 'EU'));

create or replace function register(p_name text, p_password text, p_phone text, p_country text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare s text := _slug(p_name); v uuid; t uuid;
begin
  if length(s) < 3 or length(p_name) > 50 then raise exception 'Emri i biznesit duhet të ketë 3 deri 50 shkronja.'; end if;
  if length(p_password) < 8 then raise exception 'Fjalëkalimi duhet së paku 8 shenja.'; end if;
  if p_country not in ('XK', 'AL', 'TR', 'DE', 'EU') then raise exception 'Shteti nuk mbështetet.'; end if;
  if exists (select 1 from businesses where slug = s) then raise exception 'Ky emër është i zënë.'; end if;
  if length(_tail(p_phone)) < 8 then raise exception 'Shkruaj telefonin e biznesit.'; end if;
  if exists (select 1 from businesses where _tail(phone) = _tail(p_phone)) then raise exception 'Ky numër telefoni është i regjistruar.'; end if;
  if (select count(*) from businesses where created_at > now() - interval '1 hour') >= 20
    then raise exception 'Shumë regjistrime për pak kohë. Provo më vonë.'; end if;
  insert into businesses (slug, name, pass_hash, phone, country, cc)
    values (s, trim(p_name), crypt(p_password, gen_salt('bf')), left(p_phone, 20), p_country,
      case p_country when 'AL' then '355' when 'TR' then '90' when 'DE' then '49' when 'EU' then '' else '383' end) returning id into v;
  insert into sessions (business_id) values (v) returning token into t;
  insert into bookings (business_id, date, start, dur, service, client, phone, lang, status, is_demo)
  values
    (v, current_date + 1, 600, 30, 'Prerje flokësh (shembull)', 'Klient shembull 1', '', 'sq', 'pending', true),
    (v, current_date + 2, 690, 60, 'Trajtim (shembull)', 'Klient shembull 2', '', 'sq', 'approved', true),
    (v, current_date + 3, 780, 45, 'Konsultë (shembull)', 'Klient shembull 3', '', 'sq', 'pending', true),
    (v, current_date + 4, 900, 30, 'Shërbim (shembull)', 'Klient shembull 4', '', 'sq', 'cancelled', true);
  return json_build_object('token', t);
end $$;

grant execute on function register(text, text, text, text) to anon, authenticated;
