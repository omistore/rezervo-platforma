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
