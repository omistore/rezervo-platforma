-- Biseda biznes <-> admin (mesazhe mbështetjeje). Ekzekutoje një herë te Supabase SQL Editor.
create table if not exists support_messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  from_admin boolean not null default false,
  body text not null default '' check (length(body) <= 1000),
  image text check (image is null or (image like 'data:image/jpeg;base64,%' and length(image) <= 300000)),
  created_at timestamptz not null default now(),
  check (length(body) > 0 or image is not null),
  read_by_admin boolean not null default false,
  read_by_business boolean not null default false
);
create index if not exists support_messages_biz_idx on support_messages (business_id, created_at);
alter table support_messages enable row level security;

-- Biznesi dërgon mesazh te admini.
drop function if exists support_send(uuid, text);
create or replace function support_send(p_token uuid, p_body text, p_image text default null) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token); t text := trim(coalesce(p_body, '')); im text := nullif(p_image, '');
begin
  if length(t) > 1000 or (length(t) < 1 and im is null) then raise exception 'Shkruaj një mesazh ose shto një foto.'; end if;
  if im is not null and (im not like 'data:image/jpeg;base64,%' or length(im) > 300000) then raise exception 'Fotoja nuk është e vlefshme.'; end if;
  if (select count(*) from support_messages where business_id = v and not from_admin and created_at > now() - interval '1 hour') >= 20
    then raise exception 'Shumë mesazhe për pak kohë. Provo më vonë.'; end if;
  insert into support_messages (business_id, from_admin, body, image, read_by_business) values (v, false, t, im, true);
  return '{}';
end $$;

-- Biznesi i lexon mesazhet e veta; p_mark = true i shënon si të lexuara.
create or replace function support_thread(p_token uuid, p_mark boolean default true) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token); u int;
begin
  select count(*) into u from support_messages where business_id = v and from_admin and not read_by_business;
  if p_mark then update support_messages set read_by_business = true where business_id = v and from_admin and not read_by_business; end if;
  return json_build_object('unread', case when p_mark then 0 else u end,
    'messages', (select coalesce(json_agg(json_build_object('from_admin', m.from_admin, 'body', m.body, 'image', m.image, 'at', m.created_at) order by m.created_at), '[]')
                 from (select * from support_messages where business_id = v order by created_at desc limit 100) m));
end $$;

-- Admini: lista e bisedave (me numrin e mesazheve të palexuara).
create or replace function admin_support_summary(p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  perform _admin(p_token);
  return (select coalesce(json_agg(r order by r.unread desc, r.last_at desc), '[]') from (
    select b.name, b.slug,
      (select count(*) from support_messages m where m.business_id = b.id and not m.from_admin and not m.read_by_admin) as unread,
      (select body from support_messages m where m.business_id = b.id order by created_at desc limit 1) as last_body,
      (select max(created_at) from support_messages m where m.business_id = b.id) as last_at
    from businesses b where exists (select 1 from support_messages m where m.business_id = b.id)
  ) r);
end $$;

-- Admini e hap një bisedë (i shënon si të lexuara).
create or replace function admin_support_thread(p_token uuid, p_slug text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  perform _admin(p_token);
  select id into v from businesses where slug = p_slug;
  if v is null then raise exception 'Ky biznes nuk ekziston.'; end if;
  update support_messages set read_by_admin = true where business_id = v and not from_admin and not read_by_admin;
  return (select coalesce(json_agg(json_build_object('from_admin', m.from_admin, 'body', m.body, 'image', m.image, 'at', m.created_at) order by m.created_at), '[]')
          from (select * from support_messages where business_id = v order by created_at desc limit 200) m);
end $$;

-- Admini i përgjigjet biznesit.
create or replace function admin_support_reply(p_token uuid, p_slug text, p_body text) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid; t text := trim(coalesce(p_body, ''));
begin
  perform _admin(p_token);
  select id into v from businesses where slug = p_slug;
  if v is null then raise exception 'Ky biznes nuk ekziston.'; end if;
  if length(t) < 1 or length(t) > 1000 then raise exception 'Mesazhi duhet të ketë 1 deri 1000 shenja.'; end if;
  insert into support_messages (business_id, from_admin, body, read_by_admin) values (v, true, t, true);
  return '{}';
end $$;

grant execute on function support_send(uuid, text, text) to anon, authenticated;
grant execute on function support_thread(uuid, boolean) to anon, authenticated;
grant execute on function admin_support_summary(uuid) to anon, authenticated;
grant execute on function admin_support_thread(uuid, text) to anon, authenticated;
grant execute on function admin_support_reply(uuid, text, text) to anon, authenticated;
