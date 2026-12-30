-- Optional Rev.11/12 private reader. Run after iso-cloud-setup.sql, in the ISO project only.
-- This creates a new private bucket. No grant is made for anonymous users.
begin;
create table if not exists public.toms_iso_readers_v1 (
  owner_id uuid not null references public.toms_iso_cloud_members_v1(user_id) on delete cascade,
  reader_id uuid not null references auth.users(id) on delete cascade,
  primary key(owner_id,reader_id)
);
create index if not exists toms_iso_readers_by_reader on public.toms_iso_readers_v1(reader_id,owner_id);
alter table public.toms_iso_readers_v1 enable row level security;
revoke all on public.toms_iso_readers_v1 from public,anon,authenticated;
grant select on public.toms_iso_readers_v1 to authenticated;
drop policy if exists iso_reader_self on public.toms_iso_readers_v1;
create policy iso_reader_self on public.toms_iso_readers_v1 for select to authenticated
 using(reader_id=(select auth.uid()) or owner_id=(select auth.uid()));

create table if not exists public.toms_iso_publications_v1 (
 owner_id uuid not null references public.toms_iso_cloud_members_v1(user_id) on delete cascade,
 doc_key text not null check(length(doc_key) between 1 and 512),
 batch uuid not null unique,
 page_count integer not null check(page_count between 1 and 100000),
 source_hash text not null check(source_hash ~ '^[a-f0-9]{64}$'),
 source_stamp text not null default '',
 info jsonb not null default '{}',
 issued_at timestamptz not null default now(),
 primary key(owner_id,doc_key)
);
alter table public.toms_iso_publications_v1 enable row level security;
revoke all on public.toms_iso_publications_v1 from public,anon,authenticated;
grant select,insert,update,delete on public.toms_iso_publications_v1 to authenticated;
drop policy if exists iso_pub_owner on public.toms_iso_publications_v1;
create policy iso_pub_owner on public.toms_iso_publications_v1 for all to authenticated
 using(owner_id=(select auth.uid()) and exists(select 1 from public.toms_iso_cloud_members_v1 m where m.user_id=(select auth.uid())))
 with check(owner_id=(select auth.uid()) and exists(select 1 from public.toms_iso_cloud_members_v1 m where m.user_id=(select auth.uid())));
drop policy if exists iso_pub_reader on public.toms_iso_publications_v1;
create policy iso_pub_reader on public.toms_iso_publications_v1 for select to authenticated
 using(owner_id in (select r.owner_id from public.toms_iso_readers_v1 r where r.reader_id=(select auth.uid())));

-- Projection whitelist. Never pass a registry record, filename, path, trash,
-- personnel, acknowledgement list, notes or an archived revision to a reader.
create or replace function public.toms_iso_reader_info_v1(d jsonb) returns jsonb
language sql immutable security invoker set search_path='' as $$
 select jsonb_build_object(
  'code',d->>'code','title',d->>'title','type',d->>'type','language',d->>'language',
  'revision',coalesce(nullif(d->>'revision',''),'00'),'effectiveDate',d->>'effectiveDate',
  'departments',case when jsonb_typeof(d->'departments')='array' then d->'departments'
    else to_jsonb(string_to_array(coalesce(d->>'department','SF'),';')) end,
  'status','Active')
$$;
revoke all on function public.toms_iso_reader_info_v1(jsonb) from public,anon,authenticated;
grant execute on function public.toms_iso_reader_info_v1(jsonb) to authenticated;

-- Validate even direct table writes. Lock the owner's snapshot while publishing
-- so a concurrent sync cannot leave an obsolete revision available.
create or replace function public.toms_iso_check_publication_v1() returns trigger
language plpgsql security invoker set search_path='' as $$
declare snapshot jsonb; d jsonb;
begin
 if auth.uid() is null or auth.uid()<>new.owner_id then raise exception 'ISO_OWNER_REQUIRED'; end if;
 select s.payload into snapshot from public.toms_iso_cloud_snapshots_v1 s
  where s.owner_id=new.owner_id for share;
 select value into d from jsonb_array_elements(snapshot->'documents')
  where (value->'id')::text=new.doc_key and value->>'status'='Active';
 if d is null or coalesce(d->>'updatedAt','')<>new.source_stamp
    or coalesce(d#>>'{serverAttachment,hash}',new.source_hash)<>new.source_hash
    or coalesce(d->>'fileName','')='' then raise exception 'ISO_STALE_DOCUMENT'; end if;
 new.info:=public.toms_iso_reader_info_v1(d);
 new.issued_at:=now();
 return new;
end $$;
revoke all on function public.toms_iso_check_publication_v1() from public,anon,authenticated;
drop trigger if exists iso_validate_publication on public.toms_iso_publications_v1;
create trigger iso_validate_publication before insert or update on public.toms_iso_publications_v1
 for each row execute function public.toms_iso_check_publication_v1();

-- Automatically revoke the old publication on a changed/removed/inactive record.
-- Does not write to the registry. Old JPEGs have no viewer access after revocation.
create or replace function public.toms_iso_prune_publications_v1() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 with active as materialized (
  select (value->'id')::text as k, coalesce(value->>'updatedAt','') as stamp,
    value#>>'{serverAttachment,hash}' as hash, public.toms_iso_reader_info_v1(value) as info
  from jsonb_array_elements(new.payload->'documents') where value->>'status'='Active'
 )
 delete from public.toms_iso_publications_v1 p where p.owner_id=new.owner_id
   and not exists (select 1 from active a where a.k=p.doc_key and a.stamp=p.source_stamp
    and a.info=p.info and (a.hash is null or a.hash=p.source_hash));
 return new;
end $$;
revoke all on function public.toms_iso_prune_publications_v1() from public,anon,authenticated;
drop trigger if exists iso_refresh_publications on public.toms_iso_cloud_snapshots_v1;
create trigger iso_refresh_publications after update of payload on public.toms_iso_cloud_snapshots_v1
 for each row execute function public.toms_iso_prune_publications_v1();

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
 values ('toms-iso-views-v1','toms-iso-views-v1',false,5242880,array['image/jpeg'])
 on conflict(id) do nothing;
do $$ begin
 if not exists(select 1 from storage.buckets where id='toms-iso-views-v1' and not public
   and allowed_mime_types=array['image/jpeg']::text[] and file_size_limit=5242880)
 then raise exception 'ISO_BUCKET_MUST_BE_PRIVATE_JPEG_ONLY';end if;
end $$;
-- Use the Storage operation filter so a reader cannot mint share links or list
-- the bucket. A permissive + restrictive pair guards against unrelated broad
-- Storage policies. Other buckets are unaffected.
create or replace function public.toms_iso_page_access_v1(path text) returns boolean
language sql stable security invoker set search_path='' as $$
 select auth.uid() is not null and
   storage.allow_any_operation(array['object.get_authenticated','object.get_authenticated_info']) and exists (
    select 1 from public.toms_iso_publications_v1 p
     where p.batch::text=split_part(path,'/',2)
       and p.owner_id::text=split_part(path,'/',1)
       and path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[1-9][0-9]{0,5}[.]jpg$'
       and (substring(path from '/([1-9][0-9]{0,5})[.]jpg$'))::integer <= p.page_count
   )
$$;
revoke all on function public.toms_iso_page_access_v1(text) from public,anon,authenticated;
grant execute on function public.toms_iso_page_access_v1(text) to authenticated;
drop policy if exists iso_page_anon on storage.objects;
create policy iso_page_anon on storage.objects as restrictive for all to anon
 using(bucket_id<>'toms-iso-views-v1') with check(bucket_id<>'toms-iso-views-v1');
drop policy if exists iso_page_read on storage.objects;
create policy iso_page_read on storage.objects for select to authenticated
 using(bucket_id='toms-iso-views-v1' and public.toms_iso_page_access_v1(name));
drop policy if exists iso_page_read_guard on storage.objects;
create policy iso_page_read_guard on storage.objects as restrictive for select to authenticated
 using(bucket_id<>'toms-iso-views-v1' or public.toms_iso_page_access_v1(name));
drop policy if exists iso_page_write on storage.objects;
create policy iso_page_write on storage.objects for insert to authenticated
 with check (bucket_id='toms-iso-views-v1' and split_part(name,'/',1)=(select auth.uid())::text and
   exists(select 1 from public.toms_iso_cloud_members_v1 where user_id=(select auth.uid())));
drop policy if exists iso_page_write_guard on storage.objects;
create policy iso_page_write_guard on storage.objects as restrictive for insert to authenticated
 with check (bucket_id<>'toms-iso-views-v1' or (
   name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[1-9][0-9]{0,5}[.]jpg$' and
   split_part(name,'/',1)=(select auth.uid())::text and
   exists(select 1 from public.toms_iso_cloud_members_v1 where user_id=(select auth.uid()))));
drop policy if exists iso_page_immutable on storage.objects;
create policy iso_page_immutable on storage.objects as restrictive for update to authenticated
 using(bucket_id<>'toms-iso-views-v1') with check(bucket_id<>'toms-iso-views-v1');
drop policy if exists iso_page_nodelete on storage.objects;
create policy iso_page_nodelete on storage.objects as restrictive for delete to authenticated
 using(bucket_id<>'toms-iso-views-v1');
notify pgrst,'reload schema';
commit;
-- Grant reader access separately after creating their individual Auth user.
-- insert into public.toms_iso_readers_v1(owner_id,reader_id) values ('QMR_UUID','READER_UUID') on conflict do nothing;
-- Revoke access:
-- delete from public.toms_iso_readers_v1 where owner_id='QMR_UUID' and reader_id='READER_UUID';
