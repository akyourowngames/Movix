-- Admin insights: download-unlock funnel in analytics_overview, and
-- per-user / summary country breakdowns in _admin_user_activity_data.

create or replace function public.analytics_overview()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  v_active_5m_total bigint;
  v_active_5m_auth bigint;
  v_active_5m_anon bigint;
  v_active_30m_total bigint;
  v_active_30m_auth bigint;
  v_active_30m_anon bigint;
  v_sessions_today bigint;
  v_pageviews_today bigint;
  v_result jsonb;
begin
  if not public.is_analytics_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;

  select count(distinct coalesce(user_id::text, visitor_id::text))
    into v_active_5m_total
    from public.analytics_sessions
    where last_seen > now() - interval '5 minutes';

  select count(distinct user_id)
    into v_active_5m_auth
    from public.analytics_sessions
    where user_id is not null and last_seen > now() - interval '5 minutes';

  select count(distinct visitor_id)
    into v_active_5m_anon
    from public.analytics_sessions
    where user_id is null and last_seen > now() - interval '5 minutes';

  select count(distinct coalesce(user_id::text, visitor_id::text))
    into v_active_30m_total
    from public.analytics_sessions
    where last_seen > now() - interval '30 minutes';

  select count(distinct user_id)
    into v_active_30m_auth
    from public.analytics_sessions
    where user_id is not null and last_seen > now() - interval '30 minutes';

  select count(distinct visitor_id)
    into v_active_30m_anon
    from public.analytics_sessions
    where user_id is null and last_seen > now() - interval '30 minutes';

  select count(*) into v_sessions_today
    from public.analytics_sessions
    where started_at >= date_trunc('day', now());

  select count(*) into v_pageviews_today
    from public.analytics_pageviews
    where created_at >= date_trunc('day', now());

  select jsonb_build_object(
    'generated_at', to_jsonb(now()),
    'total_accounts', (select count(*) from auth.users),
    'confirmed_accounts', (
      select count(*) from auth.users where email_confirmed_at is not null
    ),
    'total_profiles', (select count(*) from public.profiles),
    'active_5m', jsonb_build_object(
      'total', v_active_5m_total,
      'authenticated', v_active_5m_auth,
      'anonymous', v_active_5m_anon
    ),
    'active_30m', jsonb_build_object(
      'total', v_active_30m_total,
      'authenticated', v_active_30m_auth,
      'anonymous', v_active_30m_anon
    ),
    'visitors', jsonb_build_object(
      'total', (select count(*) from public.analytics_visitors),
      'registered', (
        select count(*) from public.analytics_visitors where user_id is not null
      ),
      'anonymous', (
        select count(*) from public.analytics_visitors where user_id is null
      )
    ),
    'today', jsonb_build_object(
      'sessions', v_sessions_today,
      'pageviews', v_pageviews_today,
      'pages_per_session', coalesce(
        round(v_pageviews_today::numeric / nullif(v_sessions_today, 0), 1),
        0
      )
    ),
    'signups', jsonb_build_object(
      'today', (
        select count(*) from auth.users where created_at >= date_trunc('day', now())
      ),
      'last_7_days', (
        select count(*) from auth.users where created_at >= now() - interval '7 days'
      )
    ),
    'downloads', jsonb_build_object(
      'unlocks_today', (
        select count(*) from public.analytics_events
        where event = 'download_unlock' and created_at >= date_trunc('day', now())
      ),
      'unlocks_7d', (
        select count(*) from public.analytics_events
        where event = 'download_unlock' and created_at >= now() - interval '7 days'
      ),
      'unlockers_7d', (
        select count(distinct visitor_id) from public.analytics_events
        where event = 'download_unlock' and created_at >= now() - interval '7 days'
      ),
      'download_views_7d', (
        select count(*) from public.analytics_pageviews
        where path like '/downloads/%' and created_at >= now() - interval '7 days'
      ),
      'download_visitors_7d', (
        select count(distinct visitor_id) from public.analytics_pageviews
        where path like '/downloads/%' and created_at >= now() - interval '7 days'
      ),
      'conversion_7d', coalesce(round(
        100.0 * (
          select count(distinct visitor_id) from public.analytics_events
          where event = 'download_unlock' and created_at >= now() - interval '7 days'
        ) / nullif((
          select count(distinct visitor_id) from public.analytics_pageviews
          where path like '/downloads/%' and created_at >= now() - interval '7 days'
        ), 0),
        1
      ), 0)
    ),
    'hourly', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'hour', to_char(bucket, 'HH24'),
            'label', to_char(bucket, 'Mon DD HH24:00'),
            'users', coalesce(stats.users, 0),
            'views', coalesce(stats.views, 0)
          )
          order by bucket
        ),
        '[]'::jsonb
      )
      from generate_series(
        date_trunc('hour', now()) - interval '23 hours',
        date_trunc('hour', now()),
        interval '1 hour'
      ) as bucket
      left join lateral (
        select
          count(distinct visitor_id) as users,
          count(*) as views
        from public.analytics_pageviews pageview
        where pageview.created_at >= bucket
          and pageview.created_at < bucket + interval '1 hour'
      ) stats on true
    ),
    'top_pages', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'path', page.path,
            'views', page.views,
            'visitors', page.visitors
          )
          order by page.views desc
        ),
        '[]'::jsonb
      )
      from (
        select
          path,
          count(*) as views,
          count(distinct visitor_id) as visitors
        from public.analytics_pageviews
        where created_at >= now() - interval '7 days'
        group by path
        order by views desc
        limit 10
      ) page
    ),
    'top_referrers', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'host', referrer.host,
            'views', referrer.views,
            'visitors', referrer.visitors
          )
          order by referrer.views desc
        ),
        '[]'::jsonb
      )
      from (
        select
          host,
          count(*) as views,
          count(distinct visitor_id) as visitors
        from (
          select
            visitor_id,
            nullif(
              regexp_replace(referrer, '^https?://([^/]+).*$', '\1'),
              ''
            ) as host
          from public.analytics_pageviews
          where referrer is not null
            and created_at >= now() - interval '7 days'
        ) refs
        where host is not null
        group by host
        order by views desc
        limit 8
      ) referrer
    ),
    'countries', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'country', country,
            'visitors', visitors
          )
          order by visitors desc
        ),
        '[]'::jsonb
      )
      from (
        select
          country,
          count(distinct visitor_id) as visitors
        from public.analytics_sessions
        where country is not null
          and last_seen >= now() - interval '7 days'
        group by country
        order by visitors desc
        limit 8
      ) country_stats
    ),
    'devices', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'device', device,
            'visitors', visitors
          )
          order by visitors desc
        ),
        '[]'::jsonb
      )
      from (
        select
          coalesce(device, 'unknown') as device,
          count(distinct visitor_id) as visitors
        from public.analytics_sessions
        where last_seen >= now() - interval '7 days'
        group by device
        order by visitors desc
      ) device_stats
    ),
    'recent_signups', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'email', signup.email,
            'name', signup.name,
            'created_at', signup.created_at,
            'last_sign_in_at', signup.last_sign_in_at
          )
          order by signup.created_at desc
        ),
        '[]'::jsonb
      )
      from (
        select
          users.email,
          coalesce(
            profiles.display_name,
            users.raw_user_meta_data ->> 'display_name',
            split_part(users.email, '@', 1)
          ) as name,
          users.created_at,
          users.last_sign_in_at
        from (
          select id, email, raw_user_meta_data, created_at, last_sign_in_at
          from auth.users
          order by created_at desc
          limit 10
        ) users
        left join public.profiles profiles on profiles.id = users.id
      ) signup
    )
  ) into v_result;

  return v_result;
end;
$function$;

create or replace function public._admin_user_activity_data()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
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
    'countries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'country', uc.country, 'sessions', uc.sessions, 'last_seen', uc.last_seen
      ) order by uc.sessions desc, uc.last_seen desc)
      from (
        select s.country, count(*) as sessions, max(s.last_seen) as last_seen
        from public.analytics_sessions s
        where s.user_id = b.user_id and s.country is not null
        group by s.country
        order by sessions desc, last_seen desc
        limit 3
      ) uc
    ), '[]'::jsonb),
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
    'total_xp', coalesce((select sum(us.xp) from public.user_stats us), 0),
    'countries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'country', cs.country, 'users', cs.users, 'sessions', cs.sessions
      ) order by cs.users desc, cs.sessions desc)
      from (
        select country, count(distinct user_id) as users, count(*) as sessions
        from public.analytics_sessions
        where user_id is not null and country is not null
        group by country
        order by users desc, sessions desc
        limit 15
      ) cs
    ), '[]'::jsonb)
  ) into v_summary;

  return jsonb_build_object('generated_at', now(), 'summary', v_summary, 'users', v_users);
end;
$function$;
