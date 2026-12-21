alter table public.activities
  add column if not exists created_by uuid references auth.users(id) on delete set null;

drop policy if exists "Authenticated users can create activities" on public.activities;
create policy "Authenticated users can create activities"
  on public.activities
  for insert
  to authenticated
  with check (auth.uid() = created_by);

create table if not exists public.push_tokens (
  user_id uuid not null references auth.users(id) on delete cascade,
  expo_push_token text not null,
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, expo_push_token)
);

alter table public.push_tokens enable row level security;

drop policy if exists "Users manage their own push tokens" on public.push_tokens;
create policy "Users manage their own push tokens"
  on public.push_tokens
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
