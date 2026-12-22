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
