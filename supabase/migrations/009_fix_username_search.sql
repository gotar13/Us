-- 009_fix_username_search.sql
-- Fixes username search returning 0 results due to RLS on public.profiles,
-- 1-person waiting couple_id exclusions, missing @-stripping, and display_name matching.

-- 1. Ensure every auth.users account has a corresponding public.profiles row
insert into public.profiles (id, timezone)
select
  u.id,
  case
    when exists (
      select 1
      from pg_timezone_names
      where name = u.raw_user_meta_data ->> 'timezone'
    )
      then u.raw_user_meta_data ->> 'timezone'
    else 'UTC'
  end
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null
on conflict (id) do nothing;

create index if not exists profiles_username_lower_idx
  on public.profiles (lower(username));

create index if not exists profiles_display_name_lower_idx
  on public.profiles (lower(display_name));

-- 2. Safe SECURITY DEFINER RPC to search users by username or display_name
--    without opening broad SELECT RLS on private profile columns.
create or replace function public.search_users_by_username(search_term text)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  cleaned text := regexp_replace(trim(coalesce(search_term, '')), '^@+', '');
  escaped text;
begin
  if caller_id is null then
    raise exception 'Authentication is required';
  end if;

  if char_length(cleaned) < 1 then
    return;
  end if;

  -- Escape LIKE wildcards so underscores in usernames match accurately
  escaped := replace(replace(replace(cleaned, '\', '\\'), '%', '\%'), '_', '\_');

  return query
  select
    p.id,
    p.username,
    p.display_name,
    p.avatar_url
  from public.profiles p
  where p.id <> caller_id
    and (
      p.username is not null
      or nullif(trim(coalesce(p.display_name, '')), '') is not null
    )
    and (
      (p.username is not null and p.username ilike '%' || escaped || '%' escape '\')
      or p.display_name ilike '%' || escaped || '%' escape '\'
    )
    -- Exclude users already in a completed (2-person) couple,
    -- while still showing users who only generated a 1-person waiting invite code
    and (
      p.couple_id is null
      or (
        select count(*)
        from public.profiles member
        where member.couple_id = p.couple_id
      ) < 2
    )
  order by
    case
      when p.username is not null and lower(p.username) = lower(cleaned) then 0
      when p.username is not null and p.username ilike escaped || '%' escape '\' then 1
      when p.display_name ilike escaped || '%' escape '\' then 2
      else 3
    end,
    coalesce(p.username, p.display_name),
    p.id
  limit 10;
end;
$$;

-- Keep legacy search_profiles aligned with the improved logic
create or replace function public.search_profiles(search_term text)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text
)
language sql
security definer
set search_path = ''
as $$
  select id, username, display_name, avatar_url
  from public.search_users_by_username(search_term);
$$;

-- 3. Allow sending & accepting partner requests even if either user had created
--    an unjoined 1-person invite code space (< 2 members).
create or replace function public.send_partner_request(receiver_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  caller_couple_id uuid;
  receiver_couple_id uuid;
  caller_couple_members integer := 0;
  receiver_couple_members integer := 0;
  request_id uuid;
begin
  if caller_id is null then
    raise exception 'Authentication is required';
  end if;
  if receiver_id = caller_id then
    raise exception 'You cannot send a request to yourself';
  end if;

  perform 1 from public.profiles
  where id in (caller_id, receiver_id)
  order by id
  for update;

  if (select count(*) from public.profiles where id in (caller_id, receiver_id)) <> 2 then
    raise exception 'User not found';
  end if;

  select couple_id into caller_couple_id from public.profiles where id = caller_id;
  select couple_id into receiver_couple_id from public.profiles where id = receiver_id;

  if caller_couple_id is not null then
    select count(*) into caller_couple_members
    from public.profiles
    where couple_id = caller_couple_id;
  end if;

  if receiver_couple_id is not null then
    select count(*) into receiver_couple_members
    from public.profiles
    where couple_id = receiver_couple_id;
  end if;

  if caller_couple_members >= 2 or receiver_couple_members >= 2 then
    raise exception 'One of these accounts is already paired in a couple space';
  end if;

  if exists (
    select 1 from public.partner_requests r
    where r.status = 'pending'
      and ((r.sender_id = caller_id and r.receiver_id = receiver_id)
        or (r.sender_id = receiver_id and r.receiver_id = caller_id))
  ) then
    raise exception 'A pending request already exists between these users';
  end if;

  insert into public.partner_requests (sender_id, receiver_id)
  values (caller_id, receiver_id)
  returning id into request_id;

  return request_id;
end;
$$;

create or replace function public.accept_partner_request(request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  request_row public.partner_requests%rowtype;
  sender_couple_id uuid;
  receiver_couple_id uuid;
  sender_couple_members integer := 0;
  receiver_couple_members integer := 0;
  new_couple_id uuid;
  alphabet constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  invite_code text;
  char_position integer;
begin
  if caller_id is null then
    raise exception 'Authentication is required';
  end if;

  select * into request_row
  from public.partner_requests
  where id = request_id;

  if not found or request_row.receiver_id <> caller_id or request_row.status <> 'pending' then
    raise exception 'Pending request not found';
  end if;

  perform 1 from public.profiles
  where id in (request_row.sender_id, request_row.receiver_id)
  order by id
  for update;

  select * into request_row
  from public.partner_requests
  where id = request_id
  for update;

  if not found or request_row.receiver_id <> caller_id or request_row.status <> 'pending' then
    raise exception 'Pending request not found';
  end if;

  select couple_id into sender_couple_id from public.profiles where id = request_row.sender_id;
  select couple_id into receiver_couple_id from public.profiles where id = request_row.receiver_id;

  if sender_couple_id is not null then
    select count(*) into sender_couple_members
    from public.profiles
    where couple_id = sender_couple_id;
  end if;

  if receiver_couple_id is not null then
    select count(*) into receiver_couple_members
    from public.profiles
    where couple_id = receiver_couple_id;
  end if;

  if sender_couple_members >= 2 or receiver_couple_members >= 2 then
    raise exception 'Both users must not already be in a completed couple';
  end if;

  loop
    invite_code := '';
    for char_position in 1..6 loop
      invite_code := invite_code || substr(alphabet, (get_byte(extensions.gen_random_bytes(1), 0) % 36) + 1, 1);
    end loop;

    begin
      insert into public.couples (invite_code)
      values (invite_code)
      returning id into new_couple_id;
      exit;
    exception when unique_violation then
      continue;
    end;
  end loop;

  update public.profiles
  set couple_id = new_couple_id
  where id in (request_row.sender_id, request_row.receiver_id);

  -- Clean up any abandoned 1-person waiting couple rows
  if sender_couple_id is not null then
    delete from public.couples c
    where c.id = sender_couple_id
      and not exists (select 1 from public.profiles p where p.couple_id = c.id);
  end if;

  if receiver_couple_id is not null and receiver_couple_id is distinct from sender_couple_id then
    delete from public.couples c
    where c.id = receiver_couple_id
      and not exists (select 1 from public.profiles p where p.couple_id = c.id);
  end if;

  update public.partner_requests
  set status = 'cancelled'
  where status = 'pending'
    and id <> request_row.id
    and (sender_id in (request_row.sender_id, request_row.receiver_id)
      or receiver_id in (request_row.sender_id, request_row.receiver_id));

  update public.partner_requests set status = 'accepted' where id = request_row.id;
  return new_couple_id;
end;
$$;

revoke all on function public.search_users_by_username(text) from public, anon;
revoke all on function public.search_profiles(text) from public, anon;
revoke all on function public.send_partner_request(uuid) from public, anon;
revoke all on function public.accept_partner_request(uuid) from public, anon;

grant execute on function public.search_users_by_username(text) to authenticated;
grant execute on function public.search_profiles(text) to authenticated;
grant execute on function public.send_partner_request(uuid) to authenticated;
grant execute on function public.accept_partner_request(uuid) to authenticated;
