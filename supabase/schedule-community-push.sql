-- Run separately in SQL Editor only AFTER deploying and setting the Vault secrets.
-- The first run may process genuine approvals in the last 23 hours.
do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name='activin_project_url'
      and decrypted_secret ~ '^https://[a-z0-9]+[.]supabase[.]co$')
    or not exists (select 1 from vault.decrypted_secrets where name='activin_worker_secret'
      and length(decrypted_secret) >= 32)
    then raise exception 'Missing or invalid Activin Vault configuration'; end if;
end $$;

select cron.schedule('activin-community-push', '* * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='activin_project_url')
           || '/functions/v1/dispatch-community-push',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-activin-time',floor(extract(epoch from now()))::bigint::text,
      'x-activin-signature',encode(extensions.hmac(
        'dispatch-community-push:' || floor(extract(epoch from now()))::bigint::text,
        (select decrypted_secret from vault.decrypted_secrets where name='activin_worker_secret'),
        'sha256'), 'hex')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 90000
  )
  where exists (
    select 1 from public.community_push_jobs
    where state in ('pending','sending','receipt','checking') and due_at <= now()
  );
$job$);
