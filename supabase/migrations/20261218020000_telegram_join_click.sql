-- Track download-page Telegram join CTA clicks and expose them in admin analytics.

create or replace function public.track_analytics_event(
  p_event text,
  p_path text,
  p_referrer text,
  p_visitor_id uuid,
  p_session_id uuid,
  p_user_agent text,
  p_country text,
  p_device text,
  p_host text default null,
  p_kind text default null
)
returns void
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_event text := lower(coalesce(p_event, 'heartbeat'));
  v_path text := left(coalesce(nullif(p_path, ''), '/'), 512);
  v_referrer text := nullif(left(coalesce(p_referrer, ''), 512), '');
  v_user_agent text := nullif(left(coalesce(p_user_agent, ''), 512), '');
  v_country text := nullif(upper(left(coalesce(p_country, ''), 2)), '');
  v_device text := lower(coalesce(nullif(p_device, ''), 'desktop'));
  v_host text := nullif(lower(left(coalesce(p_host, ''), 253)), '');
  v_kind text := nullif(lower(left(coalesce(p_kind, ''), 32)), '');
  v_count_pageview boolean := false;
begin
  if p_visitor_id is null or p_session_id is null then return; end if;
  if v_event not in ('page_view', 'heartbeat', 'download_unlock', 'embed_popup_blocked', 'telegram_join_click') then return; end if;
  if v_event = 'embed_popup_blocked' and (v_host is null or v_kind not in ('window.open', 'anchor', 'middle-click', 'assign', 'form', 'nav')) then return; end if;
  if v_event = 'heartbeat' and exists (select 1 from public.analytics_sessions where id = p_session_id and last_seen > now() - interval '10 seconds') then return; end if;
  if v_event = 'page_view' then
    select not exists (
      select 1 from public.analytics_pageviews pageview
      where pageview.visitor_id = p_visitor_id and pageview.path = v_path
        and pageview.created_at > now() - interval '10 seconds'
    ) into v_count_pageview;
  end if;
  insert into public.analytics_visitors (id, first_seen, last_seen, user_id, first_path, first_referrer, user_agent, last_device, last_country)
  values (p_visitor_id, now(), now(), v_user_id, v_path, v_referrer, v_user_agent, v_device, v_country)
  on conflict (id) do update set last_seen = now(), user_id = coalesce(excluded.user_id, public.analytics_visitors.user_id), last_device = excluded.last_device, last_country = coalesce(excluded.last_country, public.analytics_visitors.last_country);
  insert into public.analytics_sessions (id, visitor_id, user_id, started_at, last_seen, page_views, entry_path, last_path, referrer, user_agent, device, country)
  values (p_session_id, p_visitor_id, v_user_id, now(), now(), case when v_count_pageview then 1 else 0 end, v_path, v_path, v_referrer, v_user_agent, v_device, v_country)
  on conflict (id) do update set last_seen = now(), user_id = coalesce(excluded.user_id, public.analytics_sessions.user_id), page_views = public.analytics_sessions.page_views + case when v_count_pageview then 1 else 0 end, last_path = excluded.last_path, device = excluded.device, country = coalesce(excluded.country, public.analytics_sessions.country);
  if v_count_pageview then
    insert into public.analytics_pageviews (session_id, visitor_id, user_id, path, referrer)
    values (p_session_id, p_visitor_id, v_user_id, v_path, v_referrer);
  end if;
  if v_event in ('download_unlock', 'embed_popup_blocked', 'telegram_join_click') then
    insert into public.analytics_events (event, path, visitor_id, session_id, user_id, device, country, host, kind)
    values (v_event, v_path, p_visitor_id, p_session_id, v_user_id, v_device, v_country, v_host, v_kind);
  end if;
end;
$function$;

-- Download-unlock conversion: the gate went live on 2026-12-17 17:35 UTC, so
-- pageviews from before then inflate the 7-day denominator. Clamp the window
-- to gate launch so conversion reflects visitors who actually saw the gate.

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
  v_download_start timestamptz := greatest(
    now() - interval '7 days',
    timestamptz '2026-12-17 17:35:00+00'
  );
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
        where event = 'download_unlock' and created_at >= v_download_start
      ),
      'unlockers_7d', (
        select count(distinct visitor_id) from public.analytics_events
        where event = 'download_unlock' and created_at >= v_download_start
      ),
      'download_views_7d', (
        select count(*) from public.analytics_pageviews
        where path like '/downloads/%' and created_at >= v_download_start
      ),
      'download_visitors_7d', (
        select count(distinct visitor_id) from public.analytics_pageviews
        where path like '/downloads/%' and created_at >= v_download_start
      ),
      'conversion_7d', coalesce(round(
        100.0 * (
          select count(distinct visitor_id) from public.analytics_events
          where event = 'download_unlock' and created_at >= v_download_start
        ) / nullif((
          select count(distinct visitor_id) from public.analytics_pageviews
          where path like '/downloads/%' and created_at >= v_download_start
        ), 0),
        1
      ), 0)
    ),
    'telegram', jsonb_build_object(
      'join_clicks_today', (
        select count(*) from public.analytics_events
        where event = 'telegram_join_click' and created_at >= date_trunc('day', now())
      ),
      'join_clicks_7d', (
        select count(*) from public.analytics_events
        where event = 'telegram_join_click' and created_at >= now() - interval '7 days'
      )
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
