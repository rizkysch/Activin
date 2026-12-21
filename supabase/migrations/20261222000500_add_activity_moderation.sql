alter table public.activities
  add column if not exists status text;

update public.activities
set status = 'approved'
where status is null;

alter table public.activities
  alter column status set default 'pending',
  alter column status set not null,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists submitted_at timestamptz;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'activities_status_check'
      and conrelid = 'public.activities'::regclass
  ) then
    alter table public.activities
      add constraint activities_status_check
      check (status in ('pending', 'approved', 'rejected', 'deleted'));
  end if;
end;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

drop policy if exists "Activities are publicly readable" on public.activities;
create policy "Approved activities and owned submissions are readable"
  on public.activities
  for select
  to anon, authenticated
  using (
    status = 'approved'
    or (auth.uid() = created_by and status <> 'deleted')
    or public.is_admin()
  );

drop policy if exists "Authenticated users can create activities" on public.activities;
create policy "Users can submit activities for review"
  on public.activities
  for insert
  to authenticated
  with check (
    auth.uid() = created_by
    and status = 'pending'
    and reviewed_by is null
    and reviewed_at is null
    and submitted_at is null
  );

drop policy if exists "Admins can update activities" on public.activities;
create policy "Admins can update activities"
  on public.activities
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
