-- Memories module: countdowns & milestones, Polaroid wall, places on your map, inside jokes & time capsules

create type public.milestone_kind as enum ('countdown', 'milestone');
create type public.milestone_category as enum ('reunion', 'anniversary', 'trip', 'first', 'moment');
create type public.place_status as enum ('visited', 'dream', 'home');

-- Allow couple members to update their shared dates (anniversary_date, next_reunion_at)
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'couples'
      and policyname = 'Couple members can update their couple dates'
  ) then
    create policy "Couple members can update their couple dates"
      on public.couples for update to authenticated
      using (id = (select public.current_user_couple_id()))
      with check (id = (select public.current_user_couple_id()));
  end if;
end;
$$;

grant update (anniversary_date, next_reunion_at) on public.couples to authenticated;

-- 1. Countdowns & milestones
create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  target_date timestamptz not null,
  kind public.milestone_kind not null default 'milestone',
  category public.milestone_category not null default 'moment',
  note text check (note is null or char_length(note) <= 400),
  is_recurring boolean not null default false,
  created_at timestamptz not null default now()
);

create index milestones_couple_target_date_idx on public.milestones (couple_id, target_date asc);

-- 2. Polaroid wall
create table public.polaroids (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  storage_path text not null check (char_length(trim(storage_path)) between 1 and 300),
  caption text not null default '' check (char_length(caption) <= 180),
  taken_on date,
  location_label text check (location_label is null or char_length(location_label) <= 100),
  tilt numeric(4,2) not null default 0 check (tilt between -4 and 4),
  is_favorite boolean not null default false,
  created_at timestamptz not null default now()
);

create index polaroids_couple_created_at_idx on public.polaroids (couple_id, created_at desc);

-- 3. Places on your map
create table public.memory_places (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  city_country text check (city_country is null or char_length(city_country) <= 120),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  status public.place_status not null default 'visited',
  visited_on date,
  story text check (story is null or char_length(story) <= 600),
  created_at timestamptz not null default now()
);

create index memory_places_couple_created_at_idx on public.memory_places (couple_id, created_at desc);

-- 4. Inside jokes
create table public.inside_jokes (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  phrase text not null check (char_length(trim(phrase)) between 1 and 140),
  backstory text check (backstory is null or char_length(backstory) <= 600),
  context_tag text check (context_tag is null or char_length(context_tag) <= 40),
  happened_on date,
  created_at timestamptz not null default now()
);

create index inside_jokes_couple_created_at_idx on public.inside_jokes (couple_id, created_at desc);

-- 5. Time capsules
create table public.time_capsules (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  message text not null check (char_length(trim(message)) between 1 and 2000),
  unlock_at timestamptz not null,
  opened_at timestamptz,
  created_at timestamptz not null default now(),
  constraint time_capsules_open_after_unlock check (opened_at is null or opened_at >= unlock_at)
);

create index time_capsules_couple_unlock_at_idx on public.time_capsules (couple_id, unlock_at asc);

-- Helper RPC to safely unseal a time capsule once its unlock time has arrived
create or replace function public.open_time_capsule(capsule_id uuid)
returns public.time_capsules
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  caller_couple_id uuid;
  capsule_row public.time_capsules;
begin
  if caller_id is null then
    raise exception 'Authentication is required';
  end if;

  select couple_id into caller_couple_id
  from public.profiles
  where id = caller_id;

  if caller_couple_id is null then
    raise exception 'You must be paired to open a time capsule';
  end if;

  select * into capsule_row
  from public.time_capsules
  where id = capsule_id
    and couple_id = caller_couple_id
  for update;

  if not found then
    raise exception 'Time capsule not found';
  end if;

  if capsule_row.unlock_at > now() then
    raise exception 'This time capsule is still sealed';
  end if;

  if capsule_row.opened_at is null then
    update public.time_capsules
    set opened_at = now()
    where id = capsule_id
    returning * into capsule_row;
  end if;

  return capsule_row;
end;
$$;

revoke all on function public.open_time_capsule(uuid) from public, anon;
grant execute on function public.open_time_capsule(uuid) to authenticated;

-- Enable Row Level Security
alter table public.milestones enable row level security;
alter table public.polaroids enable row level security;
alter table public.memory_places enable row level security;
alter table public.inside_jokes enable row level security;
alter table public.time_capsules enable row level security;

-- Milestones RLS
create policy "Couple members can read milestones"
  on public.milestones for select to authenticated
  using (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can add milestones"
  on public.milestones for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and couple_id = (select public.current_user_couple_id())
  );

create policy "Couple members can update milestones"
  on public.milestones for update to authenticated
  using (couple_id = (select public.current_user_couple_id()))
  with check (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can delete milestones"
  on public.milestones for delete to authenticated
  using (couple_id = (select public.current_user_couple_id()));

-- Polaroids RLS
create policy "Couple members can read polaroids"
  on public.polaroids for select to authenticated
  using (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can add polaroids"
  on public.polaroids for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and couple_id = (select public.current_user_couple_id())
    and split_part(storage_path, '/', 1) = (select public.current_user_couple_id())::text
  );

create policy "Couple members can update polaroids"
  on public.polaroids for update to authenticated
  using (couple_id = (select public.current_user_couple_id()))
  with check (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can delete polaroids"
  on public.polaroids for delete to authenticated
  using (couple_id = (select public.current_user_couple_id()));

-- Memory places RLS
create policy "Couple members can read memory places"
  on public.memory_places for select to authenticated
  using (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can add memory places"
  on public.memory_places for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and couple_id = (select public.current_user_couple_id())
  );

create policy "Couple members can update memory places"
  on public.memory_places for update to authenticated
  using (couple_id = (select public.current_user_couple_id()))
  with check (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can delete memory places"
  on public.memory_places for delete to authenticated
  using (couple_id = (select public.current_user_couple_id()));

-- Inside jokes RLS
create policy "Couple members can read inside jokes"
  on public.inside_jokes for select to authenticated
  using (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can add inside jokes"
  on public.inside_jokes for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and couple_id = (select public.current_user_couple_id())
  );

create policy "Couple members can update inside jokes"
  on public.inside_jokes for update to authenticated
  using (couple_id = (select public.current_user_couple_id()))
  with check (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can delete inside jokes"
  on public.inside_jokes for delete to authenticated
  using (couple_id = (select public.current_user_couple_id()));

-- Time capsules RLS
create policy "Couple members can read time capsules"
  on public.time_capsules for select to authenticated
  using (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can add time capsules"
  on public.time_capsules for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and couple_id = (select public.current_user_couple_id())
    and opened_at is null
  );

create policy "Couple members can delete time capsules"
  on public.time_capsules for delete to authenticated
  using (couple_id = (select public.current_user_couple_id()));

-- Explicit table & column grants
revoke all on public.milestones, public.polaroids, public.memory_places, public.inside_jokes, public.time_capsules
  from public, anon, authenticated;

grant select, insert, delete on public.milestones to authenticated;
grant update (title, target_date, kind, category, note, is_recurring) on public.milestones to authenticated;

grant select, insert, delete on public.polaroids to authenticated;
grant update (caption, taken_on, location_label, tilt, is_favorite) on public.polaroids to authenticated;

grant select, insert, delete on public.memory_places to authenticated;
grant update (name, city_country, latitude, longitude, status, visited_on, story) on public.memory_places to authenticated;

grant select, insert, delete on public.inside_jokes to authenticated;
grant update (phrase, backstory, context_tag, happened_on) on public.inside_jokes to authenticated;

grant select, insert, delete on public.time_capsules to authenticated;

-- Add tables to Supabase Realtime publication
do $$
declare
  tbl text;
begin
  foreach tbl in array array['couples', 'milestones', 'polaroids', 'memory_places', 'inside_jokes', 'time_capsules']
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end;
$$;
