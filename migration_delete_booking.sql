-- Lejon fshirjen e çdo rezervimi një nga një, edhe të rezervimeve shembull.
create or replace function delete_booking(p_token uuid, p_id uuid) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := _auth(p_token);
begin
  delete from bookings where id = p_id and business_id = v;
  return '{}';
end $$;
