create or replace function public.cancel_empty_couple_space()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  caller_couple_id uuid;
  member_count integer;
begin
  if caller_id is null then
    raise exception 'Authentication is required';
  end if;

  select couple_id into caller_couple_id
  from public.profiles
  where id = caller_id
  for update;

  if caller_couple_id is null then
    raise exception 'You do not have an invite space to cancel';
  end if;

  perform 1 from public.couples where id = caller_couple_id for update;
  if not found then
    raise exception 'Invite space not found';
  end if;

  select count(*) into member_count
  from public.profiles
  where couple_id = caller_couple_id;

  if member_count <> 1 then
    raise exception 'This invite cannot be replaced because another person has already joined';
  end if;

  delete from public.couples where id = caller_couple_id;
end;
$$;

revoke all on function public.cancel_empty_couple_space() from public, anon;
grant execute on function public.cancel_empty_couple_space() to authenticated;
