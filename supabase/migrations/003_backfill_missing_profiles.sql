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
