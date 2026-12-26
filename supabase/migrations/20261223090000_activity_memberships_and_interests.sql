create table if not exists public.activity_memberships (
  activity_id bigint not null references public.activities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (activity_id, user_id)
);

alter table public.activity_memberships enable row level security;
drop policy if exists "Members can view own memberships" on public.activity_memberships;
create policy "Members can view own memberships" on public.activity_memberships
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Members can join activities" on public.activity_memberships;
create policy "Members can join activities" on public.activity_memberships
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Members can cancel own membership" on public.activity_memberships;
create policy "Members can cancel own membership" on public.activity_memberships
  for delete to authenticated using (auth.uid() = user_id);

create table if not exists public.user_activity_interests (
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, category)
);
alter table public.user_activity_interests enable row level security;
drop policy if exists "Users manage own activity interests" on public.user_activity_interests;
create policy "Users manage own activity interests" on public.user_activity_interests
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.push_tokens (
  user_id uuid not null references auth.users(id) on delete cascade,
  expo_push_token text not null unique,
  updated_at timestamptz not null default now(),
  primary key (user_id, expo_push_token)
);
alter table public.push_tokens enable row level security;
drop policy if exists "Users manage own push tokens" on public.push_tokens;
create policy "Users manage own push tokens" on public.push_tokens
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.sync_activity_participant_count()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.activities set participants = participants + 1 where id = new.activity_id;
    return new;
  end if;
  update public.activities set participants = greatest(0, participants - 1) where id = old.activity_id;
  return old;
end;
$$;
drop trigger if exists activity_membership_count on public.activity_memberships;
create trigger activity_membership_count after insert or delete on public.activity_memberships
for each row execute function public.sync_activity_participant_count();
