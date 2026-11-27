create extension if not exists pgcrypto with schema extensions;

create type public.support_mode as enum ('vent', 'solve', 'distract', 'none');
create type public.partner_request_status as enum ('pending', 'accepted', 'declined', 'cancelled');
create type public.ping_type as enum ('thinking_of_you', 'good_morning', 'good_night');

create table public.couples (
  id uuid primary key default gen_random_uuid(),
  invite_code text not null unique check (invite_code ~ '^[A-Z0-9]{6}$'),
  anniversary_date date,
  next_reunion_at timestamptz,
  theme_preset text not null default 'cozy',
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique check (username is null or username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null default '',
  avatar_url text,
  timezone text not null default 'UTC',
  city text,
  mood_status text,
  social_battery integer check (social_battery between 1 and 100),
  support_mode public.support_mode not null default 'none',
  cool_down_until timestamptz,
  quiet_hours_start time,
  quiet_hours_end time,
  couple_id uuid references public.couples (id) on delete set null,
  updated_at timestamptz not null default now()
);

create index profiles_couple_id_idx on public.profiles (couple_id);

create table public.partner_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  receiver_id uuid not null references public.profiles (id) on delete cascade,
  status public.partner_request_status not null default 'pending',
  created_at timestamptz not null default now(),
  constraint partner_requests_distinct_users check (sender_id <> receiver_id)
);

create unique index partner_requests_one_pending_direction_idx
  on public.partner_requests (sender_id, receiver_id)
  where status = 'pending';
create index partner_requests_receiver_status_idx
  on public.partner_requests (receiver_id, status, created_at desc);
create index partner_requests_sender_status_idx
  on public.partner_requests (sender_id, status, created_at desc);

create table public.pings (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  type public.ping_type not null,
  message text check (message is null or char_length(message) <= 280),
  created_at timestamptz not null default now()
);

create index pings_couple_created_at_idx on public.pings (couple_id, created_at desc);

create table public.keep_alive (
  id bigint generated always as identity primary key,
  pinged_at timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create or replace function public.validate_profile_timezone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_timezone_names where name = new.timezone) then
    raise exception 'Timezone must be a valid IANA timezone';
  end if;
  return new;
end;
$$;

create trigger profiles_validate_timezone
before insert or update of timezone on public.profiles
for each row execute function public.validate_profile_timezone();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_timezone text := new.raw_user_meta_data ->> 'timezone';
begin
  insert into public.profiles (id, timezone)
  values (
    new.id,
    case
      when exists (select 1 from pg_timezone_names where name = requested_timezone)
        then requested_timezone
      else 'UTC'
    end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.validate_profile_timezone() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;

create or replace function public.create_couple_space()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  caller_couple_id uuid;
  new_couple_id uuid;
  alphabet constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  invite_code text;
  char_position integer;
begin
  if caller_id is null then
    raise exception 'Authentication is required';
  end if;

  select couple_id into caller_couple_id
  from public.profiles
  where id = caller_id
  for update;

  if not found then
    raise exception 'Profile not found';
  end if;
  if caller_couple_id is not null then
    raise exception 'You are already paired';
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

  update public.profiles set couple_id = new_couple_id where id = caller_id;
  update public.partner_requests
  set status = 'cancelled'
  where status = 'pending'
    and (sender_id = caller_id or receiver_id = caller_id);
  return new_couple_id;
end;
$$;

create or replace function public.join_couple_by_code(code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  caller_couple_id uuid;
  target_couple_id uuid;
  member_count integer;
begin
  if caller_id is null then
    raise exception 'Authentication is required';
  end if;

  select couple_id into caller_couple_id
  from public.profiles
  where id = caller_id
  for update;

  if not found then
    raise exception 'Profile not found';
  end if;
  if caller_couple_id is not null then
    raise exception 'You are already paired';
  end if;

  select id into target_couple_id
  from public.couples
  where invite_code = upper(trim(code))
  for update;

  if target_couple_id is null then
    raise exception 'Invite code not found';
  end if;

  select count(*) into member_count
  from public.profiles
  where couple_id = target_couple_id;

  if member_count >= 2 then
    raise exception 'This couple space is already full';
  end if;

  update public.profiles set couple_id = target_couple_id where id = caller_id;
  update public.partner_requests
  set status = 'cancelled'
  where status = 'pending'
    and (
      sender_id in (select id from public.profiles where couple_id = target_couple_id)
      or receiver_id in (select id from public.profiles where couple_id = target_couple_id)
    );
  return target_couple_id;
end;
$$;

create or replace function public.search_profiles(search_term text)
returns table (id uuid, username text, display_name text, avatar_url text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  normalized_term text := lower(trim(search_term));
begin
  if caller_id is null then
    raise exception 'Authentication is required';
  end if;
  if char_length(normalized_term) < 2 then
    return;
  end if;

  return query
  select p.id, p.username, p.display_name, p.avatar_url
  from public.profiles p
  where p.id <> caller_id
    and p.username is not null
    and strpos(p.username, normalized_term) > 0
    and p.couple_id is null
  order by p.username
  limit 10;
end;
$$;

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
  if not found then
    raise exception 'User not found';
  end if;
  if caller_couple_id is not null or receiver_couple_id is not null then
    raise exception 'Both users must be unpaired';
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

create or replace function public.list_partner_requests()
returns table (
  id uuid,
  sender_id uuid,
  receiver_id uuid,
  status public.partner_request_status,
  created_at timestamptz,
  sender_username text,
  sender_display_name text,
  sender_avatar_url text,
  receiver_username text,
  receiver_display_name text,
  receiver_avatar_url text
)
language sql
security definer
set search_path = ''
as $$
  select r.id, r.sender_id, r.receiver_id, r.status, r.created_at,
    sender.username, sender.display_name, sender.avatar_url,
    receiver.username, receiver.display_name, receiver.avatar_url
  from public.partner_requests r
  join public.profiles sender on sender.id = r.sender_id
  join public.profiles receiver on receiver.id = r.receiver_id
  where auth.uid() in (r.sender_id, r.receiver_id)
    and r.status = 'pending'
  order by r.created_at desc;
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
  if sender_couple_id is not null or receiver_couple_id is not null then
    raise exception 'Both users must be unpaired';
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

create or replace function public.unpair_couple()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  caller_couple_id uuid;
begin
  if caller_id is null then
    raise exception 'Authentication is required';
  end if;

  select couple_id into caller_couple_id
  from public.profiles
  where id = caller_id;

  if caller_couple_id is null then
    return;
  end if;

  perform 1 from public.couples where id = caller_couple_id for update;
  if not found then
    return;
  end if;

  perform 1 from public.profiles
  where couple_id = caller_couple_id
  order by id
  for update;
  delete from public.couples where id = caller_couple_id;
end;
$$;

create or replace function public.current_user_couple_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select couple_id from public.profiles where id = auth.uid();
$$;

alter table public.couples enable row level security;
alter table public.profiles enable row level security;
alter table public.partner_requests enable row level security;
alter table public.pings enable row level security;
alter table public.keep_alive enable row level security;

create policy "Users can read their own and partner profile"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (
      couple_id is not null
      and couple_id = (select public.current_user_couple_id())
    )
  );

create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "Couple members can read their couple"
  on public.couples for select to authenticated
  using (id = (select public.current_user_couple_id()));

create policy "Request participants can read requests"
  on public.partner_requests for select to authenticated
  using ((select auth.uid()) in (sender_id, receiver_id));

create policy "Request participants can respond to pending requests"
  on public.partner_requests for update to authenticated
  using (
    status = 'pending'
    and (sender_id = (select auth.uid()) or receiver_id = (select auth.uid()))
  )
  with check (
    (receiver_id = (select auth.uid()) and status = 'declined')
    or (sender_id = (select auth.uid()) and status = 'cancelled')
  );

create policy "Couple members can read pings"
  on public.pings for select to authenticated
  using (couple_id = (select public.current_user_couple_id()));

create policy "Paired users can send their own pings"
  on public.pings for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and couple_id = (select public.current_user_couple_id())
  );

revoke all on public.couples, public.profiles, public.partner_requests, public.pings, public.keep_alive
  from public, anon, authenticated;

grant select on public.profiles to authenticated;
grant update (username, display_name, avatar_url, timezone, city, mood_status,
  social_battery, support_mode, cool_down_until, quiet_hours_start, quiet_hours_end)
  on public.profiles to authenticated;
grant select on public.couples to authenticated;
grant select on public.partner_requests to authenticated;
grant update (status) on public.partner_requests to authenticated;
grant select, insert on public.pings to authenticated;
grant insert on public.keep_alive to service_role;
grant usage, select on sequence public.keep_alive_id_seq to service_role;

revoke all on function public.create_couple_space() from public, anon;
revoke all on function public.join_couple_by_code(text) from public, anon;
revoke all on function public.search_profiles(text) from public, anon;
revoke all on function public.send_partner_request(uuid) from public, anon;
revoke all on function public.list_partner_requests() from public, anon;
revoke all on function public.accept_partner_request(uuid) from public, anon;
revoke all on function public.unpair_couple() from public, anon;
revoke all on function public.current_user_couple_id() from public, anon;
grant execute on function public.create_couple_space() to authenticated;
grant execute on function public.join_couple_by_code(text) to authenticated;
grant execute on function public.search_profiles(text) to authenticated;
grant execute on function public.send_partner_request(uuid) to authenticated;
grant execute on function public.list_partner_requests() to authenticated;
grant execute on function public.accept_partner_request(uuid) to authenticated;
grant execute on function public.unpair_couple() to authenticated;
grant execute on function public.current_user_couple_id() to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'pings'
  ) then
    alter publication supabase_realtime add table public.pings;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'partner_requests'
  ) then
    alter publication supabase_realtime add table public.partner_requests;
  end if;
end;
$$;
