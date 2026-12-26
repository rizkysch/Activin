begin;

-- Requires the hosted activity moderation schema. Never replace its review policies.
do $$
begin
  perform created_by, status from public.activities limit 0;
exception when undefined_column then
  raise exception 'Apply the activity owner and moderation migrations first';
end $$;

create table if not exists public.activity_memberships (
  activity_id bigint not null references public.activities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (activity_id, user_id)
);
alter table public.activity_memberships enable row level security;
drop policy if exists "Members can join activities" on public.activity_memberships;
drop policy if exists "Members can cancel own membership" on public.activity_memberships;
drop policy if exists "Members can view own memberships" on public.activity_memberships;
create policy "Members can view own memberships" on public.activity_memberships
  for select to authenticated using (user_id = auth.uid());
revoke all on public.activity_memberships from public, anon, authenticated;
grant select on public.activity_memberships to authenticated;

-- Preserve historical seats (including the host) and existing memberships.
alter table public.activities drop constraint if exists activities_seat_limits;
alter table public.activities add constraint activities_seat_limits
  check (max_participants >= 1 and participants between 0 and max_participants);

create or replace function public.guard_activity_seats()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.participants := 1;
  elsif new.participants is distinct from old.participants and pg_trigger_depth() = 1 then
    raise exception 'Participant totals are managed by memberships';
  end if;
  return new;
end $$;
drop trigger if exists guard_activity_seats on public.activities;
create trigger guard_activity_seats before insert or update of participants on public.activities
for each row execute function public.guard_activity_seats();

create or replace function public.sync_activity_participant_count()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.activities set participants = participants + 1
      where id = new.activity_id and status = 'approved'
        and created_by is distinct from new.user_id and participants < max_participants;
    if not found then raise exception 'Activity unavailable or full'; end if;
    return new;
  end if;
  update public.activities set participants = participants - 1 where id = old.activity_id;
  return old;
end $$;
drop trigger if exists activity_membership_count on public.activity_memberships;
create trigger activity_membership_count after insert or delete on public.activity_memberships
for each row execute function public.sync_activity_participant_count();

-- Null reads the current state. Repeating the same request is a no-op.
create or replace function public.activity_membership_state(p_activity_id bigint, p_join boolean default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  item public.activities%rowtype;
  joined boolean;
  changed boolean := false;
  host boolean;
begin
  if actor is null then raise exception 'Login required'; end if;
  select * into item from public.activities
    where id = p_activity_id and (status = 'approved' or (created_by = actor and status <> 'deleted') or public.is_admin())
    for update;
  if not found then raise exception 'Activity unavailable'; end if;
  host := item.created_by is not distinct from actor;
  select exists(select 1 from public.activity_memberships
    where activity_id = item.id and user_id = actor) into joined;

  if p_join and not joined and not host and item.status = 'approved'
      and item.participants < item.max_participants then
    insert into public.activity_memberships(activity_id,user_id) values(item.id,actor);
    changed := true;
    joined := true;
  elsif p_join is false and joined then
    delete from public.activity_memberships where activity_id = item.id and user_id = actor;
    changed := found;
    joined := false;
  end if;
  if changed then
    select * into item from public.activities where id = p_activity_id;
  end if;
  return jsonb_build_object('joined', joined, 'changed', changed, 'host', host,
    'approved', item.status = 'approved', 'participants', item.participants,
    'capacity', item.max_participants);
end $$;
revoke execute on function public.activity_membership_state(bigint,boolean) from public, anon;
grant execute on function public.activity_membership_state(bigint,boolean) to authenticated;
notify pgrst, 'reload schema';
commit;
