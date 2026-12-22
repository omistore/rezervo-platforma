-- Ekzekutoje një herë: Supabase → SQL Editor → ngjite të gjithë → Run.
create extension if not exists pgcrypto with schema extensions;

create table businesses (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  pass_hash text not null,
  phone text not null,
  country text not null default 'XK' check (country in ('XK','AL','TR','DE')),
  cc text not null default '383',
  hours jsonb not null default '[null,[540,1140],[540,1140],[540,1140],[540,1140],[540,1140],[540,1140]]',
  closed jsonb not null default '[]',
  photo text,
  address text,
  maps text,
  theme text not null default 'emerald' check (theme in ('emerald','midnight','pink')),
  active_until date not null default (current_date + 10),  -- 10 ditë falas, pastaj 13€/muaj
  fails int not null default 0,
  approved boolean not null default false,  -- pronari i platformës e miraton
  blocked boolean not null default false,
  reset_code text,
  reset_until timestamptz,
  reset_tries int not null default 0,
  reset_sent boolean not null default false,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
create table sessions (
  token uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses on delete cascade,
  expires_at timestamptz not null default now() + interval '30 days'
);
create table services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses on delete cascade,
  name text not null check (length(name) between 1 and 60),
  description text not null default '' check (length(description) <= 300),
  dur int not null check (dur between 15 and 480),
  price numeric check (price >= 0),  -- bosh = pa çmim
  icon text check (length(icon) <= 20)
);
create table bookings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses on delete cascade,
  kind text not null default 'booking',
  status text not null default 'pending' check (status in ('pending','approved','cancelled')),
  date date not null,
  start int not null check (start between 0 and 1439),
  dur int not null check (dur between 1 and 1440),
  service text, price numeric, client text, phone text, lang text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index on bookings (business_id, date);

-- Askush nuk i lexon tabelat direkt; gjithçka kalon nëpër funksionet më poshtë.
alter table businesses enable row level security;
alter table sessions enable row level security;
alter table services enable row level security;
alter table bookings enable row level security;

create function _auth(p_token uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  select business_id into v from sessions where token = p_token and expires_at > now();
  if v is null then raise exception 'Kyçu sërish.'; end if;
  return v;
end $$;
revoke execute on function _auth(uuid) from public, anon, authenticated;

create function _slug(p text) returns text language sql immutable as $$
  select trim(both '-' from regexp_replace(translate(lower(p), 'ëçËÇğĞıİöÖşŞüÜ', 'eceeggiioossuu'), '[^a-z0-9]+', '-', 'g'))
$$;

-- Një numër telefoni për një biznes: me të gjendet llogaria kur harrohet fjalëkalimi.
create function _tail(p text) returns text language sql immutable as $$
  select right(regexp_replace(p, '\D', '', 'g'), 8)
$$;
create unique index on businesses (_tail(phone));

create function register(p_name text, p_password text, p_phone text, p_country text) returns json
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

-- Gabimet kthehen si rezultat (jo exception), që numëruesi i tentimeve të ruhet.
create function login(p_phone text, p_password text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare b businesses; t uuid;
begin
  select * into b from businesses where _tail(phone) = _tail(p_phone) for update;
  if b.id is null then return json_build_object('error', 'Numri ose fjalëkalimi është gabim.'); end if;
  if b.locked_until > now() then return json_build_object('error', 'Shumë tentime. Provo pas 15 minutash.'); end if;
  if b.pass_hash is distinct from crypt(p_password, b.pass_hash) then
    update businesses set fails = case when fails >= 4 then 0 else fails + 1 end,
      locked_until = case when fails >= 4 then now() + interval '15 minutes' end where id = b.id;
    return json_build_object('error', 'Numri ose fjalëkalimi është gabim.');
  end if;
  update businesses set fails = 0, locked_until = null where id = b.id;
  insert into sessions (business_id) values (b.id) returning token into t;
  return json_build_object('token', t);
end $$;

-- Fjalëkalimi i harruar. Përgjigja është e njëjtë edhe kur numri s'përputhet, që të mos zbulohet asgjë.
create function request_reset(p_phone text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  update businesses set reset_tries = 0, reset_sent = false, reset_until = now() + interval '24 hours',
    reset_code = lpad(((('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0')
  where (reset_until is null or reset_until < now())
    and length(_tail(p_phone)) = 8 and _tail(phone) = _tail(p_phone);
  return '{}';
end $$;

-- E thërret vetëm funksioni send-reset-sms (service_role). Një SMS për çdo kod.
create function claim_reset_sms(p_phone text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare b businesses; d text;
begin
  perform request_reset(p_phone);
  update businesses set reset_sent = true
  where reset_until > now() and not reset_sent
    and _tail(phone) = _tail(p_phone)
  returning * into b;
  if b.id is null then return '{}'; end if;
  d := regexp_replace(b.phone, '\D', '', 'g');
  if left(trim(b.phone), 1) <> '+' then
    if left(d, 2) = '00' then d := substr(d, 3); elsif left(d, 1) = '0' then d := b.cc || substr(d, 2); end if;
  end if;
  return json_build_object('to', d, 'code', b.reset_code);
end $$;
revoke execute on function claim_reset_sms(text) from public, anon, authenticated;
grant execute on function claim_reset_sms(text) to service_role;

create function reset_password(p_phone text, p_code text, p_password text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare b businesses; t uuid;
begin
  if length(p_password) < 8 then return json_build_object('error', 'Fjalëkalimi duhet së paku 8 shenja.'); end if;
  select * into b from businesses where _tail(phone) = _tail(p_phone) for update;
  if b.id is null or b.reset_code is null or b.reset_until < now() or b.reset_tries >= 5
    then return json_build_object('error', 'Kodi është gabim ose ka skaduar.'); end if;
  if b.reset_code is distinct from p_code then
    update businesses set reset_tries = reset_tries + 1 where id = b.id;
    return json_build_object('error', 'Kodi është gabim ose ka skaduar.');
  end if;
  update businesses set pass_hash = crypt(p_password, gen_salt('bf')), reset_code = null, reset_until = null, fails = 0, locked_until = null where id = b.id;
  delete from sessions where business_id = b.id;
  insert into sessions (business_id) values (b.id) returning token into t;
  return json_build_object('token', t);
end $$;

create function logout(p_token uuid) returns json language sql security definer set search_path = public as $$
  delete from sessions where token = p_token; select '{}'::json;
$$;

-- Publike: nuk e kthen kurrë telefonin e biznesit.
create function get_business(p_slug text) returns json language plpgsql security definer set search_path = public as $$
declare b businesses;
begin
  select * into b from businesses where slug = p_slug;
  if b.id is null then raise exception 'Ky biznes nuk ekziston.'; end if;
  return json_build_object('name', b.name, 'address', b.address, 'maps', b.maps, 'theme', b.theme, 'photo', b.photo, 'slug', b.slug, 'active', b.approved and not b.blocked and b.active_until >= current_date, 'country', b.country,
    'hours', b.hours, 'closed', b.closed,
    'services', (select coalesce(json_agg(json_build_object('id', id, 'name', name, 'description', description, 'dur', dur, 'price', price, 'icon', icon) order by name), '[]') from services where business_id = b.id));
end $$;

-- Publike: vetëm oraret e zëna, pa emra dhe pa numra.
create function get_busy(p_slug text, p_date date) returns json language sql security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('start', k.start, 'dur', k.dur)), '[]')
  from bookings k join businesses b on b.id = k.business_id where b.slug = p_slug and k.date = p_date and k.status <> 'cancelled' and not k.is_demo
$$;

create function book(p_slug text, p_date date, p_start int, p_service uuid, p_name text, p_phone text, p_lang text) returns json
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

create function owner_data(p_token uuid) returns json language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token); b businesses;
begin
  select * into b from businesses where id = v;
  return json_build_object('name', b.name, 'address', b.address, 'maps', b.maps, 'theme', b.theme, 'photo', b.photo, 'slug', b.slug, 'phone', b.phone, 'cc', b.cc, 'country', b.country, 'hours', b.hours,
    'closed', b.closed, 'active_until', b.active_until, 'approved', b.approved, 'blocked', b.blocked,
    'services', (select coalesce(json_agg(x order by x.name), '[]') from services x where business_id = v),
    'bookings', (select coalesce(json_agg(x), '[]') from bookings x where business_id = v and date >= current_date));
end $$;

create function save_settings(p_token uuid, p_phone text, p_cc text, p_hours jsonb, p_closed jsonb, p_address text, p_maps text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token);
begin
  if jsonb_array_length(p_hours) <> 7 or jsonb_array_length(p_closed) > 200 then raise exception 'Të dhëna të pavlefshme.'; end if;
  if length(_tail(p_phone)) < 8 then raise exception 'Shkruaj telefonin e biznesit.'; end if;
  if exists (select 1 from businesses where _tail(phone) = _tail(p_phone) and id <> v) then raise exception 'Ky numër telefoni është i regjistruar.'; end if;
  update businesses set phone = left(p_phone, 20), cc = left(p_cc, 4), hours = p_hours, closed = p_closed, address = left(trim(p_address), 120), maps = left(trim(p_maps), 300) where id = v;
  return '{}';
end $$;

create function set_theme(p_token uuid, p_theme text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token);
begin
  update businesses set theme = p_theme where id = v;
  return '{}';
end $$;

create function set_photo(p_token uuid, p_photo text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token);
begin
  if p_photo is not null and (p_photo not like 'data:image/jpeg;base64,%' or length(p_photo) > 200000)
    then raise exception 'Të dhëna të pavlefshme.'; end if;
  update businesses set photo = p_photo where id = v;
  return '{}';
end $$;

create function save_service(p_token uuid, p_name text, p_dur int, p_price numeric, p_icon text, p_description text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token);
begin
  if length(coalesce(p_description, '')) > 300 then raise exception 'Detajet e shërbimit duhet të jenë deri në 300 shenja.'; end if;
  insert into services (business_id, name, description, dur, price, icon)
    values (v, p_name, coalesce(trim(p_description), ''), p_dur, p_price, p_icon);
  return '{}';
end $$;

create function update_service(p_token uuid, p_id uuid, p_name text, p_dur int, p_price numeric, p_icon text, p_description text) returns json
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

create function delete_service(p_token uuid, p_id uuid) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token);
begin
  delete from services where id = p_id and business_id = v;
  return '{}';
end $$;

create function add_block(p_token uuid, p_date date, p_start int, p_end int) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token);
begin
  if p_end <= p_start then raise exception 'Ora e mbarimit duhet të jetë pas fillimit.'; end if;
  insert into bookings (business_id, kind, date, start, dur) values (v, 'block', p_date, p_start, p_end - p_start);
  return '{}';
end $$;

create function set_status(p_token uuid, p_id uuid, p_status text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token); x bookings;
begin
  if p_status not in ('pending','approved','cancelled') then raise exception 'Të dhëna të pavlefshme.'; end if;
  perform 1 from businesses where id = v for update;  -- si te book(), kundër rezervimit të dyfishtë
  select * into x from bookings where id = p_id and business_id = v;
  if x.id is null then return '{}'; end if;
  if not x.is_demo and x.status = 'cancelled' and exists (select 1 from bookings o where o.business_id = v and o.id <> x.id and o.date = x.date
      and o.status <> 'cancelled' and not o.is_demo and o.start < x.start + x.dur and x.start < o.start + o.dur)
    then raise exception 'Kjo orë është zënë ndërkohë.'; end if;
  update bookings set status = p_status where id = x.id;
  return '{}';
end $$;

create function delete_booking(p_token uuid, p_id uuid) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token);
begin
  delete from bookings where id = p_id and business_id = v;
  return '{}';
end $$;

create function clear_demo_bookings(p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token);
begin
  delete from bookings where business_id = v and is_demo;
  return '{}';
end $$;

-- Pagesat me kartë: çdo transaksion vlen vetëm një herë.
create table payments (
  txn_id text primary key,
  business_id uuid not null references businesses on delete cascade,
  paid_at timestamptz not null default now()
);
alter table payments enable row level security;

create function extend_subscription(p_slug text, p_txn text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  select id into v from businesses where slug = p_slug;
  if v is null then return '{}'; end if;
  insert into payments (txn_id, business_id) values (p_txn, v) on conflict do nothing;
  if found then
    update businesses set active_until = (greatest(active_until, current_date) + interval '1 month')::date where id = v;
  end if;
  return '{}';
end $$;
revoke execute on function extend_subscription(text, text) from public, anon, authenticated;
grant execute on function extend_subscription(text, text) to service_role;

-- ===== Paneli i adminit (admin.html) =====
create table admins (
  id int primary key default 1 check (id = 1),
  username text not null default 'admin',
  pass_hash text not null,
  fails int not null default 0,
  locked_until timestamptz
);
create unique index admins_username_lower_idx on admins (lower(username));
create table admin_sessions (
  token uuid primary key default gen_random_uuid(),
  expires_at timestamptz not null default now() + interval '12 hours'
);
alter table admins enable row level security;
alter table admin_sessions enable row level security;

create function _admin(p_token uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from admin_sessions where token = p_token and expires_at > now()) then raise exception 'Kyçu sërish.'; end if;
end $$;
revoke execute on function _admin(uuid) from public, anon, authenticated;

create function admin_login(p_username text, p_password text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a admins; t uuid;
begin
  select * into a from admins where id = 1 for update;
  if a.id is null then return json_build_object('error', 'Emri i përdoruesit ose fjalëkalimi është gabim.'); end if;
  if a.locked_until > now() then return json_build_object('error', 'Shumë tentime. Provo pas 15 minutash.'); end if;
  if lower(btrim(coalesce(p_username, ''))) <> lower(a.username)
    or not coalesce(crypt(coalesce(p_password, ''), a.pass_hash) = a.pass_hash, false) then
    update admins set fails = case when fails >= 4 then 0 else fails + 1 end,
      locked_until = case when fails >= 4 then now() + interval '15 minutes' end where id = 1;
    return json_build_object('error', 'Emri i përdoruesit ose fjalëkalimi është gabim.');
  end if;
  update admins set fails = 0, locked_until = null where id = 1;
  insert into admin_sessions default values returning token into t;
  return json_build_object('token', t);
end $$;

create function admin_list(p_token uuid) returns json language plpgsql security definer set search_path = public as $$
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

create function admin_action(p_token uuid, p_slug text, p_action text) returns json
language plpgsql security definer set search_path = public as $$
begin
  perform _admin(p_token);
  update businesses set
    approved = approved or p_action = 'approve',
    blocked = case p_action when 'block' then true when 'unblock' then false else blocked end,
    active_until = case when p_action = 'month' then (greatest(active_until, current_date) + interval '1 month')::date else active_until end
  where slug = p_slug;
  return '{}';
end $$;

-- Fshirja e një biznesi (admini). Tabelat e lidhura fshihen me "on delete cascade".
create function admin_delete_business(p_token uuid, p_slug text) returns json
language plpgsql security definer set search_path = public as $$
begin
  perform _admin(p_token);
  delete from businesses where slug = p_slug;
  if not found then raise exception 'Ky biznes nuk ekziston.'; end if;
  return '{}';
end $$;
revoke execute on function admin_delete_business(uuid, text) from public;
grant execute on function admin_delete_business(uuid, text) to anon, authenticated;

-- ===== PËR TY (pronarin e platformës), ekzekutohet në SQL Editor =====
-- Krijo hyrjen e adminit një herë (username: admin; fjalëkalimi: së paku 12 shenja):
--   insert into admins (username, pass_hash) values ('admin', extensions.crypt('VENDOS-FJALEKALIMIN-KETU', extensions.gen_salt('bf')));
-- Zgjat abonimin me 1 muaj:
--   update businesses set active_until = greatest(active_until, current_date) + interval '1 month' where slug = 'salloni-elira';
-- Kodet që presin t'u dërgohen bizneseve në WhatsApp (dërgoja VETËM te numri i regjistruar):
--   select name, phone, reset_code from businesses where reset_until > now();
-- Ndrysho fjalëkalimin me dorë:
--   update businesses set pass_hash = extensions.crypt('fjalekalimi-i-ri', extensions.gen_salt('bf')), fails = 0, locked_until = null where slug = 'salloni-elira';
