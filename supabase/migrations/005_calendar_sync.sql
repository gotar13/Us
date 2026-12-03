-- Live calendar subscription sync for Apple Calendar (webcal) and Google Calendar

alter table public.couples
  add column if not exists calendar_token text;

update public.couples
set calendar_token = encode(extensions.gen_random_bytes(24), 'hex')
where calendar_token is null;

alter table public.couples
  alter column calendar_token set default encode(extensions.gen_random_bytes(24), 'hex'),
  alter column calendar_token set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'couples_calendar_token_key'
  ) then
    alter table public.couples
      add constraint couples_calendar_token_key unique (calendar_token);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'couples_calendar_token_format'
  ) then
    alter table public.couples
      add constraint couples_calendar_token_format check (calendar_token ~ '^[a-f0-9]{48}$');
  end if;
end;
$$;

-- Rotate a couple's private calendar subscription token
create or replace function public.regenerate_calendar_token()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  caller_couple_id uuid;
  new_token text;
begin
  if caller_id is null then
    raise exception 'Authentication is required';
  end if;

  select couple_id into caller_couple_id
  from public.profiles
  where id = caller_id;

  if caller_couple_id is null then
    raise exception 'You must be paired to manage calendar sync';
  end if;

  new_token := encode(extensions.gen_random_bytes(24), 'hex');

  update public.couples
  set calendar_token = new_token
  where id = caller_couple_id;

  return new_token;
end;
$$;

revoke all on function public.regenerate_calendar_token() from public, anon;
grant execute on function public.regenerate_calendar_token() to authenticated;

-- Fetch calendar-safe events by secret subscription token (never exposes sealed capsule messages)
create or replace function public.get_calendar_feed(feed_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  couple_row record;
  milestones_json jsonb;
  capsules_json jsonb;
begin
  if feed_token is null or feed_token !~ '^[a-f0-9]{48}$' then
    return null;
  end if;

  select id, anniversary_date, next_reunion_at
  into couple_row
  from public.couples
  where calendar_token = feed_token;

  if not found then
    return null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'title', m.title,
        'target_date', m.target_date,
        'kind', m.kind,
        'category', m.category,
        'note', m.note,
        'is_recurring', m.is_recurring
      )
      order by m.target_date asc
    ),
    '[]'::jsonb
  )
  into milestones_json
  from public.milestones m
  where m.couple_id = couple_row.id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'title', c.title,
        'unlock_at', c.unlock_at
      )
      order by c.unlock_at asc
    ),
    '[]'::jsonb
  )
  into capsules_json
  from public.time_capsules c
  where c.couple_id = couple_row.id;

  return jsonb_build_object(
    'couple_id', couple_row.id,
    'anniversary_date', couple_row.anniversary_date,
    'next_reunion_at', couple_row.next_reunion_at,
    'milestones', milestones_json,
    'capsules', capsules_json
  );
end;
$$;

revoke all on function public.get_calendar_feed(text) from public;
grant execute on function public.get_calendar_feed(text) to anon, authenticated;
