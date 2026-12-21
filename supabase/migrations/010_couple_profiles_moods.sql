-- 010_couple_profiles_moods.sql
-- Full-stack Individual & Couple Profiles: live moods, social battery (0-100),
-- current activity, current needs, bio, love language, birthday, shared couple mood,
-- strict couple-scoped RLS, column grants, and Supabase Realtime publication.

-- ============================================================================
-- 1. Individual Profile Fields (public.profiles)
-- ============================================================================

-- Widen social_battery constraint from (1..100) to (0..100) and default to 75
do $$
declare
  con_name text;
begin
  for con_name in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'profiles'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%social_battery%'
  loop
    execute format('alter table public.profiles drop constraint if exists %I', con_name);
  end loop;
end;
$$;

alter table public.profiles
  alter column social_battery set default 75;

update public.profiles
set social_battery = 75
where social_battery is null;

alter table public.profiles
  add constraint profiles_social_battery_range_check
    check (social_battery is null or (social_battery between 0 and 100));

alter table public.profiles
  add column if not exists bio text check (bio is null or char_length(bio) <= 300),
  add column if not exists individual_mood text check (individual_mood is null or char_length(individual_mood) <= 40),
  add column if not exists individual_mood_note text check (individual_mood_note is null or char_length(individual_mood_note) <= 160),
  add column if not exists social_battery_label text check (social_battery_label is null or char_length(social_battery_label) <= 40),
  add column if not exists current_activity text check (current_activity is null or char_length(current_activity) <= 40),
  add column if not exists need_right_now text check (need_right_now is null or char_length(need_right_now) <= 40),
  add column if not exists love_language text check (love_language is null or char_length(love_language) <= 60),
  add column if not exists birthday date,
  add column if not exists status_updated_at timestamptz;

-- Automatically refresh status_updated_at whenever mood, battery, activity, or need changes
create or replace function public.touch_profile_status_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (
    new.individual_mood is distinct from old.individual_mood
    or new.individual_mood_note is distinct from old.individual_mood_note
    or new.social_battery is distinct from old.social_battery
    or new.social_battery_label is distinct from old.social_battery_label
    or new.current_activity is distinct from old.current_activity
    or new.need_right_now is distinct from old.need_right_now
  ) then
    new.status_updated_at := now();
  end if;
  return new;
end;
$$;

revoke all on function public.touch_profile_status_updated_at() from public, anon, authenticated;

drop trigger if exists profiles_touch_status_updated_at on public.profiles;
create trigger profiles_touch_status_updated_at
before update on public.profiles
for each row execute function public.touch_profile_status_updated_at();

-- ============================================================================
-- 2. Shared Couple Profile Fields (public.couples)
-- ============================================================================

alter table public.couples
  add column if not exists couple_name text check (couple_name is null or char_length(couple_name) <= 80),
  add column if not exists anniversary_date date,
  add column if not exists couple_mood text check (couple_mood is null or char_length(couple_mood) <= 50),
  add column if not exists couple_mood_note text check (couple_mood_note is null or char_length(couple_mood_note) <= 180),
  add column if not exists couple_mood_updated_by uuid references public.profiles (id) on delete set null,
  add column if not exists couple_mood_updated_at timestamptz;

-- Enforce authentic couple_mood_updated_by and timestamp when shared mood changes
create or replace function public.touch_couple_mood_metadata()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (
    new.couple_mood is distinct from old.couple_mood
    or new.couple_mood_note is distinct from old.couple_mood_note
  ) then
    new.couple_mood_updated_at := now();
    if auth.uid() is not null then
      new.couple_mood_updated_by := auth.uid();
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.touch_couple_mood_metadata() from public, anon, authenticated;

drop trigger if exists couples_touch_mood_metadata on public.couples;
create trigger couples_touch_mood_metadata
before update on public.couples
for each row execute function public.touch_couple_mood_metadata();

-- ============================================================================
-- 3. Row Level Security (RLS) & Column Grants
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.couples enable row level security;

-- Profiles SELECT: strictly own row OR paired partner sharing the same active couple_id
drop policy if exists "Users can read their own and partner profile" on public.profiles;
create policy "Users can read their own and partner profile"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (
      couple_id is not null
      and couple_id = (select public.current_user_couple_id())
      and exists (
        select 1
        from public.couples c
        where c.id = public.profiles.couple_id
      )
    )
  );

-- Profiles UPDATE: strictly own row
drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Couples SELECT: strictly members of that couple
drop policy if exists "Couple members can read their couple" on public.couples;
create policy "Couple members can read their couple"
  on public.couples for select to authenticated
  using (id = (select public.current_user_couple_id()));

-- Couples UPDATE: both members of the couple can update shared profile & mood fields
drop policy if exists "Couple members can update their couple dates" on public.couples;
drop policy if exists "Couple members can update their shared couple profile" on public.couples;
create policy "Couple members can update their shared couple profile"
  on public.couples for update to authenticated
  using (id = (select public.current_user_couple_id()))
  with check (id = (select public.current_user_couple_id()));

-- Explicit column-level UPDATE grants (matching 001..009 least-privilege model)
grant select on public.profiles to authenticated;
grant update (
  username,
  display_name,
  avatar_url,
  bio,
  individual_mood,
  individual_mood_note,
  social_battery,
  social_battery_label,
  current_activity,
  need_right_now,
  love_language,
  birthday,
  timezone,
  city,
  mood_status,
  support_mode,
  cool_down_until,
  quiet_hours_start,
  quiet_hours_end,
  status_updated_at
) on public.profiles to authenticated;

grant select on public.couples to authenticated;
grant update (
  couple_name,
  anniversary_date,
  next_reunion_at,
  theme_preset,
  couple_mood,
  couple_mood_note,
  couple_mood_updated_by,
  couple_mood_updated_at
) on public.couples to authenticated;

-- ============================================================================
-- 4. Supabase Realtime Publication
-- ============================================================================

do $$
declare
  tbl text;
begin
  foreach tbl in array array['profiles', 'couples']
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
