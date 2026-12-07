-- New feedback rows must belong to the signed-in account; guest inserts are
-- retired (upvotes stay anonymous). Legacy guest rows remain readable in admin.

drop policy if exists feedback_public_insert on public.feedback;
drop policy if exists feedback_authenticated_insert on public.feedback;

create policy feedback_authenticated_insert on public.feedback
  for insert to authenticated
  with check (user_id = auth.uid());

revoke insert on public.feedback from anon;
grant insert on public.feedback to authenticated;
