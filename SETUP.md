# Setup

## 1. Supabase

1. Create a Supabase project and open **SQL Editor**.
2. On a new project, run the SQL migrations in order inside **SQL Editor**:
   - [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql)
   - [`supabase/migrations/002_cancel_empty_invite.sql`](./supabase/migrations/002_cancel_empty_invite.sql)
   - [`supabase/migrations/003_backfill_missing_profiles.sql`](./supabase/migrations/003_backfill_missing_profiles.sql)
   - [`supabase/migrations/004_memories.sql`](./supabase/migrations/004_memories.sql)
   - [`supabase/migrations/005_calendar_sync.sql`](./supabase/migrations/005_calendar_sync.sql)
   - [`supabase/migrations/006_push_notifications.sql`](./supabase/migrations/006_push_notifications.sql)
   - [`supabase/migrations/007_encrypted_media.sql`](./supabase/migrations/007_encrypted_media.sql)
   - [`supabase/migrations/008_games_suite.sql`](./supabase/migrations/008_games_suite.sql)
   - [`supabase/migrations/009_fix_username_search.sql`](./supabase/migrations/009_fix_username_search.sql)
   - [`supabase/migrations/010_couple_profiles_moods.sql`](./supabase/migrations/010_couple_profiles_moods.sql)

   If earlier migrations are already installed, run only the new ones (e.g., `004_memories.sql` for memories, `005_calendar_sync.sql` for live calendar sync, `006_push_notifications.sql` for Web Push notifications, `007_encrypted_media.sql` for AES-256-GCM encrypted Polaroid images, `008_games_suite.sql` for the Play Together games suite, `009_fix_username_search.sql` for username search, and `010_couple_profiles_moods.sql` for individual & couple profiles, live moods, and social battery).
3. In **Database → Publications**, confirm `profiles`, `pings`, `partner_requests`, `couples`, `milestones`, `polaroids`, `memory_places`, `inside_jokes`, `time_capsules`, `game_sessions`, `know_me_rounds`, `watch_party_swipes`, `watch_party_matches`, `roulette_history`, and `roulette_custom_picks` are enabled under `supabase_realtime`.
4. In **Authentication → URL Configuration**, set the Site URL to your Vercel domain. Add these Redirect URLs:
   - `https://your-domain.example/setup`
   - `https://your-domain.example/reset-password`
   - `http://localhost:5173/setup`
   - `http://localhost:5173/reset-password`
5. In **Storage**, create a private bucket named `memories-media`. Store files under `<couple_id>/<file-name>`. Add these policies on `storage.objects` so only members of that couple can access its files:

   ```sql
   create policy "Couple members read memory media"
     on storage.objects for select to authenticated
     using (
       bucket_id = 'memories-media'
       and (storage.foldername(name))[1] = (select public.current_user_couple_id())::text
     );

   create policy "Couple members add memory media"
     on storage.objects for insert to authenticated
     with check (
       bucket_id = 'memories-media'
       and (storage.foldername(name))[1] = (select public.current_user_couple_id())::text
     );

   create policy "Couple members update memory media"
     on storage.objects for update to authenticated
     using (
       bucket_id = 'memories-media'
       and (storage.foldername(name))[1] = (select public.current_user_couple_id())::text
     )
     with check (
       bucket_id = 'memories-media'
       and (storage.foldername(name))[1] = (select public.current_user_couple_id())::text
     );

   create policy "Couple members delete memory media"
     on storage.objects for delete to authenticated
     using (
       bucket_id = 'memories-media'
       and (storage.foldername(name))[1] = (select public.current_user_couple_id())::text
     );
   ```

6. In **Project Settings → API**, copy the project URL and anon/public key into a local `.env` file:

   ```dotenv
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   VITE_TMDB_API_KEY=your-tmdb-api-key
   ```

   `VITE_TMDB_API_KEY` is optional and enables movie and series posters in the Watch-Party Matcher. It accepts either a TMDB v3 API key or the v4 API Read Access Token from [your TMDB account settings](https://www.themoviedb.org/settings/api). For older projects, `VITE_SUPABASE_ANON_KEY` is also supported. Use only a publishable/anon key in the frontend; never use the service-role key.
7. In **Authentication → Providers**, ensure Email is enabled. If email confirmation is on, complete signup through the confirmation link. For reliable public signups, configure a custom SMTP provider in **Project Settings → Authentication → SMTP Settings**; Supabase’s default mailer is rate-limited.

## 2. Run locally

```sh
npm install
npm run dev
```

## 3. Vercel, push notifications, and keep-alive

1. Generate a VAPID key pair once for Web Push notifications:

   ```sh
   npx web-push generate-vapid-keys
   ```

2. Import the repository in Vercel and set these environment variables:
   - `VITE_SUPABASE_URL` — your Supabase project URL
   - `VITE_SUPABASE_ANON_KEY` — your Supabase publishable/anon key
   - `VITE_TMDB_API_KEY` — optional TMDB v3 API key or v4 API Read Access Token for Watch-Party Matcher posters
   - `VITE_VAPID_PUBLIC_KEY` — the generated VAPID public key (also add this to your local `.env`)
   - `VAPID_PRIVATE_KEY` — the generated VAPID private key (server-only)
   - `VAPID_SUBJECT` — e.g. `mailto:you@example.com` (server-only)
   - `SUPABASE_SERVICE_ROLE_KEY` — your Supabase service-role key (server-only, used by `/api/push-notify` and `/api/push-reminders`)
   - `CRON_SECRET` — optional random string to protect `/api/push-reminders` (Vercel Cron automatically sends `Authorization: Bearer $CRON_SECRET`)
3. Deploy. `vercel.json` routes `/api/*` to serverless functions, excludes `/_vercel/*` for Vercel Web Analytics, sends SPA routes to Vite, and runs `/api/push-reminders` daily at 08:00 UTC for anniversaries, reunion day, milestones, and unlocked time capsules. In your Vercel project dashboard, open the **Analytics** tab and click **Enable** so Vercel serves `/_vercel/insights/script.js`.
4. On iPhone/iPad (iOS 16.4+), open the deployed URL in Safari, tap **Share → Add to Home Screen**, open **Us** from your Home Screen, and tap **Enable push notifications** in **Home** or **Us → Settings**.
5. In the GitHub repository, add Actions secrets `SUPABASE_URL` and `SUPABASE_KEY`. Use the project URL and its **service-role** API key for this server-side workflow only. The scheduled workflow inserts a timestamp into `keep_alive` every three days; it never exposes this key to the browser.
