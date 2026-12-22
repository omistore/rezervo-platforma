-- Fshirja e një biznesi nga admini i platformës.
-- Të gjitha tabelat e lidhura (sessions, services, bookings, payments, support_messages;
-- rent_sessions, rent_cars, rent_bookings, rent_blocks, rent_support_messages) kanë "on delete cascade",
-- ndaj fshirja e biznesit i heq edhe rreshtat e tyre.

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

create or replace function admin_delete_business(p_token uuid, p_slug text) returns json
language plpgsql security definer set search_path = public as $$
begin
  perform _admin(p_token);
  delete from businesses where slug = p_slug;
  if not found then raise exception 'Ky biznes nuk ekziston.'; end if;
  return '{}';
end $$;
revoke execute on function admin_delete_business(uuid, text) from public;
grant execute on function admin_delete_business(uuid, text) to anon, authenticated;

notify pgrst, 'reload schema';
