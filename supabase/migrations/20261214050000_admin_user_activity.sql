-- Admin: per-user activity overview. Owner-gated (analytics_admins); no emails
-- or auth metadata leave the database — display name, watch time, sessions,
-- streaks and recent activity only.

create or replace function public._admin_user_activity_data()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_users jsonb;
  v_summary jsonb;
begin
  with divisioned as (
    select u.id, u.created_at,
           (((row_number() over (order by u.created_at, u.id)) - 1) / 10 + 1) as division
    from auth.users u
  ),
  base as (
    select d.id as user_id,
           d.created_at as joined_at,
           d.division,
           p.display_name,
           p.avatar_url,
           coalesce(us.xp, 0) as xp,
           coalesce(us.total_credited_seconds, 0) as watch_total,
           case
             when us.last_watch_date >= v_today - 1 then coalesce(us.current_streak, 0)
             else 0
           end as streak_now,
           coalesce(us.longest_streak, 0) as longest_streak,
           us.last_watch_date,
           us.last_xp_at,
           coalesce(
             (select max(s.started_at) from public.watch_sessions s where s.user_id = d.id),
             us.last_xp_at,
             d.created_at
           ) as last_active_at
    from divisioned d
    left join public.profiles p on p.id = d.id
    left join public.user_stats us on us.user_id = d.id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', b.user_id,
    'display_name', coalesce(nullif(btrim(coalesce(b.display_name, '')), ''), 'Movie Lover'),
    'avatar_url', b.avatar_url,
    'joined_at', b.joined_at,
    'division', b.division,
    'xp', b.xp,
    'level', (floor(sqrt(b.xp / 60.0)) + 1)::int,
    'current_streak', b.streak_now,
    'longest_streak', b.longest_streak,
    'last_watch_date', b.last_watch_date,
    'last_xp_at', b.last_xp_at,
    'last_active_at', b.last_active_at,
    'watch_seconds_total', b.watch_total,
    'watch_seconds_7d', coalesce((
      select sum(s.credited_seconds) from public.watch_sessions s
      where s.user_id = b.user_id and s.started_at > now() - interval '7 days'
    ), 0),
    'sessions_total', (select count(*) from public.watch_sessions s where s.user_id = b.user_id),
    'sessions_7d', (select count(*) from public.watch_sessions s where s.user_id = b.user_id and s.started_at > now() - interval '7 days'),
    'titles_completed', (select count(*) from public.completed_titles c where c.user_id = b.user_id),
    'history_count', (select count(*) from public.watch_history h where h.user_id = b.user_id),
    'resume_count', (select count(*) from public.playback pb where pb.user_id = b.user_id),
    'now_playing', (
      select jsonb_build_object(
        'title', s.title, 'media_type', s.media_type, 'season', s.season, 'episode', s.episode,
        'verification', s.verification, 'started_at', s.started_at
      )
      from public.watch_sessions s
      where s.user_id = b.user_id and s.ended_at is null
        and s.last_heartbeat_at > now() - interval '120 seconds'
      order by s.last_heartbeat_at desc
      limit 1
    ),
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object(
        'title', r.title, 'media_type', r.media_type, 'season', r.season, 'episode', r.episode,
        'started_at', r.started_at, 'credited_seconds', r.credited_seconds, 'verification', r.verification
      ) order by r.started_at desc)
      from (
        select s.title, s.media_type, s.season, s.episode, s.started_at, s.credited_seconds, s.verification
        from public.watch_sessions s
        where s.user_id = b.user_id
        order by s.started_at desc
        limit 4
      ) r
    ), '[]'::jsonb)
  ) order by b.last_active_at desc nulls last, b.xp desc), '[]'::jsonb)
  into v_users
  from base b;

  select jsonb_build_object(
    'total_users', (select count(*) from auth.users),
    'new_users_7d', (select count(*) from auth.users u where u.created_at > now() - interval '7 days'),
    'watching_now', (select count(distinct s.user_id) from public.watch_sessions s
                     where s.ended_at is null and s.last_heartbeat_at > now() - interval '120 seconds'),
    'active_today', (select count(*) from public.user_stats us where us.last_watch_date = v_today),
    'total_watch_seconds', coalesce((select sum(us.total_credited_seconds) from public.user_stats us), 0),
    'watch_seconds_7d', coalesce((select sum(s.credited_seconds) from public.watch_sessions s
                                  where s.started_at > now() - interval '7 days'), 0),
    'total_sessions', (select count(*) from public.watch_sessions),
    'total_xp', coalesce((select sum(us.xp) from public.user_stats us), 0)
  ) into v_summary;

  return jsonb_build_object('generated_at', now(), 'summary', v_summary, 'users', v_users);
end;
$$;

revoke all on function public._admin_user_activity_data() from public, anon, authenticated;

create or replace function public.admin_user_activity()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_analytics_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  return public._admin_user_activity_data();
end;
$$;

revoke all on function public.admin_user_activity() from public, anon, authenticated;
grant execute on function public.admin_user_activity() to authenticated;

notify pgrst, 'reload schema';
