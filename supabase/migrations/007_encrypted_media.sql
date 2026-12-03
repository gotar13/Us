-- Client-side AES-256-GCM encryption for Polaroid media

alter table public.couples
  add column if not exists media_encryption_key text;

update public.couples
set media_encryption_key = encode(extensions.gen_random_bytes(32), 'base64')
where media_encryption_key is null;

alter table public.couples
  alter column media_encryption_key set default encode(extensions.gen_random_bytes(32), 'base64'),
  alter column media_encryption_key set not null;

alter table public.polaroids
  add column if not exists is_encrypted boolean not null default false;

grant update (storage_path, is_encrypted) on public.polaroids to authenticated;
