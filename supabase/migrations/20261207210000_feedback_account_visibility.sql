-- Feedback is account-bound going forward; the admin inbox now shows the
-- account name, email and avatar so replies and status stay with the user.

create or replace function public.feedback_list(
  p_limit int default 50,
  p_offset int default 0,
  p_status text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
begin
  if not public.is_analytics_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'total', (select count(*) from public.feedback),
    'average', (select round(coalesce(avg(rating), 0)::numeric, 2) from public.feedback),
    'guests', (select count(*) from public.feedback where user_id is null),
    'distribution', (
      select coalesce(jsonb_agg(row_to_json(d) order by d.rating), '[]'::jsonb)
      from (
        select rating, count(*)::int as count
        from public.feedback
        group by rating
      ) d
    ),
    'categories', (
      select coalesce(jsonb_object_agg(c.id, c.count), '{}'::jsonb)
      from (
        select category as id, count(*)::int as count
        from public.feedback, unnest(categories) as category
        group by category
      ) c
    ),
    'statuses', (
      select coalesce(jsonb_object_agg(s.status, s.count), '{}'::jsonb)
      from (
        select status, count(*)::int as count
        from public.feedback
        group by status
      ) s
    ),
    'rows', (
      select coalesce(jsonb_agg(row_to_json(r) order by r.created_at desc), '[]'::jsonb)
      from (
        select
          f.id,
          f.rating,
          f.categories,
          f.wants_next,
          f.loves,
          f.contact_email,
          f.page_path,
          f.created_at,
          (f.user_id is null) as is_guest,
          p.display_name,
          p.avatar_url,
          u.email as user_email,
          f.status,
          f.public_title,
          f.public_title_hi,
          f.public_note,
          f.is_public,
          f.release_id,
          f.updated_at,
          (select count(*)::int from public.feedback_votes v where v.feedback_id = f.id) as vote_count
        from public.feedback f
        left join public.profiles p on p.id = f.user_id
        left join auth.users u on u.id = f.user_id
        where p_status is null or f.status = p_status
        order by f.created_at desc
        limit v_limit offset v_offset
      ) r
    )
  );
end;
$$;

revoke execute on function public.feedback_list(int, int, text) from public, anon, authenticated;
grant execute on function public.feedback_list(int, int, text) to authenticated;

notify pgrst, 'reload schema';
