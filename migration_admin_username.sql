-- Admin login now uses a username and password. Existing password hashes are preserved.
alter table public.admins add column if not exists username text;
update public.admins set username = 'admin' where username is null or btrim(username) = '';
alter table public.admins alter column username set default 'admin';
alter table public.admins alter column username set not null;
create unique index if not exists admins_username_lower_idx on public.admins (lower(username));

drop function if exists public.admin_login(text);
create or replace function public.admin_login(p_username text, p_password text) returns json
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

notify pgrst, 'reload schema';
