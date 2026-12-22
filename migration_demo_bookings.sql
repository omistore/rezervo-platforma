-- Ekzekutoje në Supabase vetëm nëse databaza është krijuar më herët me schema.sql.
alter table bookings add column if not exists is_demo boolean not null default false;
alter table services add column if not exists description text not null default '';
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'services'::regclass and conname = 'services_description_length') then
    alter table services add constraint services_description_length check (length(description) <= 300);
  end if;
end $$;

create or replace function register(p_name text, p_password text, p_phone text, p_country text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare s text := _slug(p_name); v uuid; t uuid;
begin
  if length(s) < 3 or length(p_name) > 50 then raise exception 'Emri i biznesit duhet të ketë 3 deri 50 shkronja.'; end if;
  if length(p_password) < 8 then raise exception 'Fjalëkalimi duhet së paku 8 shenja.'; end if;
  if exists (select 1 from businesses where slug = s) then raise exception 'Ky emër është i zënë.'; end if;
  if length(_tail(p_phone)) < 8 then raise exception 'Shkruaj telefonin e biznesit.'; end if;
  if exists (select 1 from businesses where _tail(phone) = _tail(p_phone)) then raise exception 'Ky numër telefoni është i regjistruar.'; end if;
  insert into businesses (slug, name, pass_hash, phone, country, cc)
    values (s, trim(p_name), crypt(p_password, gen_salt('bf')), left(p_phone, 20), p_country,
      case p_country when 'AL' then '355' when 'TR' then '90' else '383' end) returning id into v;
  insert into sessions (business_id) values (v) returning token into t;
  insert into bookings (business_id, date, start, dur, service, client, phone, lang, status, is_demo)
  values
    (v, current_date + 1, 600, 30, 'Prerje flokësh (shembull)', 'Klient shembull 1', '', 'sq', 'pending', true),
    (v, current_date + 2, 690, 60, 'Trajtim (shembull)', 'Klient shembull 2', '', 'sq', 'approved', true),
    (v, current_date + 3, 780, 45, 'Konsultë (shembull)', 'Klient shembull 3', '', 'sq', 'pending', true),
    (v, current_date + 4, 900, 30, 'Shërbim (shembull)', 'Klient shembull 4', '', 'sq', 'cancelled', true);
  return json_build_object('token', t);
end $$;

create or replace function get_busy(p_slug text, p_date date) returns json
language sql security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('start', k.start, 'dur', k.dur)), '[]')
  from bookings k join businesses b on b.id = k.business_id
  where b.slug = p_slug and k.date = p_date and k.status <> 'cancelled' and not k.is_demo
$$;

create or replace function get_business(p_slug text) returns json
language plpgsql security definer set search_path = public as $$
declare b businesses;
begin
  select * into b from businesses where slug = p_slug;
  if b.id is null then raise exception 'Ky biznes nuk ekziston.'; end if;
  return json_build_object('name', b.name, 'address', b.address, 'photo', b.photo, 'slug', b.slug, 'active', b.approved and not b.blocked and b.active_until >= current_date, 'country', b.country,
    'hours', b.hours, 'closed', b.closed,
    'services', (select coalesce(json_agg(json_build_object('id', id, 'name', name, 'description', description, 'dur', dur, 'price', price, 'icon', icon) order by name), '[]') from services where business_id = b.id));
end $$;

create or replace function book(p_slug text, p_date date, p_start int, p_service uuid, p_name text, p_phone text, p_lang text) returns json
language plpgsql security definer set search_path = public as $$
declare b businesses; s services; h jsonb; n timestamp;
begin
  select * into b from businesses where slug = p_slug for update;
  if b.id is null or not b.approved or b.blocked or b.active_until < current_date then raise exception 'Rezervimet nuk janë aktive.'; end if;
  n := now() at time zone (case b.country when 'TR' then 'Europe/Istanbul' else 'Europe/Tirane' end);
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
  if exists (select 1 from bookings where business_id = b.id and date = p_date and status <> 'cancelled' and not is_demo
      and start < p_start + s.dur and p_start < start + dur)
    then raise exception 'Kjo orë sapo u zu.'; end if;
  insert into bookings (business_id, date, start, dur, service, price, client, phone, lang)
    values (b.id, p_date, p_start, s.dur, s.name, s.price, trim(p_name), p_phone, left(p_lang, 2));
  return '{}';
end $$;

create or replace function set_status(p_token uuid, p_id uuid, p_status text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token); x bookings;
begin
  if p_status not in ('pending','approved','cancelled') then raise exception 'Të dhëna të pavlefshme.'; end if;
  perform 1 from businesses where id = v for update;
  select * into x from bookings where id = p_id and business_id = v;
  if x.id is null then return '{}'; end if;
  if not x.is_demo and x.status = 'cancelled' and exists (select 1 from bookings o where o.business_id = v and o.id <> x.id and o.date = x.date
      and o.status <> 'cancelled' and not o.is_demo and o.start < x.start + x.dur and x.start < o.start + o.dur)
    then raise exception 'Kjo orë është zënë ndërkohë.'; end if;
  update bookings set status = p_status where id = x.id;
  return '{}';
end $$;

create or replace function delete_booking(p_token uuid, p_id uuid) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token);
begin
  delete from bookings where id = p_id and business_id = v;
  return '{}';
end $$;

create or replace function clear_demo_bookings(p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token);
begin
  delete from bookings where business_id = v and is_demo;
  return '{}';
end $$;

drop function if exists save_service(uuid, text, integer, numeric, text);
create or replace function save_service(p_token uuid, p_name text, p_dur int, p_price numeric, p_icon text, p_description text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token);
begin
  if length(coalesce(p_description, '')) > 300 then raise exception 'Detajet e shërbimit duhet të jenë deri në 300 shenja.'; end if;
  insert into services (business_id, name, description, dur, price, icon)
    values (v, p_name, coalesce(trim(p_description), ''), p_dur, p_price, p_icon);
  return '{}';
end $$;

drop function if exists update_service(uuid, uuid, text, integer, numeric, text);
create or replace function update_service(p_token uuid, p_id uuid, p_name text, p_dur int, p_price numeric, p_icon text, p_description text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token);
begin
  if length(trim(p_name)) < 2 or length(p_name) > 60 or p_dur < 15 or p_dur > 480 or length(coalesce(p_description, '')) > 300 then
    raise exception 'Të dhëna të pavlefshme.';
  end if;
  update services set name = trim(p_name), description = coalesce(trim(p_description), ''), dur = p_dur, price = p_price, icon = p_icon
  where id = p_id and business_id = v;
  if not found then raise exception 'Shërbimi nuk ekziston.'; end if;
  return '{}';
end $$;

create or replace function admin_list(p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  perform _admin(p_token);
  return (select coalesce(json_agg(json_build_object(
    'name', b.name, 'slug', b.slug, 'phone', b.phone, 'country', b.country, 'created', b.created_at::date,
    'active_until', b.active_until, 'approved', b.approved, 'blocked', b.blocked,
    'services', (select coalesce(json_agg(s.name), '[]') from services s where s.business_id = b.id),
    'total', (select count(*) from bookings k where k.business_id = b.id and k.kind = 'booking' and not k.is_demo),
    'pending', (select count(*) from bookings k where k.business_id = b.id and k.kind = 'booking' and k.status = 'pending' and not k.is_demo),
    'done', (select count(*) from bookings k where k.business_id = b.id and k.kind = 'booking' and k.status = 'approved' and not k.is_demo),
    'cancelled', (select count(*) from bookings k where k.business_id = b.id and k.kind = 'booking' and k.status = 'cancelled' and not k.is_demo)
  ) order by b.created_at desc), '[]') from businesses b);
end $$;

-- Linku i Google Maps te adresa.
alter table businesses add column if not exists maps text;
alter table businesses add column if not exists theme text not null default 'emerald' check (theme in ('emerald','midnight','pink'));
create or replace function set_theme(p_token uuid, p_theme text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token);
begin
  update businesses set theme = p_theme where id = v;
  return '{}';
end $$;
drop function if exists save_settings(uuid, text, text, jsonb, jsonb, text);

create or replace function get_business(p_slug text) returns json language plpgsql security definer set search_path = public as $$
declare b businesses;
begin
  select * into b from businesses where slug = p_slug;
  if b.id is null then raise exception 'Ky biznes nuk ekziston.'; end if;
  return json_build_object('name', b.name, 'address', b.address, 'maps', b.maps, 'theme', b.theme, 'photo', b.photo, 'slug', b.slug, 'active', b.approved and not b.blocked and b.active_until >= current_date, 'country', b.country,
    'hours', b.hours, 'closed', b.closed,
    'services', (select coalesce(json_agg(json_build_object('id', id, 'name', name, 'description', description, 'dur', dur, 'price', price, 'icon', icon) order by name), '[]') from services where business_id = b.id));
end $$;

create or replace function owner_data(p_token uuid) returns json language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token); b businesses;
begin
  select * into b from businesses where id = v;
  return json_build_object('name', b.name, 'address', b.address, 'maps', b.maps, 'theme', b.theme, 'photo', b.photo, 'slug', b.slug, 'phone', b.phone, 'cc', b.cc, 'country', b.country, 'hours', b.hours,
    'closed', b.closed, 'active_until', b.active_until, 'approved', b.approved, 'blocked', b.blocked,
    'services', (select coalesce(json_agg(x order by x.name), '[]') from services x where business_id = v),
    'bookings', (select coalesce(json_agg(x), '[]') from bookings x where business_id = v and date >= current_date));
end $$;

create or replace function save_settings(p_token uuid, p_phone text, p_cc text, p_hours jsonb, p_closed jsonb, p_address text, p_maps text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token);
begin
  if jsonb_array_length(p_hours) <> 7 or jsonb_array_length(p_closed) > 200 then raise exception 'Të dhëna të pavlefshme.'; end if;
  if length(_tail(p_phone)) < 8 then raise exception 'Shkruaj telefonin e biznesit.'; end if;
  if exists (select 1 from businesses where _tail(phone) = _tail(p_phone) and id <> v) then raise exception 'Ky numër telefoni është i regjistruar.'; end if;
  update businesses set phone = left(p_phone, 20), cc = left(p_cc, 4), hours = p_hours, closed = p_closed, address = left(trim(p_address), 120), maps = left(trim(p_maps), 300) where id = v;
  return '{}';
end $$;
