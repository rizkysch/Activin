begin;

-- Keep the admin-only UPDATE policy intact. Owners can only hide their own event.
create or replace function public.hide_own_activity(p_id bigint, p_status text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Login required'; end if;
  update public.activities
    set status = 'deleted'
    where id = p_id and created_by = auth.uid()
      and status = p_status and status in ('pending','approved','rejected');
  return found;
end $$;
revoke all on function public.hide_own_activity(bigint,text) from public,anon;
grant execute on function public.hide_own_activity(bigint,text) to authenticated;
notify pgrst, 'reload schema';
commit;
