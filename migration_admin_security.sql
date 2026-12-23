-- Siguria e adminit. Ekzekutoje te Supabase → SQL Editor → Run. Mund të ekzekutohet përsëri pa problem.
-- Nuk fshin asnjë biznes, klient a rezervim. Pas ekzekutimit duhet të kyçesh sërish te admini.

-- 1) "Dil" e mbyll hyrjen edhe në server, në të gjitha pajisjet.
create or replace function admin_logout(p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from admin_sessions where token = p_token and expires_at > now()) then
    delete from admin_sessions;
  end if;
  return '{}';
end $$;
revoke execute on function admin_logout(uuid) from public;
grant execute on function admin_logout(uuid) to anon, authenticated;

-- 2) Kur ndryshon fjalëkalimi i adminit, mbyllen të gjitha hyrjet e vjetra.
create or replace function _admin_pass_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from admin_sessions;
  return new;
end $$;
revoke execute on function _admin_pass_changed() from public, anon, authenticated;
drop trigger if exists admin_pass_changed on admins;
create trigger admin_pass_changed after update of pass_hash on admins
  for each row when (old.pass_hash is distinct from new.pass_hash) execute function _admin_pass_changed();

-- 3) Mbyll hyrjet e hapura deri tani.
delete from admin_sessions;

-- 4) Mbrojtje e dyfishtë: faqja përdor vetëm funksionet, kurrë tabelat drejtpërdrejt.
do $$
declare t record;
begin
  for t in select c.oid::regclass as r from pg_class c
           where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
             and pg_get_userbyid(c.relowner) = current_user loop
    execute format('alter table %s enable row level security', t.r);
    execute format('revoke all on %s from anon, authenticated', t.r);
  end loop;
end $$;

-- 5) Funksionet e brendshme nuk thirren nga jashtë.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as s from pg_proc p where p.pronamespace = 'public'::regnamespace
           and p.proname in ('_admin', '_auth', '_rent_auth', '_rent_photos_ok', '_support_email', 'extend_subscription', 'claim_reset_sms') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.s);
  end loop;
end $$;

notify pgrst, 'reload schema';

-- 6) Kontrolli: duhet të dalë një rresht ku të dyja janë "OK".
select
  case when exists (select 1 from admins where pass_hash = extensions.crypt('admin1234', pass_hash))
       then 'NDËRROJE MENJËHERË (është fjalëkalimi i demos)' else 'OK' end as fjalekalimi_i_adminit,
  case when exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
         and (not c.relrowsecurity or has_table_privilege('anon', c.oid, 'select, insert, update, delete')))
       then 'KA TABELË TË HAPUR' else 'OK' end as tabelat;
