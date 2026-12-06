-- Create or repair the public activity cover bucket for the Supabase project.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'activity-covers',
  'activity-covers',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Activity covers are publicly readable" on storage.objects;
create policy "Activity covers are publicly readable"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'activity-covers');

drop policy if exists "Authenticated users can upload activity covers" on storage.objects;
create policy "Authenticated users can upload activity covers"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'activity-covers'
    and name like (auth.uid()::text || '/%')
  );

drop policy if exists "Authenticated users can delete activity covers" on storage.objects;
create policy "Authenticated users can delete activity covers"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'activity-covers'
    and name like (auth.uid()::text || '/%')
  );
