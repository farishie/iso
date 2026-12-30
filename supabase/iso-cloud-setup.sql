-- TOMS ISO Digital Center: Phase 1, private per-user metadata sync.
-- Run ONLY in the separate ISO project (syqjsilylrzwpluvnmlg).
-- Does not read or modify TOMS STOCK tables. No file Storage bucket or paid resources.
begin;

create table if not exists public.toms_iso_cloud_members_v1 (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.toms_iso_cloud_snapshots_v1 (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  version integer not null check (version > 0),
  payload jsonb not null,
  previous_payload jsonb,
  updated_at timestamptz not null default now(),
  constraint toms_iso_cloud_payload_shape_v1 check (
    jsonb_typeof(payload) = 'object'
    and payload ? 'documents' and jsonb_typeof(payload->'documents') = 'array'
    and payload ? 'trash' and jsonb_typeof(payload->'trash') = 'array'
    and octet_length(payload::text) <= 8388608
  )
);

alter table public.toms_iso_cloud_members_v1 enable row level security;
alter table public.toms_iso_cloud_snapshots_v1 enable row level security;
revoke all on table public.toms_iso_cloud_members_v1 from public, anon, authenticated;
revoke all on table public.toms_iso_cloud_snapshots_v1 from public, anon, authenticated;
grant select on table public.toms_iso_cloud_members_v1 to authenticated;
-- Invoker RPC requires these table privileges. RLS enforces owner + explicit membership.
-- No DELETE permission, and users can never add themselves to the allow-list.
grant select, insert, update on table public.toms_iso_cloud_snapshots_v1 to authenticated;

drop policy if exists toms_iso_member_read_own_v1 on public.toms_iso_cloud_members_v1;
create policy toms_iso_member_read_own_v1 on public.toms_iso_cloud_members_v1
for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists toms_iso_snapshot_read_v1 on public.toms_iso_cloud_snapshots_v1;
create policy toms_iso_snapshot_read_v1 on public.toms_iso_cloud_snapshots_v1
for select to authenticated using (
  owner_id = (select auth.uid()) and exists (
    select 1 from public.toms_iso_cloud_members_v1 m where m.user_id = (select auth.uid())
  )
);

drop policy if exists toms_iso_snapshot_insert_v1 on public.toms_iso_cloud_snapshots_v1;
create policy toms_iso_snapshot_insert_v1 on public.toms_iso_cloud_snapshots_v1
for insert to authenticated with check (
  owner_id = (select auth.uid()) and exists (
    select 1 from public.toms_iso_cloud_members_v1 m where m.user_id = (select auth.uid())
  )
);

drop policy if exists toms_iso_snapshot_update_v1 on public.toms_iso_cloud_snapshots_v1;
create policy toms_iso_snapshot_update_v1 on public.toms_iso_cloud_snapshots_v1
for update to authenticated using (
  owner_id = (select auth.uid()) and exists (
    select 1 from public.toms_iso_cloud_members_v1 m where m.user_id = (select auth.uid())
  )
) with check (
  owner_id = (select auth.uid()) and exists (
    select 1 from public.toms_iso_cloud_members_v1 m where m.user_id = (select auth.uid())
  )
);

-- Atomic compare-and-swap. A stale tab cannot replace a newer cloud snapshot.
-- The previous snapshot is retained as an additional emergency recovery point.
create or replace function public.toms_iso_cloud_save_v1(
  p_expected_version integer,
  p_payload jsonb
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_version integer;
  v_updated timestamptz;
begin
  if v_uid is null or not exists (
    select 1 from public.toms_iso_cloud_members_v1 where user_id = v_uid
  ) then
    raise exception 'ISO_NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if p_expected_version is null or p_expected_version < 0 or p_payload is null
     or jsonb_typeof(p_payload) is distinct from 'object'
     or jsonb_typeof(p_payload->'documents') is distinct from 'array'
     or jsonb_typeof(p_payload->'trash') is distinct from 'array'
     or octet_length(p_payload::text) > 8388608 then
    raise exception 'ISO_INVALID_METADATA';
  end if;

  -- Never allow an empty local browser to erase an existing nonempty backup.
  if jsonb_array_length(p_payload->'documents') + jsonb_array_length(p_payload->'trash') = 0 then
    raise exception 'ISO_EMPTY_SNAPSHOT';
  end if;

  if p_expected_version = 0 then
    insert into public.toms_iso_cloud_snapshots_v1(owner_id, version, payload)
    values (v_uid, 1, p_payload)
    on conflict (owner_id) do nothing
    returning version, updated_at into v_version, v_updated;
  else
    update public.toms_iso_cloud_snapshots_v1
       set previous_payload = payload, payload = p_payload,
           version = version + 1, updated_at = now()
     where owner_id = v_uid and version = p_expected_version
     returning version, updated_at into v_version, v_updated;
  end if;
  if v_version is null then
    raise exception 'ISO_SYNC_CONFLICT';
  end if;
  return jsonb_build_object('version', v_version, 'updated_at', v_updated);
end;
$$;

revoke all on function public.toms_iso_cloud_save_v1(integer, jsonb) from public, anon, authenticated;
grant execute on function public.toms_iso_cloud_save_v1(integer, jsonb) to authenticated;

-- Read-only view for Supabase Table Editor, protected by underlying RLS.
create or replace view public.toms_iso_cloud_document_registry_v1
with (security_invoker = true) as
select s.owner_id, d->>'id' as document_id, d->>'code' as document_no,
       d->>'title' as document_title, d->>'type' as document_type,
       d->>'revision' as revision, d->>'status' as status,
       d->>'effectiveDate' as effective_date, d as metadata
from public.toms_iso_cloud_snapshots_v1 s
cross join lateral jsonb_array_elements(s.payload->'documents') d;
revoke all on table public.toms_iso_cloud_document_registry_v1 from public, anon, authenticated;
grant select on table public.toms_iso_cloud_document_registry_v1 to authenticated;
notify pgrst, 'reload schema';
commit;

-- IMPORTANT: Create/confirm the QMR account in Authentication > Users first.
-- Then run this SEPARATELY, replacing the sample UUID with its User UID:
-- insert into public.toms_iso_cloud_members_v1(user_id)
-- values ('00000000-0000-0000-0000-000000000000'::uuid)
-- on conflict (user_id) do nothing;
-- Do not grant access to every auth.users account.
