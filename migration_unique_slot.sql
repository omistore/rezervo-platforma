-- Siguron që një orë dhe datë mund ta rezervojë vetëm 1 person.
-- 1) Shfaq dublikatat ekzistuese (nëse ka). Nëse del ndonjë rresht, anuloje njërin nga paneli.
select business_id, date, start, count(*) as sa, string_agg(client, ', ') as klientet
from bookings
where status <> 'cancelled' and not is_demo and kind = 'booking'
group by business_id, date, start having count(*) > 1;

-- 2) Bllokim i fortë në databazë: dy rezervime aktive nuk mund të kenë të njëjtën orë.
do $$
begin
  create unique index if not exists bookings_one_per_slot
    on bookings (business_id, date, start)
    where status <> 'cancelled' and not is_demo and kind = 'booking';
exception when others then
  raise notice 'Indeksi nuk u krijua (ka dublikata): %. Anuloji dublikatat dhe ekzekutoje përsëri.', sqlerrm;
end $$;

-- 3) Versioni i fundit i book (me pauzën mes termineve) dhe mesazh i pastër nëse dikush e zë orën njëkohësisht.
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

notify pgrst, 'reload schema';
