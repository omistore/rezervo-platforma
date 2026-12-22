-- Rent a Car: ekzekutoje VETËM KËTË skedar një herë te Supabase → SQL Editor → Run. Është i sigurt edhe nëse e ekzekuton përsëri.
-- ===== migration_rent.sql =====
-- Rent a Car: biznese, makina, rezervime me ditë. Ekzekutoje një herë te Supabase → SQL Editor → Run.
-- Përdor funksionet _slug, _tail dhe _admin që ekzistojnë nga schema.sql.
create extension if not exists pgcrypto with schema extensions;

create table if not exists rent_businesses (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  pass_hash text not null,
  phone text not null,
  country text not null default 'XK' check (country in ('XK','AL','TR','DE')),
  active_until date not null default (current_date + 10),   -- 10 ditë falas, pastaj 13€/muaj
  approved boolean not null default true,                    -- miratim automatik; admini mund ta ndalojë
  blocked boolean not null default false,
  fails int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists rent_businesses_phone_idx on rent_businesses (_tail(phone));

create table if not exists rent_sessions (
  token uuid primary key default gen_random_uuid(),
  business_id uuid not null references rent_businesses on delete cascade,
  expires_at timestamptz not null default now() + interval '30 days'
);

create table if not exists rent_cars (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references rent_businesses on delete cascade,
  name text not null check (length(name) between 2 and 40),
  year int not null check (year between 1990 and 2100),
  seats int not null check (seats between 1 and 9),
  gear text not null check (gear in ('Manual','Automatik')),
  fuel text not null check (fuel in ('Naftë','Benzinë','Hibrid','Elektrike')),
  body text not null default 'sedan' check (body in ('sedan','hatch','suv')),
  price numeric not null check (price > 0 and price <= 10000),
  active boolean not null default true,
  photos jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index if not exists rent_cars_biz_idx on rent_cars (business_id);

create table if not exists rent_bookings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references rent_businesses on delete cascade,
  car_id uuid not null references rent_cars on delete cascade,
  date_from date not null,
  date_to date not null,
  client text not null,
  phone text not null,
  status text not null default 'pending' check (status in ('pending','approved','cancelled')),
  created_at timestamptz not null default now(),
  check (date_to >= date_from)
);
create index if not exists rent_bookings_car_idx on rent_bookings (car_id, date_from);
create index if not exists rent_bookings_biz_idx on rent_bookings (business_id, date_to);

create table if not exists rent_blocks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references rent_businesses on delete cascade,
  car_id uuid not null references rent_cars on delete cascade,
  date_from date not null,
  date_to date not null,
  note text not null default '',
  check (date_to >= date_from)
);
create index if not exists rent_blocks_car_idx on rent_blocks (car_id, date_from);

-- Askush nuk i lexon tabelat direkt; gjithçka kalon nëpër funksionet më poshtë.
alter table rent_businesses enable row level security;
alter table rent_sessions enable row level security;
alter table rent_cars enable row level security;
alter table rent_bookings enable row level security;
alter table rent_blocks enable row level security;
revoke all on rent_businesses, rent_sessions, rent_cars, rent_bookings, rent_blocks from anon, authenticated;

create or replace function _rent_auth(p_token uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  select business_id into v from rent_sessions where token = p_token and expires_at > now();
  if v is null then raise exception 'Kyçu sërish.'; end if;
  return v;
end $$;
revoke execute on function _rent_auth(uuid) from public, anon, authenticated;

create or replace function _rent_photos_ok(p jsonb) returns boolean language plpgsql immutable as $$
declare x jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 10 then return false; end if;
  for x in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(x) <> 'string' or (x #>> '{}') not like 'data:image/jpeg;base64,%' or length(x #>> '{}') > 110000 then return false; end if;
  end loop;
  return true;
end $$;
revoke execute on function _rent_photos_ok(jsonb) from public, anon, authenticated;

-- ---------- Regjistrimi dhe hyrja ----------
create or replace function rent_register(p_name text, p_password text, p_phone text, p_country text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare s text := _slug(p_name); v uuid; t uuid;
begin
  if length(s) < 3 or length(p_name) > 50 then raise exception 'Emri i biznesit duhet të ketë 3 deri 50 shkronja.'; end if;
  if length(p_password) < 8 then raise exception 'Fjalëkalimi duhet së paku 8 shenja.'; end if;
  if p_country not in ('XK','AL','TR','DE') then raise exception 'Të dhëna të pavlefshme.'; end if;
  if exists (select 1 from rent_businesses where slug = s) then raise exception 'Ky emër është i zënë.'; end if;
  if length(_tail(p_phone)) < 8 then raise exception 'Shkruaj telefonin e biznesit.'; end if;
  if exists (select 1 from rent_businesses where _tail(phone) = _tail(p_phone)) then raise exception 'Ky numër telefoni është i regjistruar.'; end if;
  if (select count(*) from rent_businesses where created_at > now() - interval '1 hour') >= 20
    then raise exception 'Shumë regjistrime për pak kohë. Provo më vonë.'; end if;
  insert into rent_businesses (slug, name, pass_hash, phone, country)
    values (s, trim(p_name), crypt(p_password, gen_salt('bf')), left(p_phone, 20), p_country) returning id into v;
  insert into rent_sessions (business_id) values (v) returning token into t;
  return json_build_object('token', t);
end $$;

create or replace function rent_login(p_phone text, p_password text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare b rent_businesses; t uuid;
begin
  select * into b from rent_businesses where _tail(phone) = _tail(p_phone) for update;
  if b.id is null then return json_build_object('error', 'Numri ose fjalëkalimi është gabim.'); end if;
  if b.locked_until > now() then return json_build_object('error', 'Shumë tentime. Provo pas 15 minutash.'); end if;
  if b.pass_hash is distinct from crypt(p_password, b.pass_hash) then
    update rent_businesses set fails = case when fails >= 4 then 0 else fails + 1 end,
      locked_until = case when fails >= 4 then now() + interval '15 minutes' end where id = b.id;
    return json_build_object('error', 'Numri ose fjalëkalimi është gabim.');
  end if;
  update rent_businesses set fails = 0, locked_until = null where id = b.id;
  insert into rent_sessions (business_id) values (b.id) returning token into t;
  return json_build_object('token', t);
end $$;

create or replace function rent_logout(p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  delete from rent_sessions where token = p_token;
  return '{}';
end $$;

-- ---------- Faqja e klientit ----------
create or replace function rent_get_business(p_slug text) returns json
language plpgsql security definer set search_path = public as $$
declare b rent_businesses;
begin
  select * into b from rent_businesses where slug = p_slug;
  if b.id is null then raise exception 'Ky biznes nuk ekziston.'; end if;
  return json_build_object('name', b.name, 'slug', b.slug, 'country', b.country,
    'active', b.approved and not b.blocked and b.active_until >= current_date,
    'cars', (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name, 'year', c.year, 'seats', c.seats,
        'gear', c.gear, 'fuel', c.fuel, 'body', c.body, 'price', c.price,
        'photos', case when jsonb_array_length(c.photos) > 0 then jsonb_build_array(c.photos -> 0) else '[]'::jsonb end,
        'nphotos', jsonb_array_length(c.photos)) order by c.created_at), '[]')
      from rent_cars c where c.business_id = b.id and c.active),
    'busy', (select coalesce(json_agg(json_build_object('carId', x.car_id, 'from', x.date_from, 'to', x.date_to)), '[]') from (
        select car_id, date_from, date_to from rent_bookings where business_id = b.id and status <> 'cancelled' and date_to >= current_date
        union all
        select car_id, date_from, date_to from rent_blocks where business_id = b.id and date_to >= current_date) x));
end $$;

create or replace function rent_car_photos(p_slug text, p_car uuid) returns json
language sql security definer set search_path = public stable as $$
  select coalesce((select c.photos::json from rent_cars c join rent_businesses b on b.id = c.business_id
    where b.slug = p_slug and c.id = p_car and c.active), '[]'::json)
$$;

create or replace function rent_book(p_slug text, p_car uuid, p_from date, p_to date, p_name text, p_phone text) returns json
language plpgsql security definer set search_path = public as $$
declare b rent_businesses; c rent_cars; n date;
begin
  select * into b from rent_businesses where slug = p_slug for update;   -- ndalon rezervimet e dyfishta
  if b.id is null or not b.approved or b.blocked or b.active_until < current_date then raise exception 'Rezervimet nuk janë aktive.'; end if;
  n := (now() at time zone (case b.country when 'TR' then 'Europe/Istanbul' when 'DE' then 'Europe/Berlin' else 'Europe/Tirane' end))::date;
  select * into c from rent_cars where id = p_car and business_id = b.id and active;
  if c.id is null then raise exception 'Makina nuk ekziston.'; end if;
  if length(trim(p_name)) < 2 or length(p_name) > 40 or length(regexp_replace(p_phone, '\D', '', 'g')) < 8 or length(p_phone) > 20
    then raise exception 'Kontrollo emrin dhe numrin.'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_from < n or p_from > n + 365 or p_to - p_from > 60
    then raise exception 'Kjo datë nuk lejohet.'; end if;
  if exists (select 1 from rent_bookings where car_id = c.id and status <> 'cancelled' and date_from <= p_to and date_to >= p_from)
     or exists (select 1 from rent_blocks where car_id = c.id and date_from <= p_to and date_to >= p_from)
    then raise exception 'Makina nuk është e lirë në këto data.'; end if;
  if (select count(*) from rent_bookings where business_id = b.id and phone = p_phone and date_to >= n and status <> 'cancelled') >= 3
    then raise exception 'Ke arritur numrin maksimal të rezervimeve.'; end if;
  if (select count(*) from rent_bookings where business_id = b.id and created_at > now() - interval '10 minutes') >= 10
    then raise exception 'Shumë rezervime për pak kohë. Provo më vonë.'; end if;
  insert into rent_bookings (business_id, car_id, date_from, date_to, client, phone)
    values (b.id, c.id, p_from, p_to, trim(p_name), p_phone);
  return '{}';
end $$;

-- ---------- Paneli i biznesit ----------
create or replace function rent_owner_data(p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token); b rent_businesses;
begin
  select * into b from rent_businesses where id = v;
  return json_build_object('name', b.name, 'slug', b.slug, 'phone', b.phone, 'country', b.country,
    'active_until', b.active_until, 'approved', b.approved, 'blocked', b.blocked,
    'cars', (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name, 'year', c.year, 'seats', c.seats,
        'gear', c.gear, 'fuel', c.fuel, 'body', c.body, 'price', c.price, 'active', c.active,
        'photos', case when jsonb_array_length(c.photos) > 0 then jsonb_build_array(c.photos -> 0) else '[]'::jsonb end,
        'nphotos', jsonb_array_length(c.photos)) order by c.created_at), '[]') from rent_cars c where c.business_id = v),
    'bookings', (select coalesce(json_agg(json_build_object('id', k.id, 'carId', k.car_id, 'from', k.date_from, 'to', k.date_to,
        'client', k.client, 'phone', k.phone, 'status', k.status) order by k.date_from), '[]')
      from rent_bookings k where k.business_id = v and k.date_to >= current_date - 60),
    'blocks', (select coalesce(json_agg(json_build_object('id', x.id, 'carId', x.car_id, 'from', x.date_from, 'to', x.date_to, 'note', x.note) order by x.date_from), '[]')
      from rent_blocks x where x.business_id = v and x.date_to >= current_date));
end $$;

create or replace function rent_owner_photos(p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token);
begin
  return (select coalesce(json_object_agg(c.id, c.photos), '{}') from rent_cars c where c.business_id = v);
end $$;

create or replace function rent_set_status(p_token uuid, p_id uuid, p_status text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token); x rent_bookings;
begin
  if p_status not in ('pending','approved','cancelled') then raise exception 'Të dhëna të pavlefshme.'; end if;
  perform 1 from rent_businesses where id = v for update;
  select * into x from rent_bookings where id = p_id and business_id = v;
  if x.id is null then return '{}'; end if;
  if x.status = 'cancelled' and p_status <> 'cancelled' and (
       exists (select 1 from rent_bookings o where o.car_id = x.car_id and o.id <> x.id and o.status <> 'cancelled' and o.date_from <= x.date_to and o.date_to >= x.date_from)
    or exists (select 1 from rent_blocks o where o.car_id = x.car_id and o.date_from <= x.date_to and o.date_to >= x.date_from))
    then raise exception 'Makina është zënë në ato data.'; end if;
  update rent_bookings set status = p_status where id = x.id;
  return '{}';
end $$;

create or replace function rent_delete_booking(p_token uuid, p_id uuid) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token);
begin
  delete from rent_bookings where id = p_id and business_id = v;
  return '{}';
end $$;

create or replace function rent_save_car(p_token uuid, p_name text, p_year int, p_seats int, p_gear text, p_fuel text, p_body text, p_price numeric, p_photos jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token);
begin
  if (select count(*) from rent_cars where business_id = v) >= 40 then raise exception 'Ke arritur numrin maksimal të makinave.'; end if;
  if not _rent_photos_ok(coalesce(p_photos, '[]'::jsonb)) then raise exception 'Fotot nuk janë të vlefshme.'; end if;
  insert into rent_cars (business_id, name, year, seats, gear, fuel, body, price, photos)
    values (v, trim(p_name), p_year, p_seats, p_gear, p_fuel, p_body, p_price, coalesce(p_photos, '[]'::jsonb));
  return '{}';
end $$;

create or replace function rent_update_car(p_token uuid, p_id uuid, p_price numeric, p_active boolean) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token);
begin
  if p_price is null or p_price <= 0 or p_price > 10000 then raise exception 'Të dhëna të pavlefshme.'; end if;
  update rent_cars set price = p_price, active = coalesce(p_active, active) where id = p_id and business_id = v;
  return '{}';
end $$;

create or replace function rent_set_photos(p_token uuid, p_id uuid, p_photos jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token);
begin
  if not _rent_photos_ok(p_photos) then raise exception 'Fotot nuk janë të vlefshme.'; end if;
  update rent_cars set photos = p_photos where id = p_id and business_id = v;
  return '{}';
end $$;

create or replace function rent_delete_car(p_token uuid, p_id uuid) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token);
begin
  delete from rent_cars where id = p_id and business_id = v;
  return '{}';
end $$;

create or replace function rent_add_block(p_token uuid, p_car uuid, p_from date, p_to date, p_note text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token);
begin
  perform 1 from rent_businesses where id = v for update;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 365 then raise exception 'Kthimi duhet të jetë pas marrjes.'; end if;
  if not exists (select 1 from rent_cars where id = p_car and business_id = v) then raise exception 'Makina nuk ekziston.'; end if;
  if exists (select 1 from rent_bookings where car_id = p_car and status <> 'cancelled' and date_from <= p_to and date_to >= p_from)
    then raise exception 'Ka rezervim në ato data. Anulo atë së pari.'; end if;
  insert into rent_blocks (business_id, car_id, date_from, date_to, note) values (v, p_car, p_from, p_to, left(trim(coalesce(p_note, '')), 40));
  return '{}';
end $$;

create or replace function rent_delete_block(p_token uuid, p_id uuid) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token);
begin
  delete from rent_blocks where id = p_id and business_id = v;
  return '{}';
end $$;

-- ---------- Admini i platformës (e njëjta hyrje si admini kryesor) ----------
create or replace function rent_admin_list(p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  perform _admin(p_token);
  return (select coalesce(json_agg(json_build_object(
    'name', b.name, 'slug', b.slug, 'phone', b.phone, 'country', b.country, 'created', b.created_at::date,
    'active_until', b.active_until, 'approved', b.approved, 'blocked', b.blocked,
    'cars', (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name, 'year', c.year, 'gear', c.gear, 'fuel', c.fuel, 'price', c.price, 'active', c.active) order by c.created_at), '[]') from rent_cars c where c.business_id = b.id),
    'bookings', (select coalesce(json_agg(json_build_object('id', k.id, 'carId', k.car_id, 'from', k.date_from, 'to', k.date_to, 'client', k.client, 'status', k.status)), '[]') from rent_bookings k where k.business_id = b.id),
    'blocks', (select coalesce(json_agg(json_build_object('carId', x.car_id, 'from', x.date_from, 'to', x.date_to)), '[]') from rent_blocks x where x.business_id = b.id and x.date_to >= current_date)
  ) order by b.created_at desc), '[]') from rent_businesses b);
end $$;

create or replace function rent_admin_action(p_token uuid, p_slug text, p_action text) returns json
language plpgsql security definer set search_path = public as $$
begin
  perform _admin(p_token);
  update rent_businesses set
    approved = approved or p_action = 'approve',
    blocked = case p_action when 'block' then true when 'unblock' then false else blocked end,
    active_until = case when p_action = 'month' then (greatest(active_until, current_date) + interval '1 month')::date else active_until end
  where slug = p_slug;
  return '{}';
end $$;

-- Fshirja e një kompanie (admini). Tabelat e lidhura fshihen me "on delete cascade".
create or replace function rent_admin_delete_business(p_token uuid, p_slug text) returns json
language plpgsql security definer set search_path = public as $$
begin
  perform _admin(p_token);
  delete from rent_businesses where slug = p_slug;
  if not found then raise exception 'Ky biznes nuk ekziston.'; end if;
  return '{}';
end $$;
revoke execute on function rent_admin_delete_business(uuid, text) from public;
grant execute on function rent_admin_delete_business(uuid, text) to anon, authenticated;

grant execute on function rent_register(text, text, text, text), rent_login(text, text), rent_logout(uuid),
  rent_get_business(text), rent_car_photos(text, uuid), rent_book(text, uuid, date, date, text, text),
  rent_owner_data(uuid), rent_owner_photos(uuid), rent_set_status(uuid, uuid, text), rent_delete_booking(uuid, uuid),
  rent_save_car(uuid, text, int, int, text, text, text, numeric, jsonb), rent_update_car(uuid, uuid, numeric, boolean),
  rent_set_photos(uuid, uuid, jsonb), rent_delete_car(uuid, uuid), rent_add_block(uuid, uuid, date, date, text), rent_delete_block(uuid, uuid),
  rent_admin_list(uuid), rent_admin_action(uuid, text, text) to anon, authenticated;

notify pgrst, 'reload schema';

-- ---------- Chat "Ndihmë": biznesi <-> admini ----------
create table if not exists rent_support_messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references rent_businesses on delete cascade,
  from_admin boolean not null default false,
  body text not null check (length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  read_by_admin boolean not null default false,
  read_by_business boolean not null default false
);
create index if not exists rent_support_biz_idx on rent_support_messages (business_id, created_at);
alter table rent_support_messages enable row level security;
revoke all on rent_support_messages from anon, authenticated;

create or replace function rent_support_send(p_token uuid, p_body text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token); t text := trim(coalesce(p_body, ''));
begin
  if length(t) < 1 or length(t) > 1000 then raise exception 'Shkruaj një mesazh.'; end if;
  if (select count(*) from rent_support_messages where business_id = v and not from_admin and created_at > now() - interval '1 hour') >= 20
    then raise exception 'Shumë mesazhe për pak kohë. Provo më vonë.'; end if;
  insert into rent_support_messages (business_id, from_admin, body, read_by_business) values (v, false, t, true);
  return '{}';
end $$;

create or replace function rent_support_thread(p_token uuid, p_mark boolean default true) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token); u int;
begin
  select count(*) into u from rent_support_messages where business_id = v and from_admin and not read_by_business;
  if p_mark then update rent_support_messages set read_by_business = true where business_id = v and from_admin and not read_by_business; end if;
  return json_build_object('unread', case when p_mark then 0 else u end,
    'messages', (select coalesce(json_agg(json_build_object('from_admin', m.from_admin, 'body', m.body, 'at', m.created_at) order by m.created_at), '[]')
                 from (select * from rent_support_messages where business_id = v order by created_at desc limit 100) m));
end $$;

create or replace function rent_admin_support_summary(p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  perform _admin(p_token);
  return (select coalesce(json_agg(json_build_object('slug', b.slug, 'unread',
      (select count(*) from rent_support_messages m where m.business_id = b.id and not m.from_admin and not m.read_by_admin),
      'total', (select count(*) from rent_support_messages m where m.business_id = b.id))), '[]')
    from rent_businesses b where exists (select 1 from rent_support_messages m where m.business_id = b.id));
end $$;

create or replace function rent_admin_support_thread(p_token uuid, p_slug text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  perform _admin(p_token);
  select id into v from rent_businesses where slug = p_slug;
  if v is null then raise exception 'Ky biznes nuk ekziston.'; end if;
  update rent_support_messages set read_by_admin = true where business_id = v and not from_admin and not read_by_admin;
  return (select coalesce(json_agg(json_build_object('from_admin', m.from_admin, 'body', m.body, 'at', m.created_at) order by m.created_at), '[]')
          from (select * from rent_support_messages where business_id = v order by created_at desc limit 200) m);
end $$;

create or replace function rent_admin_support_reply(p_token uuid, p_slug text, p_body text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid; t text := trim(coalesce(p_body, ''));
begin
  perform _admin(p_token);
  select id into v from rent_businesses where slug = p_slug;
  if v is null then raise exception 'Ky biznes nuk ekziston.'; end if;
  if length(t) < 1 or length(t) > 1000 then raise exception 'Mesazhi duhet të ketë 1 deri 1000 shenja.'; end if;
  insert into rent_support_messages (business_id, from_admin, body, read_by_admin) values (v, true, t, true);
  return '{}';
end $$;

grant execute on function rent_support_send(uuid, text), rent_support_thread(uuid, boolean), rent_admin_support_summary(uuid),
  rent_admin_support_thread(uuid, text), rent_admin_support_reply(uuid, text, text) to anon, authenticated;

notify pgrst, 'reload schema';

-- ===== migration_rent_times.sql =====
-- Ora e marrjes dhe e kthimit të makinës: e vendos biznesi. Ekzekutoje një herë te Supabase → SQL Editor → Run.
-- Duhet ekzekutuar PAS migration_rent.sql.
alter table rent_businesses add column if not exists pickup_min int not null default 600 check (pickup_min between 0 and 1439);
alter table rent_businesses add column if not exists return_min int not null default 600 check (return_min between 0 and 1439);

create or replace function rent_get_business(p_slug text) returns json
language plpgsql security definer set search_path = public as $$
declare b rent_businesses;
begin
  select * into b from rent_businesses where slug = p_slug;
  if b.id is null then raise exception 'Ky biznes nuk ekziston.'; end if;
  return json_build_object('name', b.name, 'slug', b.slug, 'country', b.country, 'pickup', b.pickup_min, 'ret', b.return_min,
    'active', b.approved and not b.blocked and b.active_until >= current_date,
    'cars', (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name, 'year', c.year, 'seats', c.seats,
        'gear', c.gear, 'fuel', c.fuel, 'body', c.body, 'price', c.price,
        'photos', case when jsonb_array_length(c.photos) > 0 then jsonb_build_array(c.photos -> 0) else '[]'::jsonb end,
        'nphotos', jsonb_array_length(c.photos)) order by c.created_at), '[]')
      from rent_cars c where c.business_id = b.id and c.active),
    'busy', (select coalesce(json_agg(json_build_object('carId', x.car_id, 'from', x.date_from, 'to', x.date_to)), '[]') from (
        select car_id, date_from, date_to from rent_bookings where business_id = b.id and status <> 'cancelled' and date_to >= current_date
        union all
        select car_id, date_from, date_to from rent_blocks where business_id = b.id and date_to >= current_date) x));
end $$;

create or replace function rent_owner_data(p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token); b rent_businesses;
begin
  select * into b from rent_businesses where id = v;
  return json_build_object('name', b.name, 'slug', b.slug, 'phone', b.phone, 'country', b.country,
    'active_until', b.active_until, 'approved', b.approved, 'blocked', b.blocked, 'pickup', b.pickup_min, 'ret', b.return_min,
    'cars', (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name, 'year', c.year, 'seats', c.seats,
        'gear', c.gear, 'fuel', c.fuel, 'body', c.body, 'price', c.price, 'active', c.active,
        'photos', case when jsonb_array_length(c.photos) > 0 then jsonb_build_array(c.photos -> 0) else '[]'::jsonb end,
        'nphotos', jsonb_array_length(c.photos)) order by c.created_at), '[]') from rent_cars c where c.business_id = v),
    'bookings', (select coalesce(json_agg(json_build_object('id', k.id, 'carId', k.car_id, 'from', k.date_from, 'to', k.date_to,
        'client', k.client, 'phone', k.phone, 'status', k.status) order by k.date_from), '[]')
      from rent_bookings k where k.business_id = v and k.date_to >= current_date - 60),
    'blocks', (select coalesce(json_agg(json_build_object('id', x.id, 'carId', x.car_id, 'from', x.date_from, 'to', x.date_to, 'note', x.note) order by x.date_from), '[]')
      from rent_blocks x where x.business_id = v and x.date_to >= current_date));
end $$;

create or replace function rent_set_times(p_token uuid, p_pickup int, p_return int) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token);
begin
  if p_pickup is null or p_return is null or p_pickup not between 0 and 1439 or p_return not between 0 and 1439 then raise exception 'Të dhëna të pavlefshme.'; end if;
  update rent_businesses set pickup_min = p_pickup, return_min = p_return where id = v;
  return '{}';
end $$;

grant execute on function rent_set_times(uuid, int, int) to anon, authenticated;

notify pgrst, 'reload schema';

-- ===== migration_rent_profile.sql =====
-- Profili i biznesit të rent-it: foto dhe ndryshimi i emrit. Ekzekutoje një herë te Supabase → SQL Editor → Run.
-- Duhet ekzekutuar PAS migration_rent.sql dhe migration_rent_times.sql.
alter table rent_businesses add column if not exists photo text
  check (photo is null or (photo like 'data:image/jpeg;base64,%' and length(photo) <= 150000));

create or replace function rent_get_business(p_slug text) returns json
language plpgsql security definer set search_path = public as $$
declare b rent_businesses;
begin
  select * into b from rent_businesses where slug = p_slug;
  if b.id is null then raise exception 'Ky biznes nuk ekziston.'; end if;
  return json_build_object('name', b.name, 'slug', b.slug, 'country', b.country, 'pickup', b.pickup_min, 'ret', b.return_min, 'photo', b.photo,
    'active', b.approved and not b.blocked and b.active_until >= current_date,
    'cars', (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name, 'year', c.year, 'seats', c.seats,
        'gear', c.gear, 'fuel', c.fuel, 'body', c.body, 'price', c.price,
        'photos', case when jsonb_array_length(c.photos) > 0 then jsonb_build_array(c.photos -> 0) else '[]'::jsonb end,
        'nphotos', jsonb_array_length(c.photos)) order by c.created_at), '[]')
      from rent_cars c where c.business_id = b.id and c.active),
    'busy', (select coalesce(json_agg(json_build_object('carId', x.car_id, 'from', x.date_from, 'to', x.date_to)), '[]') from (
        select car_id, date_from, date_to from rent_bookings where business_id = b.id and status <> 'cancelled' and date_to >= current_date
        union all
        select car_id, date_from, date_to from rent_blocks where business_id = b.id and date_to >= current_date) x));
end $$;

create or replace function rent_owner_data(p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token); b rent_businesses;
begin
  select * into b from rent_businesses where id = v;
  return json_build_object('name', b.name, 'slug', b.slug, 'phone', b.phone, 'country', b.country,
    'active_until', b.active_until, 'approved', b.approved, 'blocked', b.blocked, 'pickup', b.pickup_min, 'ret', b.return_min, 'photo', b.photo,
    'cars', (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name, 'year', c.year, 'seats', c.seats,
        'gear', c.gear, 'fuel', c.fuel, 'body', c.body, 'price', c.price, 'active', c.active,
        'photos', case when jsonb_array_length(c.photos) > 0 then jsonb_build_array(c.photos -> 0) else '[]'::jsonb end,
        'nphotos', jsonb_array_length(c.photos)) order by c.created_at), '[]') from rent_cars c where c.business_id = v),
    'bookings', (select coalesce(json_agg(json_build_object('id', k.id, 'carId', k.car_id, 'from', k.date_from, 'to', k.date_to,
        'client', k.client, 'phone', k.phone, 'status', k.status) order by k.date_from), '[]')
      from rent_bookings k where k.business_id = v and k.date_to >= current_date - 60),
    'blocks', (select coalesce(json_agg(json_build_object('id', x.id, 'carId', x.car_id, 'from', x.date_from, 'to', x.date_to, 'note', x.note) order by x.date_from), '[]')
      from rent_blocks x where x.business_id = v and x.date_to >= current_date));
end $$;

create or replace function rent_set_photo(p_token uuid, p_photo text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token);
begin
  if p_photo is not null and p_photo <> '' and (p_photo not like 'data:image/jpeg;base64,%' or length(p_photo) > 150000) then raise exception 'Fotoja nuk është e vlefshme.'; end if;
  update rent_businesses set photo = nullif(p_photo, '') where id = v;
  return '{}';
end $$;

create or replace function rent_set_name(p_token uuid, p_name text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token); n text := trim(coalesce(p_name, ''));
begin
  if length(n) < 3 or length(n) > 50 then raise exception 'Emri i biznesit duhet të ketë 3 deri 50 shkronja.'; end if;
  update rent_businesses set name = n where id = v;
  return '{}';
end $$;

grant execute on function rent_set_photo(uuid, text), rent_set_name(uuid, text) to anon, authenticated;

notify pgrst, 'reload schema';

-- ===== migration_rent_parity.sql =====
-- Rent a Car: funksione identike me platformën e thonjve (adresa, harta, Instagram, pushime, pauzë, dizajn,
-- fjalëkalimi i harruar, foto në chat, njoftime). Ekzekutohet pas migration_rent*.sql (ose përmes migration_rent_all.sql).
alter table rent_businesses add column if not exists address text check (length(address) <= 120);
alter table rent_businesses add column if not exists maps text check (length(maps) <= 300);
alter table rent_businesses add column if not exists instagram text;
alter table rent_businesses add column if not exists cc text not null default '383';
alter table rent_businesses add column if not exists closed jsonb not null default '[]';
alter table rent_businesses add column if not exists buffer_days int not null default 0 check (buffer_days between 0 and 14);
alter table rent_businesses add column if not exists theme text not null default 'graphite' check (theme in ('graphite','blue','green'));
alter table rent_businesses add column if not exists reset_code text;
alter table rent_businesses add column if not exists reset_until timestamptz;
alter table rent_businesses add column if not exists reset_tries int not null default 0;
alter table rent_cars add column if not exists description text not null default '' check (length(description) <= 300);
alter table rent_bookings add column if not exists instagram text;
alter table rent_support_messages add column if not exists image text check (image is null or (image like 'data:image/jpeg;base64,%' and length(image) <= 300000));
alter table rent_support_messages drop constraint if exists rent_support_messages_body_check;
alter table rent_support_messages drop constraint if exists rent_support_messages_check;
alter table rent_support_messages drop constraint if exists rent_support_messages_body_or_image;
alter table rent_support_messages add constraint rent_support_messages_body_or_image check (length(body) <= 1000 and (length(body) > 0 or image is not null));

create or replace function rent_get_business(p_slug text) returns json
language plpgsql security definer set search_path = public as $$
declare b rent_businesses;
begin
  select * into b from rent_businesses where slug = p_slug;
  if b.id is null then raise exception 'Ky biznes nuk ekziston.'; end if;
  return json_build_object('name', b.name, 'slug', b.slug, 'country', b.country, 'pickup', b.pickup_min, 'ret', b.return_min, 'photo', b.photo, 'address', b.address, 'maps', b.maps, 'instagram', b.instagram, 'closed', b.closed, 'buffer', b.buffer_days, 'theme', b.theme,
    'active', b.approved and not b.blocked and b.active_until >= current_date,
    'cars', (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name, 'year', c.year, 'seats', c.seats,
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
  return json_build_object('name', b.name, 'slug', b.slug, 'phone', b.phone, 'country', b.country,
    'active_until', b.active_until, 'approved', b.approved, 'blocked', b.blocked, 'pickup', b.pickup_min, 'ret', b.return_min, 'photo', b.photo, 'address', b.address, 'maps', b.maps, 'instagram', b.instagram, 'closed', b.closed, 'buffer', b.buffer_days, 'theme', b.theme, 'cc', b.cc,
    'cars', (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name, 'year', c.year, 'seats', c.seats,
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
    'name', b.name, 'slug', b.slug, 'phone', b.phone, 'country', b.country, 'created', b.created_at::date,
    'active_until', b.active_until, 'approved', b.approved, 'blocked', b.blocked, 'reset_code', case when b.reset_until > now() then b.reset_code end,
    'cars', (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name, 'year', c.year, 'gear', c.gear, 'fuel', c.fuel, 'price', c.price, 'active', c.active) order by c.created_at), '[]') from rent_cars c where c.business_id = b.id),
    'bookings', (select coalesce(json_agg(json_build_object('id', k.id, 'carId', k.car_id, 'from', k.date_from, 'to', k.date_to, 'client', k.client, 'status', k.status)), '[]') from rent_bookings k where k.business_id = b.id),
    'blocks', (select coalesce(json_agg(json_build_object('carId', x.car_id, 'from', x.date_from, 'to', x.date_to)), '[]') from rent_blocks x where x.business_id = b.id and x.date_to >= current_date)
  ) order by b.created_at desc), '[]') from rent_businesses b);
end $$;

-- Rezervimi: pushimet e biznesit, pauza mes rezervimeve dhe Instagram i klientit.
drop function if exists rent_book(text, uuid, date, date, text, text);
create or replace function rent_book(p_slug text, p_car uuid, p_from date, p_to date, p_name text, p_phone text, p_instagram text default null) returns json
language plpgsql security definer set search_path = public as $$
declare b rent_businesses; c rent_cars; n date; ig text;
begin
  select * into b from rent_businesses where slug = p_slug for update;   -- ndalon rezervimet e dyfishta
  if b.id is null or not b.approved or b.blocked or b.active_until < current_date then raise exception 'Rezervimet nuk janë aktive.'; end if;
  n := (now() at time zone (case b.country when 'TR' then 'Europe/Istanbul' when 'DE' then 'Europe/Berlin' else 'Europe/Tirane' end))::date;
  select * into c from rent_cars where id = p_car and business_id = b.id and active;
  if c.id is null then raise exception 'Makina nuk ekziston.'; end if;
  if length(trim(p_name)) < 2 or length(p_name) > 40 or length(regexp_replace(p_phone, '\D', '', 'g')) < 8 or length(p_phone) > 20
    then raise exception 'Kontrollo emrin dhe numrin.'; end if;
  ig := nullif(trim(both '@' from trim(coalesce(p_instagram, ''))), '');
  if ig is not null and ig !~ '^[A-Za-z0-9._]{1,30}$' then raise exception 'Instagram nuk është i saktë.'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_from < n or p_from > n + 365 or p_to - p_from > 60
    then raise exception 'Kjo datë nuk lejohet.'; end if;
  if exists (select 1 from jsonb_array_elements(b.closed) e where (e->>'from')::date <= p_to and (e->>'to')::date >= p_from)
    then raise exception 'Biznesi është në pushim në këto data.'; end if;
  if exists (select 1 from rent_bookings where car_id = c.id and status <> 'cancelled' and date_from <= p_to + b.buffer_days and date_to >= p_from - b.buffer_days)
     or exists (select 1 from rent_blocks where car_id = c.id and date_from <= p_to and date_to >= p_from)
    then raise exception 'Makina nuk është e lirë në këto data.'; end if;
  if (select count(*) from rent_bookings where business_id = b.id and phone = p_phone and date_to >= n and status <> 'cancelled') >= 3
    then raise exception 'Ke arritur numrin maksimal të rezervimeve.'; end if;
  if (select count(*) from rent_bookings where business_id = b.id and created_at > now() - interval '10 minutes') >= 10
    then raise exception 'Shumë rezervime për pak kohë. Provo më vonë.'; end if;
  if (select count(*) from rent_bookings where _tail(phone) = _tail(p_phone) and created_at > now() - interval '24 hours') >= 6
    then raise exception 'Ke arritur numrin maksimal të rezervimeve.'; end if;
  insert into rent_bookings (business_id, car_id, date_from, date_to, client, phone, instagram)
    values (b.id, c.id, p_from, p_to, trim(p_name), p_phone, ig);
  return '{}';
end $$;

-- Të dhënat e biznesit: telefoni, prefiksi, pushimet, pauza, adresa, harta, Instagram.
create or replace function rent_save_settings(p_token uuid, p_phone text, p_cc text, p_closed jsonb, p_buffer int, p_address text, p_maps text, p_instagram text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token); u text := trim(both '@' from trim(coalesce(p_instagram, '')));
begin
  if jsonb_typeof(p_closed) <> 'array' or jsonb_array_length(p_closed) > 100 then raise exception 'Të dhëna të pavlefshme.'; end if;
  if p_buffer is null or p_buffer < 0 or p_buffer > 14 then raise exception 'Të dhëna të pavlefshme.'; end if;
  if length(_tail(p_phone)) < 8 then raise exception 'Shkruaj telefonin e biznesit.'; end if;
  if exists (select 1 from rent_businesses where _tail(phone) = _tail(p_phone) and id <> v) then raise exception 'Ky numër telefoni është i regjistruar.'; end if;
  if u <> '' and u !~ '^[A-Za-z0-9._]{1,30}$' then raise exception 'Përdoruesi i Instagram-it nuk është i vlefshëm.'; end if;
  update rent_businesses set phone = left(p_phone, 20), cc = left(coalesce(p_cc, '383'), 4), closed = p_closed, buffer_days = p_buffer,
    address = left(trim(coalesce(p_address, '')), 120), maps = left(trim(coalesce(p_maps, '')), 300), instagram = nullif(u, '') where id = v;
  return '{}';
end $$;

create or replace function rent_set_theme(p_token uuid, p_theme text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token);
begin
  if p_theme not in ('graphite','blue','green') then raise exception 'Të dhëna të pavlefshme.'; end if;
  update rent_businesses set theme = p_theme where id = v;
  return '{}';
end $$;

-- Makinat: përshkrimi dhe ndryshimi i detajeve.
drop function if exists rent_save_car(uuid, text, int, int, text, text, text, numeric, jsonb);
create or replace function rent_save_car(p_token uuid, p_name text, p_year int, p_seats int, p_gear text, p_fuel text, p_body text, p_price numeric, p_photos jsonb, p_description text default '') returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token);
begin
  if (select count(*) from rent_cars where business_id = v) >= 40 then raise exception 'Ke arritur numrin maksimal të makinave.'; end if;
  if not _rent_photos_ok(coalesce(p_photos, '[]'::jsonb)) then raise exception 'Fotot nuk janë të vlefshme.'; end if;
  if length(coalesce(p_description, '')) > 300 then raise exception 'Detajet duhet të jenë deri në 300 shenja.'; end if;
  insert into rent_cars (business_id, name, year, seats, gear, fuel, body, price, photos, description)
    values (v, trim(p_name), p_year, p_seats, p_gear, p_fuel, p_body, p_price, coalesce(p_photos, '[]'::jsonb), coalesce(trim(p_description), ''));
  return '{}';
end $$;

create or replace function rent_edit_car(p_token uuid, p_id uuid, p_name text, p_year int, p_seats int, p_gear text, p_fuel text, p_body text, p_description text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token);
begin
  if length(trim(p_name)) < 2 or length(p_name) > 40 or length(coalesce(p_description, '')) > 300 then raise exception 'Të dhëna të pavlefshme.'; end if;
  update rent_cars set name = trim(p_name), year = p_year, seats = p_seats, gear = p_gear, fuel = p_fuel, body = p_body, description = coalesce(trim(p_description), '')
    where id = p_id and business_id = v;
  if not found then raise exception 'Makina nuk ekziston.'; end if;
  return '{}';
end $$;

-- Fjalëkalimi i harruar: kodi 6-shifror i dërgohet nga admini në WhatsApp (shfaqet te admini i rent-it).
create or replace function rent_request_reset(p_phone text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  update rent_businesses set reset_tries = 0, reset_until = now() + interval '24 hours',
    reset_code = lpad(((('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0')
  where (reset_until is null or reset_until < now()) and length(_tail(p_phone)) = 8 and _tail(phone) = _tail(p_phone);
  return '{}';
end $$;

create or replace function rent_reset_password(p_phone text, p_code text, p_password text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare b rent_businesses; t uuid;
begin
  if length(p_password) < 8 then return json_build_object('error', 'Fjalëkalimi duhet së paku 8 shenja.'); end if;
  select * into b from rent_businesses where _tail(phone) = _tail(p_phone) for update;
  if b.id is null or b.reset_code is null or b.reset_until < now() or b.reset_tries >= 5
    then return json_build_object('error', 'Kodi është gabim ose ka skaduar.'); end if;
  if b.reset_code is distinct from p_code then
    update rent_businesses set reset_tries = reset_tries + 1 where id = b.id;
    return json_build_object('error', 'Kodi është gabim ose ka skaduar.');
  end if;
  update rent_businesses set pass_hash = crypt(p_password, gen_salt('bf')), reset_code = null, reset_until = null, fails = 0, locked_until = null where id = b.id;
  delete from rent_sessions where business_id = b.id;
  insert into rent_sessions (business_id) values (b.id) returning token into t;
  return json_build_object('token', t);
end $$;

-- Chat me foto.
drop function if exists rent_support_send(uuid, text);
create or replace function rent_support_send(p_token uuid, p_body text, p_image text default null) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token); t text := trim(coalesce(p_body, '')); im text := nullif(p_image, '');
begin
  if length(t) > 1000 or (length(t) < 1 and im is null) then raise exception 'Shkruaj një mesazh ose shto një foto.'; end if;
  if im is not null and (im not like 'data:image/jpeg;base64,%' or length(im) > 300000) then raise exception 'Fotoja nuk është e vlefshme.'; end if;
  if (select count(*) from rent_support_messages where business_id = v and not from_admin and created_at > now() - interval '1 hour') >= 20
    then raise exception 'Shumë mesazhe për pak kohë. Provo më vonë.'; end if;
  insert into rent_support_messages (business_id, from_admin, body, image, read_by_business) values (v, false, t, im, true);
  return '{}';
end $$;

create or replace function rent_support_thread(p_token uuid, p_mark boolean default true) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _rent_auth(p_token); u int;
begin
  select count(*) into u from rent_support_messages where business_id = v and from_admin and not read_by_business;
  if p_mark then update rent_support_messages set read_by_business = true where business_id = v and from_admin and not read_by_business; end if;
  return json_build_object('unread', case when p_mark then 0 else u end,
    'messages', (select coalesce(json_agg(json_build_object('from_admin', m.from_admin, 'body', m.body, 'image', m.image, 'at', m.created_at) order by m.created_at), '[]')
                 from (select * from rent_support_messages where business_id = v order by created_at desc limit 100) m));
end $$;

create or replace function rent_admin_support_thread(p_token uuid, p_slug text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  perform _admin(p_token);
  select id into v from rent_businesses where slug = p_slug;
  if v is null then raise exception 'Ky biznes nuk ekziston.'; end if;
  update rent_support_messages set read_by_admin = true where business_id = v and not from_admin and not read_by_admin;
  return (select coalesce(json_agg(json_build_object('from_admin', m.from_admin, 'body', m.body, 'image', m.image, 'at', m.created_at) order by m.created_at), '[]')
          from (select * from rent_support_messages where business_id = v order by created_at desc limit 200) m);
end $$;

grant execute on function rent_get_business(text), rent_owner_data(uuid), rent_admin_list(uuid),
  rent_book(text, uuid, date, date, text, text, text), rent_save_settings(uuid, text, text, jsonb, int, text, text, text), rent_set_theme(uuid, text),
  rent_save_car(uuid, text, int, int, text, text, text, numeric, jsonb, text), rent_edit_car(uuid, uuid, text, int, int, text, text, text, text),
  rent_request_reset(text), rent_reset_password(text, text, text), rent_support_send(uuid, text, text), rent_support_thread(uuid, boolean),
  rent_admin_support_thread(uuid, text) to anon, authenticated;

notify pgrst, 'reload schema';
