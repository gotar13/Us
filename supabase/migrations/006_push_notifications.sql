-- Web Push notifications: device subscriptions & scheduled reminder deduplication

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) between 10 and 2000),
  p256dh text not null check (char_length(p256dh) between 10 and 500),
  auth text not null check (char_length(auth) between 10 and 500),
  device_label text check (device_label is null or char_length(device_label) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

create trigger push_subscriptions_set_updated_at
before update on public.push_subscriptions
for each row execute function public.set_updated_at();

create table public.push_reminder_logs (
  reminder_key text primary key,
  sent_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;
alter table public.push_reminder_logs enable row level security;

create policy "Users can read their own push subscriptions"
  on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can register their own push subscriptions"
  on public.push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users can update their own push subscriptions"
  on public.push_subscriptions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users can remove their own push subscriptions"
  on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.push_subscriptions, public.push_reminder_logs from public, anon, authenticated;

grant select, insert, delete on public.push_subscriptions to authenticated;
grant update (p256dh, auth, device_label) on public.push_subscriptions to authenticated;

grant all on public.push_subscriptions to service_role;
grant all on public.push_reminder_logs to service_role;
