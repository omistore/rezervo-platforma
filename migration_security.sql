-- Kufij kundër rezervimeve dhe regjistrimeve të rreme. Ekzekutoje pas migrimeve të tjera.
create or replace function register(p_name text, p_password text, p_phone text, p_country text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare s text := _slug(p_name); v uuid; t uuid;
begin
  if length(s) < 3 or length(p_name) > 50 then raise exception 'Emri i biznesit duhet të ketë 3 deri 50 shkronja.'; end if;
  if length(p_password) < 8 then raise exception 'Fjalëkalimi duhet së paku 8 shenja.'; end if;
  if exists (select 1 from businesses where slug = s) then raise exception 'Ky emër është i zënë.'; end if;
  if length(_tail(p_phone)) < 8 then raise exception 'Shkruaj telefonin e biznesit.'; end if;
  if exists (select 1 from businesses where _tail(phone) = _tail(p_phone)) then raise exception 'Ky numër telefoni është i regjistruar.'; end if;
  if (select count(*) from businesses where created_at > now() - interval '1 hour') >= 20
    then raise exception 'Shumë regjistrime për pak kohë. Provo më vonë.'; end if;
  insert into businesses (slug, name, pass_hash, phone, country, cc)
    values (s, trim(p_name), crypt(p_password, gen_salt('bf')), left(p_phone, 20), p_country,
      case p_country when 'AL' then '355' when 'TR' then '90' when 'DE' then '49' else '383' end) returning id into v;
  insert into sessions (business_id) values (v) returning token into t;
  insert into bookings (business_id, date, start, dur, service, client, phone, lang, status, is_demo)
  values
    (v, current_date + 1, 600, 30, 'Prerje flokësh (shembull)', 'Klient shembull 1', '', 'sq', 'pending', true),
    (v, current_date + 2, 690, 60, 'Trajtim (shembull)', 'Klient shembull 2', '', 'sq', 'approved', true),
    (v, current_date + 3, 780, 45, 'Konsultë (shembull)', 'Klient shembull 3', '', 'sq', 'pending', true),
    (v, current_date + 4, 900, 30, 'Shërbim (shembull)', 'Klient shembull 4', '', 'sq', 'cancelled', true);
  return json_build_object('token', t);
end $$;

create or replace function book(p_slug text, p_date date, p_start int, p_service uuid, p_name text, p_phone text, p_lang text) returns json
language plpgsql security definer set search_path = public as $$
declare b businesses; s services; h jsonb; n timestamp;
begin
  select * into b from businesses where slug = p_slug for update;  -- ndalon rezervimet e dyfishta
  if b.id is null or not b.approved or b.blocked or b.active_until < current_date then raise exception 'Rezervimet nuk janë aktive.'; end if;
  n := now() at time zone (case b.country when 'TR' then 'Europe/Istanbul' when 'DE' then 'Europe/Berlin' else 'Europe/Tirane' end);
  select * into s from services where id = p_service and business_id = b.id;
  if s.id is null then raise exception 'Shërbimi nuk ekziston.'; end if;
  if length(trim(p_name)) < 2 or length(p_name) > 40 or length(regexp_replace(p_phone, '\D', '', 'g')) < 8 or length(p_phone) > 20
    then raise exception 'Kontrollo emrin dhe numrin.'; end if;
  h := b.hours -> extract(dow from p_date)::int;
  if jsonb_typeof(h) <> 'array' or b.closed ? p_date::text or p_start < (h->>0)::int or p_start + s.dur > (h->>1)::int
    then raise exception 'Kjo orë nuk është e lirë.'; end if;
  if p_date + make_interval(mins => p_start) <= n or p_date > n::date + 60 then raise exception 'Kjo datë nuk lejohet.'; end if;
  if (select count(*) from bookings where business_id = b.id and phone = p_phone and date >= n::date and status <> 'cancelled' and not is_demo) >= 3
    then raise exception 'Ke arritur numrin maksimal të rezervimeve.'; end if;
  if exists (select 1 from bookings where business_id = b.id and date = p_date and status <> 'cancelled' and not is_demo and start < p_start + s.dur and p_start < start + dur)
    then raise exception 'Kjo orë sapo u zu.'; end if;
  if (select count(*) from bookings where business_id = b.id and kind = 'booking' and not is_demo and created_at > now() - interval '10 minutes') >= 10
    then raise exception 'Shumë rezervime për pak kohë. Provo më vonë.'; end if;
  if (select count(*) from bookings where _tail(phone) = _tail(p_phone) and not is_demo and created_at > now() - interval '24 hours') >= 6
    then raise exception 'Ke arritur numrin maksimal të rezervimeve.'; end if;
  insert into bookings (business_id, date, start, dur, service, price, client, phone, lang)
    values (b.id, p_date, p_start, s.dur, s.name, s.price, trim(p_name), p_phone, left(p_lang, 2));
  return '{}';
end $$;
