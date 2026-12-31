alter table public.attachments
  add column if not exists document_type text not null default 'سند سفارش'
  check (document_type in ('فاکتور', 'رسید پرداخت', 'تصویر', 'سند سفارش', 'سایر'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'karno-attachments',
  'karno-attachments',
  false,
  20971520,
  array['image/jpeg','image/png','image/webp','application/pdf']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 20971520,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Karno workspace attachments upload" on storage.objects;
create policy "Karno workspace attachments upload"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'karno-attachments'
  and (storage.foldername(name))[1] in (
    select wm.workspace_id::text
    from public.workspace_members wm
    where wm.user_id = (select auth.uid())
  )
);

drop policy if exists "Karno workspace attachments read" on storage.objects;
create policy "Karno workspace attachments read"
on storage.objects for select to authenticated
using (
  bucket_id = 'karno-attachments'
  and (storage.foldername(name))[1] in (
    select wm.workspace_id::text
    from public.workspace_members wm
    where wm.user_id = (select auth.uid())
  )
);

drop policy if exists "Karno workspace attachments delete" on storage.objects;
create policy "Karno workspace attachments delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'karno-attachments'
  and (storage.foldername(name))[1] in (
    select wm.workspace_id::text
    from public.workspace_members wm
    where wm.user_id = (select auth.uid())
  )
);