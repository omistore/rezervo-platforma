-- Rent: shton llojin "Vila dhe apartamente (qira ditore)" brenda rentit.
-- Bizneset ekzistuese mbeten "makina" (kind = 'car') dhe punojnë saktësisht si më parë.
-- Ekzekutoje një herë te Supabase → SQL Editor → Run. Është i sigurt edhe nëse e ekzekuton përsëri.
--
-- Për akomodime (kind = 'stay'): rezervimet ruhen si "netët e zëna" (date_from = nata e parë, date_to = nata e fundit),
-- pra dita e check-out mbetet e lirë për rezervimin tjetër. Kjo llogaritet te faqja; logjika e mbrojtjes nga dyfishimi nuk ndryshon.

-- ---------- Tabelat ----------
alter table rent_businesses add column if not exists kind text not null default 'car';
alter table rent_businesses drop constraint if exists rent_businesses_kind_check;
alter table rent_businesses add constraint rent_businesses_kind_check check (kind in ('car', 'stay'));

alter table rent_cars alter column year drop not null;
alter table rent_cars alter column gear drop not null;
alter table rent_cars alter column fuel drop not null;

-- Hiq kontrollet e vjetra për "seats" dhe "body" (emrat mund të ndryshojnë), pastaj vendos të rejat.
do $$ declare r record; begin
  for r in select conname from pg_constraint
           where conrelid = 'rent_cars'::regclass and contype = 'c'
             and (pg_get_constraintdef(oid) ilike '%seats%' or pg_get_constraintdef(oid) ilike '%body%') loop
    execute format('alter table rent_cars drop constraint %I', r.conname);
  end loop;
end $$;
alter table rent_cars add constraint rent_cars_seats_check check (seats between 1 and 30);
alter table rent_cars add constraint rent_cars_body_check check (body in ('sedan', 'hatch', 'suv', 'villa', 'apartment', 'house'));
alter table rent_cars add column if not exists rooms int;
alter table rent_cars add column if not exists beds int;
alter table rent_cars drop constraint if exists rent_cars_rooms_check;
alter table rent_cars add constraint rent_cars_rooms_check check (rooms is null or rooms between 1 and 30);
alter table rent_cars drop constraint if exists rent_cars_beds_check;
alter table rent_cars add constraint rent_cars_beds_check check (beds is null or beds between 1 and 40);

-- ---------- Regjistrimi me lloj ----------
drop function if exists rent_register(text, text, text, text);
create or replace function rent_register(p_name text, p_password text, p_phone text, p_country text, p_kind text default 'car') returns json
language plpgsql security definer set search_path = public, extensions as $$
declare s text := _slug(p_name); v uuid; t uuid;
begin
  if length(s) < 3 or length(p_name) > 50 then raise exception 'Emri i biznesit duhet të ketë 3 deri 50 shkronja.'; end if;
  if length(p_password) < 8 then raise exception 'Fjalëkalimi duhet së paku 8 shenja.'; end if;
  if p_country not in ('XK','AL','TR','DE') then raise exception 'Të dhëna të pavlefshme.'; end if;
  if coalesce(p_kind, 'car') not in ('car', 'stay') then raise exception 'Të dhëna të pavlefshme.'; end if;
  if exists (select 1 from rent_businesses where slug = s) then raise exception 'Ky emër është i zënë.'; end if;
  if length(_tail(p_phone)) < 8 then raise exception 'Shkruaj telefonin e biznesit.'; end if;
  if exists (select 1 from rent_businesses where _tail(phone) = _tail(p_phone)) then raise exception 'Ky numër telefoni është i regjistruar.'; end if;
  if (select count(*) from rent_businesses where created_at > now() - interval '1 hour') >= 20
    then raise exception 'Shumë regjistrime për pak kohë. Provo më vonë.'; end if;
  insert into rent_businesses (slug, name, pass_hash, phone, country, kind)
    values (s, trim(p_name), crypt(p_password, gen_salt('bf')), left(p_phone, 20), p_country, coalesce(p_kind, 'car')) returning id into v;
  insert into rent_sessions (business_id) values (v) returning token into t;
  return json_build_object('token', t);
end $$;
grant execute on function rent_register(text, text, text, text, text) to anon, authenticated;

-- ---------- Leximi: shtohen kind, rooms, beds ----------
create or replace function rent_get_business(p_slug text) returns json
language plpgsql security definer set search_path = public as $$
declare b rent_businesses;
begin
  select * into b from rent_businesses where slug = p_slug;
  if b.id is null then raise exception 'Ky biznes nuk ekziston.'; end if;
  return json_build_object('name', b.name, 'slug', b.slug, 'kind', b.kind, 'country', b.country, 'pickup', b.pickup_min, 'ret', b.return_min, 'photo', b.photo, 'address', b.address, 'maps', b.maps, 'instagram', b.instagram, 'closed', b.closed, 'buffer', b.buffer_days, 'theme', b.theme,
    'active', b.approved and not b.blocked and b.active_until >= current_date,
    'cars', (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name, 'year', c.year, 'seats', c.seats, 'rooms', c.rooms, 'beds', c.beds,
        'gear', c.gear, 'fuel', c.fuel, 'body', c.body, 'price', c.price, 'description', c.description,
        'photos', case when jsonb_array_length(c.photos) > 0 then jsonb_build_array(c.photos -> 0) else '[]'::jsonb end,
        'nphotos', jsonb_array_length(c.photos)) order by c.created_at), '[]')
      from rent_cars c where c.business_id = b.id and c.active),
    'busy', (select coalesce(json_agg(json_build_object('carId', x.car_id, 'from', x.date_from, 'to', x.date_to)), '[]') from (
        select car_id, date_from - b.buffer_days as date_from, date_to + b.buffer_days as date_to from rent_bookings where business_id = b.id and status <> 'cancelled' and date_to + b.buffer_days >= current_date
        union all
        select car_id, date_from, date_to from rent_blocks where business_id = b.id and date_to >= current_date) x));
end $$;

create or replace function rent_owner_data(p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token); b rent_businesses;
begin
  select * into b from rent_businesses where id = v;
  return json_build_object('name', b.name, 'slug', b.slug, 'kind', b.kind, 'phone', b.phone, 'country', b.country,
    'active_until', b.active_until, 'approved', b.approved, 'blocked', b.blocked, 'pickup', b.pickup_min, 'ret', b.return_min, 'photo', b.photo, 'address', b.address, 'maps', b.maps, 'instagram', b.instagram, 'closed', b.closed, 'buffer', b.buffer_days, 'theme', b.theme, 'cc', b.cc,
    'cars', (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name, 'year', c.year, 'seats', c.seats, 'rooms', c.rooms, 'beds', c.beds,
        'gear', c.gear, 'fuel', c.fuel, 'body', c.body, 'price', c.price, 'description', c.description, 'active', c.active,
        'photos', case when jsonb_array_length(c.photos) > 0 then jsonb_build_array(c.photos -> 0) else '[]'::jsonb end,
        'nphotos', jsonb_array_length(c.photos)) order by c.created_at), '[]') from rent_cars c where c.business_id = v),
    'bookings', (select coalesce(json_agg(json_build_object('id', k.id, 'carId', k.car_id, 'from', k.date_from, 'to', k.date_to,
        'client', k.client, 'phone', k.phone, 'instagram', k.instagram, 'status', k.status, 'created_at', k.created_at) order by k.date_from), '[]')
      from rent_bookings k where k.business_id = v and k.date_to >= current_date - 60),
    'blocks', (select coalesce(json_agg(json_build_object('id', x.id, 'carId', x.car_id, 'from', x.date_from, 'to', x.date_to, 'note', x.note) order by x.date_from), '[]')
      from rent_blocks x where x.business_id = v and x.date_to >= current_date));
end $$;

create or replace function rent_admin_list(p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  perform _admin(p_token);
  return (select coalesce(json_agg(json_build_object(
    'name', b.name, 'slug', b.slug, 'kind', b.kind, 'phone', b.phone, 'country', b.country, 'created', b.created_at::date,
    'active_until', b.active_until, 'approved', b.approved, 'blocked', b.blocked, 'reset_code', case when b.reset_until > now() then b.reset_code end,
    'cars', (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name, 'year', c.year, 'gear', c.gear, 'fuel', c.fuel, 'seats', c.seats, 'rooms', c.rooms, 'body', c.body, 'price', c.price, 'active', c.active) order by c.created_at), '[]') from rent_cars c where c.business_id = b.id),
    'bookings', (select coalesce(json_agg(json_build_object('id', k.id, 'carId', k.car_id, 'from', k.date_from, 'to', k.date_to, 'client', k.client, 'status', k.status)), '[]') from rent_bookings k where k.business_id = b.id),
    'blocks', (select coalesce(json_agg(json_build_object('carId', x.car_id, 'from', x.date_from, 'to', x.date_to)), '[]') from rent_blocks x where x.business_id = b.id and x.date_to >= current_date)
  ) order by b.created_at desc), '[]') from rent_businesses b);
end $$;

-- ---------- Ruajtja e njësisë (makinë ose akomodim) ----------
drop function if exists rent_save_car(uuid, text, int, int, text, text, text, numeric, jsonb, text);
create or replace function rent_save_car(p_token uuid, p_name text, p_year int, p_seats int, p_gear text, p_fuel text, p_body text, p_price numeric, p_photos jsonb, p_description text default '', p_rooms int default null, p_beds int default null) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token); k text;
begin
  select kind into k from rent_businesses where id = v;
  if (select count(*) from rent_cars where business_id = v) >= 40 then raise exception '%', case when k = 'stay' then 'Ke arritur numrin maksimal të akomodimeve.' else 'Ke arritur numrin maksimal të makinave.' end; end if;
  if not _rent_photos_ok(coalesce(p_photos, '[]'::jsonb)) then raise exception 'Fotot nuk janë të vlefshme.'; end if;
  if length(coalesce(p_description, '')) > 300 then raise exception 'Detajet duhet të jenë deri në 300 shenja.'; end if;
  if k = 'stay' then
    if p_body not in ('villa', 'apartment', 'house') or p_rooms is null or p_beds is null or p_seats is null
      then raise exception 'Të dhëna të pavlefshme.'; end if;
  else
    if p_year is null or p_gear is null or p_fuel is null or p_seats is null or p_seats > 9 or p_body not in ('sedan', 'hatch', 'suv')
      then raise exception 'Të dhëna të pavlefshme.'; end if;
  end if;
  insert into rent_cars (business_id, name, year, seats, gear, fuel, body, price, photos, description, rooms, beds)
    values (v, trim(p_name), p_year, p_seats, p_gear, p_fuel, p_body, p_price, coalesce(p_photos, '[]'::jsonb), coalesce(trim(p_description), ''),
            case when k = 'stay' then p_rooms end, case when k = 'stay' then p_beds end);
  return '{}';
end $$;
grant execute on function rent_save_car(uuid, text, int, int, text, text, text, numeric, jsonb, text, int, int) to anon, authenticated;

drop function if exists rent_edit_car(uuid, uuid, text, int, int, text, text, text, text);
create or replace function rent_edit_car(p_token uuid, p_id uuid, p_name text, p_year int, p_seats int, p_gear text, p_fuel text, p_body text, p_description text, p_rooms int default null, p_beds int default null) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token); k text;
begin
  select kind into k from rent_businesses where id = v;
  if length(trim(p_name)) < 2 or length(p_name) > 40 or length(coalesce(p_description, '')) > 300 then raise exception 'Të dhëna të pavlefshme.'; end if;
  if k = 'stay' then
    if p_body not in ('villa', 'apartment', 'house') or p_rooms is null or p_beds is null or p_seats is null
      then raise exception 'Të dhëna të pavlefshme.'; end if;
  else
    if p_year is null or p_gear is null or p_fuel is null or p_seats is null or p_seats > 9 or p_body not in ('sedan', 'hatch', 'suv')
      then raise exception 'Të dhëna të pavlefshme.'; end if;
  end if;
  update rent_cars set name = trim(p_name), year = p_year, seats = p_seats, gear = p_gear, fuel = p_fuel, body = p_body, description = coalesce(trim(p_description), ''),
    rooms = case when k = 'stay' then p_rooms end, beds = case when k = 'stay' then p_beds end
    where id = p_id and business_id = v;
  if not found then raise exception 'Makina nuk ekziston.'; end if;
  return '{}';
end $$;
grant execute on function rent_edit_car(uuid, uuid, text, int, int, text, text, text, text, int, int) to anon, authenticated;
