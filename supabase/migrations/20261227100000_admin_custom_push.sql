begin;

-- Android may also be addressed by its FCM registration token. Retain only the
-- digest for lookup. Expo remains the provider for delivery and receipts.
alter table public.push_tokens add column if not exists fcm_digest bytea;
create unique index if not exists active_fcm_device on public.push_tokens(fcm_digest)
  where fcm_digest is not null;

create or replace function public.link_fcm_device(p_expo text, p_fcm text)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if p_fcm is null or p_fcm !~ '^[A-Za-z0-9_:-]{20,}$' or length(p_fcm)>4096 then
    raise exception 'Invalid registration token';
  end if;
  update public.push_tokens set fcm_digest=sha256(convert_to(p_fcm,'UTF8'))
  where user_id=auth.uid() and platform='android' and expo_push_token=p_expo and community_enabled;
  if not found then raise exception 'Device not registered'; end if;
end $$;
revoke execute on function public.link_fcm_device(text,text) from public,anon;
grant execute on function public.link_fcm_device(text,text) to authenticated;

create table if not exists public.admin_broadcasts (
  id uuid primary key default gen_random_uuid(),
  author uuid not null references auth.users(id) on delete cascade,
  request_id text not null,
  title text not null,
  body text not null,
  audience text not null,
  created_at timestamptz not null default now(),
  unique(author,request_id)
);
alter table public.admin_broadcasts enable row level security;
revoke all on public.admin_broadcasts from public,anon,authenticated;
alter table public.community_push_jobs
  add column if not exists broadcast_id uuid references public.admin_broadcasts(id) on delete cascade,
  alter column activity_id drop not null;
alter table public.community_push_jobs drop constraint if exists community_push_origin;
alter table public.community_push_jobs add constraint community_push_origin
  check (num_nonnulls(activity_id,broadcast_id)=1);
create unique index if not exists one_broadcast_per_device
  on public.community_push_jobs(broadcast_id,token) where broadcast_id is not null;

create or replace function public.admin_custom_push(
  p_title text, p_body text, p_audience text, p_token text, p_request text default null
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  message_id uuid;
  total integer;
begin
  if actor is null or public.is_admin() is not true then raise exception 'Admin required'; end if;
  p_title := btrim(p_title);
  p_body := btrim(p_body);
  if p_title is null or p_title !~ '[^[:space:]]' or length(p_title)>80 or p_title ~ '[[:cntrl:]]'
    or p_body is null or p_body !~ '[^[:space:]]' or length(p_body)>400
    or p_audience is null or p_audience not in ('all','device','Movie','Sport','Game','Workshop')
    or (p_audience='device' and (p_token is null or length(p_token)>4096 or
      p_token !~ '^(Expo(nent)?PushToken\[[A-Za-z0-9_-]{1,200}\]|[A-Za-z0-9_:-]{20,})$'))
    or (p_audience<>'device' and p_token is not null)
    then raise exception 'Invalid announcement'; end if;

  -- A null request is a preview. Never return addresses to the admin.
  if p_request is not null then
    if p_request !~ '^[a-zA-Z0-9_-]{10,80}$' then raise exception 'Invalid request'; end if;
    insert into public.admin_broadcasts(author,request_id,title,body,audience)
      values(actor,p_request,p_title,p_body,p_audience)
      on conflict(author,request_id) do nothing returning id into message_id;
    if not found then
      select count(*) into total from public.community_push_jobs j
      join public.admin_broadcasts b on b.id=j.broadcast_id
      where b.author=actor and b.request_id=p_request;
      return total;
    end if;
  end if;

  with targets as (
    select t.user_id,t.expo_push_token from public.push_tokens t
    where t.community_enabled and (
      p_audience='all' or
      (p_audience='device' and case when left(p_token,4)='Expo' and position('[' in p_token)>0
        then t.expo_push_token=p_token
        else t.platform='android' and t.fcm_digest=sha256(convert_to(p_token,'UTF8')) end) or
      (p_audience not in ('all','device') and exists(select 1 from public.user_activity_interests i
        where i.user_id=t.user_id and i.category=p_audience))
    )
  ), queued as (
    insert into public.community_push_jobs(broadcast_id,user_id,token)
      select message_id,user_id,expo_push_token from targets where message_id is not null
    returning id
  )
  select case when message_id is null then (select count(*) from targets)
    else (select count(*) from queued) end into total;
  return total;
end $$;
revoke execute on function public.admin_custom_push(text,text,text,text,text) from public,anon;
grant execute on function public.admin_custom_push(text,text,text,text,text) to authenticated;

-- Extend the existing worker contract without exposing a second delivery path.
drop function if exists public.claim_community_push(boolean);
create or replace function public.claim_community_push(p_receipts boolean)
returns table(job uuid, claim uuid, destination text, activity bigint, title text,
              category text, receipt text, custom_body text)
language plpgsql security definer set search_path = '' as $$
begin
  update public.community_push_jobs set state='unknown',error_code='LostResponse'
    where state='sending' and due_at<=now();
  update public.community_push_jobs set state='failed',error_code='Expired'
    where state in ('pending','receipt','checking') and created_at < now()-interval '23 hours';
  return query
  with picked as (
    select j.id, coalesce(b.title,a.title) as title, a.category, b.body,
      (p_receipts or (t.community_enabled and b.id is not null
        and exists(select 1 from public.profiles p where p.id=b.author and p.role='admin')
        and (b.audience in ('all','device') or exists(select 1 from public.user_activity_interests i
          where i.user_id=j.user_id and i.category=b.audience)))
        or (a.status='approved' and a.created_by<>j.user_id and t.community_enabled
        and exists(select 1 from public.user_activity_interests i
          where i.user_id=j.user_id and i.category=a.category)
        and exists(select 1 from public.profiles p where p.id=a.reviewed_by and p.role='admin'))) as eligible
    from public.community_push_jobs j left join public.activities a on a.id=j.activity_id
    left join public.admin_broadcasts b on b.id=j.broadcast_id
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
    returning j.id,j.lease,j.token,j.activity_id,picked.title,picked.category,j.ticket,j.state,picked.body
  )
  select c.id,c.lease,c.token,c.activity_id,c.title,c.category,c.ticket,c.body
    from claimed c where c.state<>'cancelled';
end $$;
revoke execute on function public.claim_community_push(boolean) from public,anon,authenticated;
grant execute on function public.claim_community_push(boolean) to service_role;
notify pgrst, 'reload schema';
commit;
