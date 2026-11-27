# Setup

## 1. Supabase

1. Create a Supabase project and open **SQL Editor**.
2. Run [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql).
   It creates the tables, signup profile trigger, pairing/search RPCs, RLS policies, and adds `pings` and `partner_requests` to the Realtime publication.
3. In **Database → Publications**, confirm `pings` and `partner_requests` are enabled under `supabase_realtime`.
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
   ```

   Never use the service-role key in the frontend.

## 2. Run locally

```sh
npm install
npm run dev
```

## 3. Vercel and keep-alive

1. Import the repository in Vercel and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the project’s environment variables for each deployment environment.
2. Deploy. `vercel.json` sends client-side routes to the Vite SPA entry point.
3. In the GitHub repository, add Actions secrets `SUPABASE_URL` and `SUPABASE_KEY`. Use the project URL and its **service-role** API key for this server-side workflow only. The scheduled workflow inserts a timestamp into `keep_alive` every three days; it never exposes this key to the browser.
