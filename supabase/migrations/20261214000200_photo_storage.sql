-- Private bucket for piece photos. Each person can only reach files under a folder named
-- after their own user id: <user id>/<piece id>/<photo id>.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('piece-photos', 'piece-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Owners read their piece photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'piece-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owners upload their piece photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'piece-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owners replace their piece photos" on storage.objects
  for update to authenticated
  using (bucket_id = 'piece-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'piece-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owners delete their piece photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'piece-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
