begin;

-- Requires the hosted owner, roles, moderation and interests schema.
alter table public.push_tokens add column if not exists platform text;
alter table public.push_tokens add column if not exists community_enabled boolean not null default false;
alter table public.push_tokens enable row level security;
create unique index if not exists push_token_one_device on public.push_tokens(expo_push_token);
create index if not exists interests_by_category on public.user_activity_interests(category,user_id);

-- Existing tokens and practicum registrations are never implicitly opted in.
drop policy if exists "Users manage their own push tokens" on public.push_tokens;
drop policy if exists "Users manage own push tokens" on public.push_tokens;
create policy "Users manage own push tokens" on public.push_tokens for all to authenticated
  using (user_id = auth.uid()) with check (
    user_id = auth.uid() and platform in ('ios','android')
    and expo_push_token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{1,200}\]$'
  );
revoke all on public.push_tokens from public, anon, authenticated;
grant select, insert, update, delete on public.push_tokens to authenticated;

create table if not exists public.community_push_jobs (
  id uuid primary key default gen_random_uuid(),
  activity_id bigint not null references public.activities(id) on delete cascade,
  user_id uuid not null,
  token text not null,
  foreign key(user_id, token) references public.push_tokens(user_id,expo_push_token) on delete cascade,
  unique(activity_id,token),
  state text not null default 'pending' check (state in
    ('pending','sending','receipt','checking','delivered','failed','cancelled','unknown')),
  attempts integer not null default 0,
  ticket text,
  lease uuid,
  error_code text,
  due_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.community_push_jobs enable row level security;
revoke all on public.community_push_jobs from public, anon, authenticated;
create index if not exists community_push_due on public.community_push_jobs(due_at)
  where state in ('pending','sending','receipt','checking');

create or replace function public.queue_approved_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from 'approved' then
    update public.community_push_jobs set state='cancelled'
      where activity_id=new.id and state='pending';
    return new;
  end if;
  if old.status = 'approved' or new.created_by is null or
      new.category not in ('Movie','Sport','Game','Workshop') or
      not exists (select 1 from public.profiles where id=new.reviewed_by and role='admin')
    then return new;
  end if;
  insert into public.community_push_jobs(activity_id,user_id,token)
    select new.id,t.user_id,t.expo_push_token from public.push_tokens t
    join public.user_activity_interests i on i.user_id=t.user_id and i.category=new.category
    where t.community_enabled and t.user_id<>new.created_by
    on conflict(activity_id,token) do nothing;
  return new;
end $$;
drop trigger if exists queue_approved_activity on public.activities;
create trigger queue_approved_activity after update of status on public.activities
for each row when (old.status is distinct from new.status)
execute function public.queue_approved_activity();

-- A lost HTTP response might already have delivered the push. Do not resend it blindly.
create or replace function public.claim_community_push(p_receipts boolean)
returns table(job uuid, claim uuid, destination text, activity bigint, title text,
              category text, receipt text)
language plpgsql security definer set search_path = '' as $$
begin
  update public.community_push_jobs set state='unknown',error_code='LostResponse'
    where state='sending' and due_at<=now();
  update public.community_push_jobs set state='failed',error_code='Expired'
    where state in ('pending','receipt','checking') and created_at < now()-interval '23 hours';
  return query
  with picked as (
    select j.id, a.title, a.category,
      (p_receipts or (a.status='approved' and a.created_by<>j.user_id and t.community_enabled
        and exists(select 1 from public.user_activity_interests i
          where i.user_id=j.user_id and i.category=a.category)
        and exists(select 1 from public.profiles p where p.id=a.reviewed_by and p.role='admin'))) as eligible
    from public.community_push_jobs j join public.activities a on a.id=j.activity_id
    join public.push_tokens t on t.expo_push_token=j.token and t.user_id=j.user_id
    where j.due_at<=now() and
      ((p_receipts and j.state in ('receipt','checking')) or (not p_receipts and j.state='pending'))
    order by j.due_at limit 100 for update of j skip locked
  ), claimed as (
    update public.community_push_jobs j set
      state=case when picked.eligible is not true then 'cancelled'
                 when p_receipts then 'checking' else 'sending' end,
      lease=gen_random_uuid(), attempts=j.attempts+1, due_at=now()+interval '5 minutes'
    from picked where j.id=picked.id
    returning j.id,j.lease,j.token,j.activity_id,picked.title,picked.category,j.ticket,j.state
  )
  select c.id,c.lease,c.token,c.activity_id,c.title,c.category,c.ticket
    from claimed c where c.state<>'cancelled';
end $$;

create or replace function public.finish_community_push(p_results jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r record;
  j public.community_push_jobs%rowtype;
begin
  for r in select * from jsonb_to_recordset(p_results)
    as x(job uuid,claim uuid,outcome text,ticket text,code text)
  loop
    select * into j from public.community_push_jobs
      where id=r.job and lease=r.claim and state in ('sending','checking') for update;
    if not found then continue; end if;
    if r.code='DeviceNotRegistered' then
      delete from public.push_tokens where user_id=j.user_id and expo_push_token=j.token;
      continue;
    end if;
    update public.community_push_jobs set
      state=case
        when r.outcome='accepted' and j.state='sending' and r.ticket is not null then 'receipt'
        when r.outcome='delivered' and j.state='checking' then 'delivered'
        when r.outcome='retry' and j.state='checking' then 'receipt'
        when r.outcome='retry' and j.attempts<5 then 'pending'
        when r.outcome='unknown' then 'unknown'
        else 'failed' end,
      ticket=coalesce(r.ticket,j.ticket), lease=null, error_code=left(r.code,64),
      due_at=now()+case when r.outcome='accepted' then interval '15 minutes'
        when j.state='checking' then interval '10 minutes'
        else interval '1 minute' * (2 ^ least(j.attempts,5)) end
    where id=j.id;
  end loop;
end $$;
revoke execute on function public.queue_approved_activity() from public,anon,authenticated;
revoke execute on function public.claim_community_push(boolean) from public,anon,authenticated;
revoke execute on function public.finish_community_push(jsonb) from public,anon,authenticated;
grant execute on function public.claim_community_push(boolean) to service_role;
grant execute on function public.finish_community_push(jsonb) to service_role;
notify pgrst, 'reload schema';
commit;
