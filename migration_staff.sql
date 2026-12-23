-- PUNËTORËT (vetëm sallon/orare). Ekzekutoje një herë te Supabase SQL Editor.
-- Gjithçka është SHTESË: funksionet ekzistuese (book, get_busy, owner_data...) nuk ndryshojnë.
-- Biznesi pa punëtorë punon saktësisht si më parë. Rentin nuk e prek.

create table if not exists staff (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses on delete cascade,
  name text not null check (length(name) between 1 and 40),
  hours jsonb,     -- 7 elemente (si orari i biznesit); null = si orari i biznesit
  services jsonb,  -- varg me id shërbimesh; null = të gjitha shërbimet
  created_at timestamptz not null default now()
);
create index if not exists staff_business_idx on staff (business_id);
alter table staff enable row level security;

alter table bookings add column if not exists staff_id uuid references staff(id) on delete set null;

-- Indeksi i vjetër lejonte vetëm 1 rezervim për orë për biznes. Tani lejohet 1 për orë për punëtor.
drop index if exists bookings_one_per_slot;
create unique index if not exists bookings_one_per_slot_staff
  on bookings (business_id, date, start, coalesce(staff_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status <> 'cancelled' and not is_demo and kind = 'booking';

-- Lista publike e punëtorëve (për faqen e rezervimit)
create or replace function get_staff(p_slug text) returns json
language sql security definer set search_path = public stable as $$
  select coalesce(json_agg(json_build_object('id', s.id, 'name', s.name, 'hours', s.hours, 'services', s.services) order by s.created_at, s.id), '[]')
  from staff s join businesses b on b.id = s.business_id where b.slug = p_slug
$$;

-- Orët e zëna me punëtorin (blloqet dhe rezervimet e vjetra kanë staff = null dhe zënë të gjithë)
create or replace function get_busy2(p_slug text, p_date date) returns json
language sql security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('start', k.start, 'dur', k.dur, 'staff', k.staff_id)), '[]')
  from bookings k join businesses b on b.id = k.business_id
  where b.slug = p_slug and k.date = p_date and k.status <> 'cancelled' and not k.is_demo
$$;

-- Për pronarin
create or replace function owner_staff(p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token);
begin
  return (select coalesce(json_agg(json_build_object('id', s.id, 'name', s.name, 'hours', s.hours, 'services', s.services) order by s.created_at, s.id), '[]') from staff s where s.business_id = v);
end $$;

create or replace function staff_save(p_token uuid, p_id uuid, p_name text, p_hours jsonb, p_services jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token); nm text := left(trim(coalesce(p_name, '')), 40);
begin
  if length(nm) < 1 then raise exception 'Shkruaj emrin e punëtorit.'; end if;
  if p_hours is not null and (jsonb_typeof(p_hours) <> 'array' or jsonb_array_length(p_hours) <> 7) then raise exception 'Të dhëna të pavlefshme.'; end if;
  if p_services is not null then
    if jsonb_typeof(p_services) <> 'array' or jsonb_array_length(p_services) > 200 then raise exception 'Të dhëna të pavlefshme.'; end if;
    if exists (select 1 from jsonb_array_elements_text(p_services) e where e not in (select id::text from services where business_id = v)) then raise exception 'Të dhëna të pavlefshme.'; end if;
  end if;
  if p_id is null then
    if (select count(*) from staff where business_id = v) >= 30 then raise exception 'Mjaft punëtorë.'; end if;
    insert into staff (business_id, name, hours, services) values (v, nm, p_hours, p_services);
  else
    update staff set name = nm, hours = p_hours, services = p_services where id = p_id and business_id = v;
    if not found then raise exception 'Punëtori nuk ekziston.'; end if;
  end if;
  return '{}';
end $$;

create or replace function staff_delete(p_token uuid, p_id uuid) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token);
begin
  if exists (select 1 from bookings where staff_id = p_id and business_id = v and date >= current_date and status <> 'cancelled' and not is_demo)
    then raise exception 'Ky punëtor ka rezervime të ardhshme. Anuloji ose fshiji ato së pari.'; end if;
  delete from staff where id = p_id and business_id = v;
  return '{}';
end $$;

-- Rezervimi me punëtor. p_staff = null → sistemi cakton një punëtor të lirë.
create or replace function book_staff(p_slug text, p_date date, p_start int, p_service uuid, p_staff uuid, p_name text, p_phone text, p_lang text, p_instagram text default null) returns json
language plpgsql security definer set search_path = public as $$
declare b businesses; s services; h jsonb; sh jsonb; n timestamp; ig text; st staff; pick uuid; has_staff boolean; found_one boolean := false; dw int;
begin
  select * into b from businesses where slug = p_slug for update;  -- ndalon rezervimet e dyfishta
  if b.id is null or not b.approved or b.blocked or b.active_until < current_date then raise exception 'Rezervimet nuk janë aktive.'; end if;
  n := now() at time zone (case b.country when 'TR' then 'Europe/Istanbul' when 'DE' then 'Europe/Berlin' else 'Europe/Tirane' end);
  select * into s from services where id = p_service and business_id = b.id;
  if s.id is null then raise exception 'Shërbimi nuk ekziston.'; end if;
  if length(trim(p_name)) < 2 or length(p_name) > 40 or length(regexp_replace(p_phone, '\D', '', 'g')) < 8 or length(p_phone) > 20
    then raise exception 'Kontrollo emrin dhe numrin.'; end if;
  ig := nullif(trim(both '@' from trim(coalesce(p_instagram, ''))), '');
  if ig is not null and ig !~ '^[A-Za-z0-9._]{1,30}$' then raise exception 'Instagram nuk është i saktë.'; end if;
  dw := extract(dow from p_date)::int;
  h := b.hours -> dw;
  if jsonb_typeof(h) <> 'array' or b.closed ? p_date::text or p_start < (h->>0)::int or p_start + s.dur > (h->>1)::int
    then raise exception 'Kjo orë nuk është e lirë.'; end if;
  if p_date + make_interval(mins => p_start) <= n or p_date > n::date + 60 then raise exception 'Kjo datë nuk lejohet.'; end if;
  if (select count(*) from bookings where business_id = b.id and phone = p_phone and date >= n::date and status <> 'cancelled' and not is_demo) >= 3
    then raise exception 'Ke arritur numrin maksimal të rezervimeve.'; end if;
  if (select count(*) from bookings where business_id = b.id and kind = 'booking' and not is_demo and created_at > now() - interval '10 minutes') >= 10
    then raise exception 'Shumë rezervime për pak kohë. Provo më vonë.'; end if;
  if (select count(*) from bookings where _tail(phone) = _tail(p_phone) and not is_demo and created_at > now() - interval '24 hours') >= 6
    then raise exception 'Ke arritur numrin maksimal të rezervimeve.'; end if;

  select exists (select 1 from staff where business_id = b.id) into has_staff;
  if not has_staff then
    -- pa punëtorë: sjellja e vjetër (një kalendar)
    if exists (select 1 from bookings where business_id = b.id and date = p_date and status <> 'cancelled' and not is_demo
        and start < p_start + s.dur + b.buffer and p_start < start + dur + b.buffer)
      then raise exception 'Kjo orë sapo u zu.'; end if;
    pick := null;
  else
    for st in
      select * from staff x where x.business_id = b.id and (p_staff is null or x.id = p_staff)
        and (x.services is null or x.services ? p_service::text)
      order by (select count(*) from bookings k where k.staff_id = x.id and k.date = p_date and k.status <> 'cancelled' and not k.is_demo), x.created_at, x.id
    loop
      found_one := true;
      if st.hours is not null then
        sh := st.hours -> dw;
        if jsonb_typeof(sh) <> 'array' or p_start < (sh->>0)::int or p_start + s.dur > (sh->>1)::int then continue; end if;
      end if;
      if exists (select 1 from bookings where business_id = b.id and date = p_date and status <> 'cancelled' and not is_demo
          and (staff_id = st.id or staff_id is null)
          and start < p_start + s.dur + b.buffer and p_start < start + dur + b.buffer) then continue; end if;
      pick := st.id; exit;
    end loop;
    if pick is null then
      if not found_one then raise exception 'Ky shërbim nuk ka punëtor të lirë.'; end if;
      raise exception 'Kjo orë sapo u zu.';
    end if;
  end if;
  begin
    insert into bookings (business_id, date, start, dur, service, price, client, phone, lang, instagram, staff_id)
      values (b.id, p_date, p_start, s.dur, s.name, s.price, trim(p_name), p_phone, left(p_lang, 2), ig, pick);
  exception when unique_violation then
    raise exception 'Kjo orë sapo u zu.';
  end;
  return '{}';
end $$;

grant execute on function get_staff(text), get_busy2(text, date), owner_staff(uuid), staff_save(uuid, uuid, text, jsonb, jsonb),
  staff_delete(uuid, uuid), book_staff(text, date, int, uuid, uuid, text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
