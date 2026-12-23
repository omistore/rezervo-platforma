-- Datat pa ngatërresa: një orë = një klient. Ekzekutoje te Supabase → SQL Editor → Run.
-- Mund të ekzekutohet përsëri pa problem. Nuk fshin asnjë rezervim.
-- Duhet ekzekutuar PAS migration_buffer.sql dhe migration_client_instagram.sql.
alter table bookings add column if not exists instagram text;
alter table businesses add column if not exists buffer int not null default 0;

-- 1) Biznesi nuk mund ta bllokojë një orë ku ka klient. Fillimi dhe kohëzgjatja kontrollohen.
create or replace function add_block(p_token uuid, p_date date, p_start int, p_end int) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token); b businesses; n timestamp; x bookings;
begin
  select * into b from businesses where id = v for update;  -- pret nëse një klient po rezervon në të njëjtin çast
  n := now() at time zone (case b.country when 'TR' then 'Europe/Istanbul' when 'DE' then 'Europe/Berlin' else 'Europe/Tirane' end);
  if p_date is null or p_start is null or p_end is null or p_start < 0 or p_end > 1440 or p_date > n::date + 366 then raise exception 'Të dhëna të pavlefshme.'; end if;
  if p_end <= p_start then raise exception 'Ora e mbarimit duhet të jetë pas fillimit.'; end if;
  if p_date + make_interval(mins => p_end) <= n then raise exception 'Kjo orë ka kaluar.'; end if;
  select * into x from bookings where business_id = v and date = p_date and status <> 'cancelled' and not is_demo
    and start < p_end and p_start < start + dur order by (kind = 'block'), start limit 1;
  if x.id is not null then
    if x.kind = 'block' then raise exception 'Kjo kohë është bllokuar tashmë.'; end if;
    raise exception 'Ke një rezervim në këtë kohë. Anuloje atë së pari ose zgjidh orë tjetër.';
  end if;
  insert into bookings (business_id, kind, date, start, dur) values (v, 'block', p_date, p_start, p_end - p_start);
  return '{}';
end $$;

-- 2) Hiqet versioni i vjetër i rezervimit (pa pauzë dhe pa kufij), që të mbetet vetëm një.
drop function if exists book(text, date, int, uuid, text, text, text);
create or replace function book(p_slug text, p_date date, p_start int, p_service uuid, p_name text, p_phone text, p_lang text, p_instagram text default null) returns json
language plpgsql security definer set search_path = public as $$
declare b businesses; s services; h jsonb; n timestamp; ig text;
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
  h := b.hours -> extract(dow from p_date)::int;
  if jsonb_typeof(h) <> 'array' or b.closed ? p_date::text or p_start < (h->>0)::int or p_start + s.dur > (h->>1)::int
    then raise exception 'Kjo orë nuk është e lirë.'; end if;
  if p_date is null or p_start is null then raise exception 'Kjo datë nuk lejohet.'; end if;
  if p_date + make_interval(mins => p_start) <= n or p_date > n::date + 60 then raise exception 'Kjo datë nuk lejohet.'; end if;
  if (select count(*) from bookings where business_id = b.id and phone = p_phone and date >= n::date and status <> 'cancelled' and not is_demo) >= 3
    then raise exception 'Ke arritur numrin maksimal të rezervimeve.'; end if;
  if exists (select 1 from bookings where business_id = b.id and date = p_date and status <> 'cancelled' and not is_demo
      and start < p_start + s.dur + b.buffer and p_start < start + dur + b.buffer)
    then raise exception 'Kjo orë sapo u zu.'; end if;
  if (select count(*) from bookings where business_id = b.id and kind = 'booking' and not is_demo and created_at > now() - interval '10 minutes') >= 10
    then raise exception 'Shumë rezervime për pak kohë. Provo më vonë.'; end if;
  if (select count(*) from bookings where _tail(phone) = _tail(p_phone) and not is_demo and created_at > now() - interval '24 hours') >= 6
    then raise exception 'Ke arritur numrin maksimal të rezervimeve.'; end if;
  begin
    insert into bookings (business_id, date, start, dur, service, price, client, phone, lang, instagram)
      values (b.id, p_date, p_start, s.dur, s.name, s.price, trim(p_name), p_phone, left(p_lang, 2), ig);
  exception when unique_violation then
    raise exception 'Kjo orë sapo u zu.';
  end;
  return '{}';
end $$;
grant execute on function book(text, date, int, uuid, text, text, text, text) to anon, authenticated;

-- 3) Edhe vetë databaza e refuzon të njëjtën orë dy herë.
do $$
begin
  create unique index if not exists bookings_one_per_slot on bookings (business_id, date, start)
    where status <> 'cancelled' and not is_demo and kind = 'booking';
exception when others then raise notice 'Indeksi nuk u krijua: ka rezervime të dyfishta. Anulo njërin dhe ekzekutoje përsëri.';
end $$;

notify pgrst, 'reload schema';

-- 4) Kontrolli: përplasje që ekzistojnë tani. Mirë është të mos dalë asnjë rresht.
select b.name as biznesi, x.date as data, x.start / 60 || ':' || lpad((x.start % 60)::text, 2, '0') as ora_1, y.start / 60 || ':' || lpad((y.start % 60)::text, 2, '0') as ora_2
from bookings x join bookings y on y.business_id = x.business_id and y.date = x.date and y.id > x.id and x.start < y.start + y.dur and y.start < x.start + x.dur
join businesses b on b.id = x.business_id
where x.date >= current_date and x.status <> 'cancelled' and y.status <> 'cancelled' and not x.is_demo and not y.is_demo and not (x.kind = 'block' and y.kind = 'block');
