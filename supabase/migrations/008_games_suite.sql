-- Play Together (Games) feature suite:
-- 1. game_sessions (22+ turn-based async & live couple games)
-- 2. know_me_rounds (How well do you know me?)
-- 3. watch_party_swipes & watch_party_matches (Watch-party matcher with atomic auto-match trigger)
-- 4. roulette_history & roulette_custom_picks (A little roulette)

do $$
begin
  if not exists (select 1 from pg_type where typname = 'game_session_status') then
    create type public.game_session_status as enum ('active', 'completed', 'archived');
  end if;
  if not exists (select 1 from pg_type where typname = 'watch_swipe_decision') then
    create type public.watch_swipe_decision as enum ('yes', 'no', 'super');
  end if;
  if not exists (select 1 from pg_type where typname = 'roulette_status') then
    create type public.roulette_status as enum ('pending', 'done', 'skipped');
  end if;
end;
$$;

-- 1. Little Games sessions
create table if not exists public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  game_type text not null check (char_length(trim(game_type)) between 1 and 60),
  status public.game_session_status not null default 'active',
  current_turn_user_id uuid references public.profiles (id) on delete set null,
  state_json jsonb not null default '{}'::jsonb,
  winner_user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists game_sessions_couple_status_updated_idx
  on public.game_sessions (couple_id, status, updated_at desc);

drop trigger if exists game_sessions_set_updated_at on public.game_sessions;
create trigger game_sessions_set_updated_at
before update on public.game_sessions
for each row execute function public.set_updated_at();

-- 2. How Well Do You Know Me? rounds
-- Convention: user1 = asked_by_user_id, user2 = the other partner in couple_id
create table if not exists public.know_me_rounds (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  question_id text not null check (char_length(trim(question_id)) between 1 and 80),
  question_text text not null check (char_length(trim(question_text)) between 1 and 500),
  category text not null check (char_length(trim(category)) between 1 and 60),
  asked_by_user_id uuid not null references public.profiles (id) on delete cascade,
  user1_answer text check (user1_answer is null or char_length(user1_answer) <= 1200),
  user2_answer text check (user2_answer is null or char_length(user2_answer) <= 1200),
  user1_guess text check (user1_guess is null or char_length(user1_guess) <= 1200),
  user2_guess text check (user2_guess is null or char_length(user2_guess) <= 1200),
  reactions_json jsonb not null default '{}'::jsonb,
  revealed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists know_me_rounds_couple_created_idx
  on public.know_me_rounds (couple_id, created_at desc);

-- Auto-stamp revealed_at as soon as both user1_answer and user2_answer are non-empty
create or replace function public.know_me_auto_reveal()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.revealed_at is null
     and new.user1_answer is not null and char_length(trim(new.user1_answer)) > 0
     and new.user2_answer is not null and char_length(trim(new.user2_answer)) > 0 then
    new.revealed_at := now();
  end if;
  return new;
end;
$$;

revoke all on function public.know_me_auto_reveal() from public, anon, authenticated;

drop trigger if exists know_me_rounds_auto_reveal on public.know_me_rounds;
create trigger know_me_rounds_auto_reveal
before insert or update on public.know_me_rounds
for each row execute function public.know_me_auto_reveal();

-- 3. Watch-Party Swipes
create table if not exists public.watch_party_swipes (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_id text not null check (char_length(trim(item_id)) between 1 and 80),
  decision public.watch_swipe_decision not null,
  created_at timestamptz not null default now(),
  constraint watch_party_swipes_unique_user_item unique (couple_id, user_id, item_id)
);

create index if not exists watch_party_swipes_couple_item_idx
  on public.watch_party_swipes (couple_id, item_id);

-- 4. Watch-Party Matches
create table if not exists public.watch_party_matches (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  item_id text not null check (char_length(trim(item_id)) between 1 and 80),
  watched boolean not null default false,
  matched_at timestamptz not null default now(),
  constraint watch_party_matches_unique_couple_item unique (couple_id, item_id)
);

create index if not exists watch_party_matches_couple_matched_idx
  on public.watch_party_matches (couple_id, matched_at desc);

-- Atomic auto-match trigger when both partners vote 'yes' or 'super' on the same item_id
create or replace function public.handle_watch_party_swipe_match()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.decision in ('yes', 'super') then
    if exists (
      select 1
      from public.watch_party_swipes s
      where s.couple_id = new.couple_id
        and s.item_id = new.item_id
        and s.user_id <> new.user_id
        and s.decision in ('yes', 'super')
    ) then
      insert into public.watch_party_matches (couple_id, item_id)
      values (new.couple_id, new.item_id)
      on conflict (couple_id, item_id) do nothing;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.handle_watch_party_swipe_match() from public, anon, authenticated;

drop trigger if exists watch_party_swipes_check_match on public.watch_party_swipes;
create trigger watch_party_swipes_check_match
after insert or update on public.watch_party_swipes
for each row execute function public.handle_watch_party_swipe_match();

-- 5. A Little Roulette History
create table if not exists public.roulette_history (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  activity_id text not null check (char_length(trim(activity_id)) between 1 and 80),
  activity_text text not null check (char_length(trim(activity_text)) between 1 and 500),
  category text not null check (char_length(trim(category)) between 1 and 60),
  spun_by_user_id uuid not null references public.profiles (id) on delete cascade,
  status public.roulette_status not null default 'pending',
  created_at timestamptz not null default now()
);

create index if not exists roulette_history_couple_created_idx
  on public.roulette_history (couple_id, created_at desc);

-- 6. A Little Roulette Custom Picks
create table if not exists public.roulette_custom_picks (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  text text not null check (char_length(trim(text)) between 1 and 300),
  category text not null check (char_length(trim(category)) between 1 and 60),
  tags text[] not null default '{}'::text[],
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists roulette_custom_picks_couple_created_idx
  on public.roulette_custom_picks (couple_id, created_at desc);

-- Enable Row Level Security
alter table public.game_sessions enable row level security;
alter table public.know_me_rounds enable row level security;
alter table public.watch_party_swipes enable row level security;
alter table public.watch_party_matches enable row level security;
alter table public.roulette_history enable row level security;
alter table public.roulette_custom_picks enable row level security;

-- game_sessions RLS
create policy "Couple members can read game sessions"
  on public.game_sessions for select to authenticated
  using (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can create game sessions"
  on public.game_sessions for insert to authenticated
  with check (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can update game sessions"
  on public.game_sessions for update to authenticated
  using (couple_id = (select public.current_user_couple_id()))
  with check (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can delete game sessions"
  on public.game_sessions for delete to authenticated
  using (couple_id = (select public.current_user_couple_id()));

-- know_me_rounds RLS
create policy "Couple members can read know_me_rounds"
  on public.know_me_rounds for select to authenticated
  using (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can create know_me_rounds"
  on public.know_me_rounds for insert to authenticated
  with check (
    asked_by_user_id = (select auth.uid())
    and couple_id = (select public.current_user_couple_id())
  );

create policy "Couple members can update know_me_rounds"
  on public.know_me_rounds for update to authenticated
  using (couple_id = (select public.current_user_couple_id()))
  with check (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can delete know_me_rounds"
  on public.know_me_rounds for delete to authenticated
  using (couple_id = (select public.current_user_couple_id()));

-- watch_party_swipes RLS
create policy "Couple members can read watch_party_swipes"
  on public.watch_party_swipes for select to authenticated
  using (couple_id = (select public.current_user_couple_id()));

create policy "Users can insert their own watch_party_swipes"
  on public.watch_party_swipes for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and couple_id = (select public.current_user_couple_id())
  );

create policy "Users can update their own watch_party_swipes"
  on public.watch_party_swipes for update to authenticated
  using (
    user_id = (select auth.uid())
    and couple_id = (select public.current_user_couple_id())
  )
  with check (
    user_id = (select auth.uid())
    and couple_id = (select public.current_user_couple_id())
  );

create policy "Users can delete their own watch_party_swipes"
  on public.watch_party_swipes for delete to authenticated
  using (
    user_id = (select auth.uid())
    and couple_id = (select public.current_user_couple_id())
  );

-- watch_party_matches RLS
create policy "Couple members can read watch_party_matches"
  on public.watch_party_matches for select to authenticated
  using (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can insert watch_party_matches"
  on public.watch_party_matches for insert to authenticated
  with check (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can update watch_party_matches"
  on public.watch_party_matches for update to authenticated
  using (couple_id = (select public.current_user_couple_id()))
  with check (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can delete watch_party_matches"
  on public.watch_party_matches for delete to authenticated
  using (couple_id = (select public.current_user_couple_id()));

-- roulette_history RLS
create policy "Couple members can read roulette_history"
  on public.roulette_history for select to authenticated
  using (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can insert roulette_history"
  on public.roulette_history for insert to authenticated
  with check (
    spun_by_user_id = (select auth.uid())
    and couple_id = (select public.current_user_couple_id())
  );

create policy "Couple members can update roulette_history"
  on public.roulette_history for update to authenticated
  using (couple_id = (select public.current_user_couple_id()))
  with check (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can delete roulette_history"
  on public.roulette_history for delete to authenticated
  using (couple_id = (select public.current_user_couple_id()));

-- roulette_custom_picks RLS
create policy "Couple members can read roulette_custom_picks"
  on public.roulette_custom_picks for select to authenticated
  using (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can insert roulette_custom_picks"
  on public.roulette_custom_picks for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and couple_id = (select public.current_user_couple_id())
  );

create policy "Couple members can update roulette_custom_picks"
  on public.roulette_custom_picks for update to authenticated
  using (couple_id = (select public.current_user_couple_id()))
  with check (couple_id = (select public.current_user_couple_id()));

create policy "Couple members can delete roulette_custom_picks"
  on public.roulette_custom_picks for delete to authenticated
  using (couple_id = (select public.current_user_couple_id()));

-- Explicit grants matching 001..007 security posture
revoke all on
  public.game_sessions,
  public.know_me_rounds,
  public.watch_party_swipes,
  public.watch_party_matches,
  public.roulette_history,
  public.roulette_custom_picks
from public, anon, authenticated;

grant select, insert, delete on public.game_sessions to authenticated;
grant update (status, current_turn_user_id, state_json, winner_user_id) on public.game_sessions to authenticated;

grant select, insert, delete on public.know_me_rounds to authenticated;
grant update (user1_answer, user2_answer, user1_guess, user2_guess, reactions_json, revealed_at) on public.know_me_rounds to authenticated;

grant select, insert, delete on public.watch_party_swipes to authenticated;
grant update (decision) on public.watch_party_swipes to authenticated;

grant select, insert, delete on public.watch_party_matches to authenticated;
grant update (watched) on public.watch_party_matches to authenticated;

grant select, insert, delete on public.roulette_history to authenticated;
grant update (status) on public.roulette_history to authenticated;

grant select, insert, delete on public.roulette_custom_picks to authenticated;
grant update (text, category, tags) on public.roulette_custom_picks to authenticated;

-- Add all games tables to Supabase Realtime publication
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'game_sessions',
    'know_me_rounds',
    'watch_party_swipes',
    'watch_party_matches',
    'roulette_history',
    'roulette_custom_picks'
  ]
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
