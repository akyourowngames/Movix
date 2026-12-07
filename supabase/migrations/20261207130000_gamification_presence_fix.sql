-- Fix gamification for embedded (iframe presence) playback:
-- 1. Presence XP accrues across the whole day instead of one 600s session.
-- 2. Presence credit counts toward latches/streaks (was non-presence-only).
-- 3. Backfill XP, streaks and streak achievements from existing watch data.

create or replace function public.gamification_heartbeat(
  p_session_id uuid,
  p_position_seconds numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_cfg public.gamification_config%rowtype;
  v_s public.watch_sessions%rowtype;
  v_now timestamptz := now();
  v_pos integer;
  v_wall numeric;
  v_elapsed numeric;
  v_pos_delta integer;
  v_credit integer := 0;
  v_presence boolean;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_day_credited integer := 0;
  v_day_presence integer := 0;
  v_day_xp integer := 0;
  v_day_presence_xp integer := 0;
  v_day_credited_after integer := 0;
  v_target_xp integer;
  v_gain integer := 0;
  v_stats public.user_stats%rowtype;
  v_prev_level integer;
  v_new_level integer;
  v_bonus integer := 0;
  v_unlocked jsonb := '[]'::jsonb;
  v_streak_incremented boolean := false;
  v_new_streak integer;
  v_tp_watched integer;
  v_tp_runtime integer;
  v_tp_completed timestamptz;
  v_ep_completed integer;
  v_title_complete boolean := false;
  v_new_title_id bigint;
  v_titles_total integer := 0;
  v_ach public.achievements%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('gam:' || v_uid::text, 0));
  select * into v_cfg from public.gamification_config where id = 1;

  select * into v_s from public.watch_sessions where id = p_session_id for update;
  if not found or v_s.user_id <> v_uid then
    raise exception 'invalid_session' using errcode = '22023';
  end if;
  if v_s.ended_at is not null or v_s.expires_at <= v_now then
    return jsonb_build_object('ok', false, 'session_expired', true);
  end if;

  if p_position_seconds is null
     or p_position_seconds <> p_position_seconds
     or p_position_seconds < 0
     or p_position_seconds > 86400 then
    raise exception 'invalid_position' using errcode = '22023';
  end if;
  v_pos := floor(p_position_seconds)::int;

  select coalesce(credited_seconds, 0), coalesce(presence_credited_seconds, 0),
         coalesce(xp_earned, 0), coalesce(presence_xp_earned, 0)
    into v_day_credited, v_day_presence, v_day_xp, v_day_presence_xp
  from public.daily_watch
  where user_id = v_uid and day = v_today;

  v_presence := v_s.verification = 'iframe_presence';
  v_wall := extract(epoch from (v_now - v_s.last_heartbeat_at));

  -- A stale session is dead: ending it (rather than crediting the gap) keeps
  -- the baseline honest across pauses, crashes and suspended tabs.
  if v_wall > v_cfg.session_idle_seconds then
    update public.watch_sessions
      set ended_at = v_now, end_reason = 'expired'
      where id = v_s.id;
    return jsonb_build_object('ok', false, 'session_expired', true);
  end if;

  if v_wall < v_cfg.heartbeat_min_gap_seconds then
    return jsonb_build_object(
      'ok', true, 'ignored', 'too_soon', 'credit_added', 0,
      'credited_seconds', v_s.credited_seconds,
      'xp_awarded', v_s.xp_awarded
    );
  end if;

  v_pos_delta := v_pos - v_s.last_position_seconds;
  if not v_presence and v_pos_delta < -v_cfg.heartbeat_regression_tolerance then
    update public.watch_sessions set last_heartbeat_at = v_now where id = v_s.id;
    return jsonb_build_object(
      'ok', true, 'ignored', 'regressed', 'credit_added', 0,
      'credited_seconds', v_s.credited_seconds,
      'xp_awarded', v_s.xp_awarded
    );
  end if;

  if v_presence then
    v_credit := least(floor(v_wall)::int, v_cfg.presence_max_beat_credit_seconds);
  else
    v_credit := least(
      floor(v_wall)::int,
      greatest(v_pos_delta, 0),
      v_cfg.max_beat_credit_seconds
    );
  end if;

  v_elapsed := extract(epoch from (v_now - v_s.started_at));
  v_credit := least(
    v_credit,
    greatest(0, floor(v_elapsed)::int - v_s.credited_seconds),
    v_s.runtime_seconds - v_s.credited_seconds
  );

  if v_presence then
    v_credit := least(
      v_credit,
      greatest(0, v_cfg.presence_session_credit_cap - v_s.credited_seconds),
      greatest(0, v_cfg.presence_daily_credit_cap - v_day_presence)
    );
  else
    v_credit := least(v_credit, greatest(0, v_cfg.daily_credit_cap_seconds - v_day_credited));
  end if;

  if v_credit < 0 then
    v_credit := 0;
  end if;

  update public.watch_sessions set
    last_heartbeat_at = v_now,
    last_position_seconds = case
      when v_presence then last_position_seconds
      else greatest(last_position_seconds, v_pos)
    end,
    credited_seconds = credited_seconds + v_credit,
    expires_at = least(
      v_now + make_interval(hours => v_cfg.session_ttl_hours),
      started_at + make_interval(hours => v_cfg.session_max_hours)
    )
  where id = v_s.id
  returning * into v_s;

  -- Presence credit counts toward the daily total used by streaks.
  v_day_credited_after := case
    when v_presence then v_day_presence + v_credit
    else v_day_credited + v_credit
  end;

  insert into public.daily_watch (user_id, day, credited_seconds, presence_credited_seconds)
  values (
    v_uid, v_today,
    case when v_presence then 0 else v_credit end,
    case when v_presence then v_credit else 0 end
  )
  on conflict (user_id, day) do update set
    credited_seconds = public.daily_watch.credited_seconds + excluded.credited_seconds,
    presence_credited_seconds = public.daily_watch.presence_credited_seconds + excluded.presence_credited_seconds;

  if v_presence then
    -- Presence XP accrues per calendar day, so short sessions still add up.
    v_target_xp := least(
      floor((v_day_presence + v_credit)::numeric / v_cfg.presence_xp_seconds_per_point)::int,
      v_cfg.presence_daily_xp_cap
    );
    v_gain := greatest(0, v_target_xp - v_day_presence_xp);

    if v_gain > 0 then
      insert into public.xp_events (user_id, kind, amount, session_id, dedupe_key)
      select v_uid, 'watch_presence', 1, v_s.id,
             'p:' || v_uid::text || ':' || v_today::text || ':' || chunk.n
      from generate_series(v_day_presence_xp + 1, v_target_xp) as chunk(n)
      on conflict (dedupe_key) do nothing;

      update public.daily_watch
        set presence_xp_earned = presence_xp_earned + v_gain
        where user_id = v_uid and day = v_today;

      update public.watch_sessions
        set xp_awarded = xp_awarded + v_gain
        where id = v_s.id;
      v_s.xp_awarded := v_s.xp_awarded + v_gain;
    end if;
  else
    -- Verified playback keeps per-session chunks.
    v_target_xp := floor(v_s.credited_seconds::numeric / v_cfg.xp_seconds_per_point)::int;
    v_target_xp := least(
      v_target_xp,
      v_s.xp_awarded + greatest(0, v_cfg.daily_xp_cap - v_day_xp)
    );
    v_gain := greatest(0, v_target_xp - v_s.xp_awarded);

    if v_gain > 0 then
      insert into public.xp_events (user_id, kind, amount, session_id, dedupe_key)
      select v_uid, 'watch', 1, v_s.id, 'w:' || v_s.id::text || ':' || chunk.n
      from generate_series(v_s.xp_awarded + 1, v_s.xp_awarded + v_gain) as chunk(n)
      on conflict (dedupe_key) do nothing;

      update public.watch_sessions set xp_awarded = xp_awarded + v_gain where id = v_s.id;
      v_s.xp_awarded := v_s.xp_awarded + v_gain;

      update public.daily_watch set xp_earned = xp_earned + v_gain
      where user_id = v_uid and day = v_today;
    end if;
  end if;

  -- Completion tracking is verified-only: presence time can never earn badges.
  if v_credit > 0 and not v_presence then
    insert into public.title_progress (
      user_id, media_type, tmdb_id, season, episode, watched_seconds, runtime_seconds
    ) values (
      v_uid, v_s.media_type, v_s.tmdb_id,
      coalesce(v_s.season, 0), coalesce(v_s.episode, 0),
      v_credit, v_s.runtime_seconds
    )
    on conflict (user_id, media_type, tmdb_id, season, episode) do update set
      watched_seconds = least(
        greatest(public.title_progress.runtime_seconds, excluded.runtime_seconds),
        public.title_progress.watched_seconds + excluded.watched_seconds
      ),
      runtime_seconds = greatest(public.title_progress.runtime_seconds, excluded.runtime_seconds),
      updated_at = now()
    returning watched_seconds, runtime_seconds, completed_at
      into v_tp_watched, v_tp_runtime, v_tp_completed;

    if v_tp_completed is null
       and v_tp_watched >= ceil(v_tp_runtime * v_cfg.completion_ratio) then
      update public.title_progress
        set completed_at = now()
        where user_id = v_uid
          and media_type = v_s.media_type
          and tmdb_id = v_s.tmdb_id
          and season = coalesce(v_s.season, 0)
          and episode = coalesce(v_s.episode, 0)
        returning completed_at into v_tp_completed;
    end if;

    if v_tp_completed is not null then
      if v_s.media_type = 'movie' then
        v_title_complete := true;
      else
        select count(*)::int into v_ep_completed
        from public.title_progress tp
        where tp.user_id = v_uid
          and tp.media_type = 'tv'
          and tp.tmdb_id = v_s.tmdb_id
          and tp.completed_at is not null;
        v_title_complete := v_ep_completed >= v_cfg.tv_episodes_for_title;
      end if;
    end if;

    if v_title_complete then
      insert into public.completed_titles (user_id, media_type, tmdb_id, title, poster_path)
      values (v_uid, v_s.media_type, v_s.tmdb_id, v_s.title, v_s.poster_path)
      on conflict (user_id, media_type, tmdb_id) do nothing
      returning id into v_new_title_id;
    end if;
  end if;

  insert into public.user_stats (user_id) values (v_uid)
  on conflict (user_id) do nothing;
  select * into v_stats from public.user_stats where user_id = v_uid for update;
  v_prev_level := (floor(sqrt(v_stats.xp / 60.0)) + 1)::int;

  update public.user_stats
    set total_credited_seconds = total_credited_seconds + v_credit,
        updated_at = now()
    where user_id = v_uid;

  -- Streak: a day counts once it holds >= 60 credited seconds (IST boundary),
  -- including presence credit from embedded players.
  if v_credit > 0
     and v_day_credited_after >= 60
     and v_stats.last_watch_date is distinct from v_today then
    if v_stats.last_watch_date = v_today - 1 then
      v_new_streak := v_stats.current_streak + 1;
    else
      v_new_streak := 1;
    end if;
    update public.user_stats
      set current_streak = v_new_streak,
          longest_streak = greatest(longest_streak, v_new_streak),
          last_watch_date = v_today
      where user_id = v_uid;
    v_streak_incremented := true;
  end if;

  -- Achievements: one-time packs, deduped by slug.
  for v_ach in
    select a.* from public.achievements a
    where (a.category = 'titles'
           and a.threshold <= (select count(*)::int from public.completed_titles c where c.user_id = v_uid))
       or (a.category = 'streak'
           and a.threshold <= (select greatest(current_streak, longest_streak)
                               from public.user_stats where user_id = v_uid))
    order by a.xp_reward, a.threshold
  loop
    insert into public.user_achievements (user_id, achievement_slug)
    values (v_uid, v_ach.slug)
    on conflict do nothing;

    if found then
      if v_ach.xp_reward > 0 then
        insert into public.xp_events (user_id, kind, amount, achievement_slug, dedupe_key)
        values (v_uid, 'achievement', v_ach.xp_reward, v_ach.slug,
                'a:' || v_uid::text || ':' || v_ach.slug)
        on conflict (dedupe_key) do nothing;
        if found then
          v_bonus := v_bonus + v_ach.xp_reward;
        end if;
      end if;
      v_unlocked := v_unlocked || jsonb_build_object(
        'slug', v_ach.slug,
        'title', v_ach.title,
        'title_hi', v_ach.title_hi,
        'xp_reward', v_ach.xp_reward
      );
    end if;
  end loop;

  if v_gain + v_bonus > 0 then
    update public.user_stats
      set xp = xp + v_gain + v_bonus,
          last_xp_at = now(),
          updated_at = now()
      where user_id = v_uid;
  end if;

  select * into v_stats from public.user_stats where user_id = v_uid;
  v_new_level := (floor(sqrt(v_stats.xp / 60.0)) + 1)::int;
  select count(*)::int into v_titles_total
  from public.completed_titles where user_id = v_uid;

  return jsonb_build_object(
    'ok', true,
    'credit_added', v_credit,
    'credited_seconds', v_s.credited_seconds,
    'runtime_seconds', v_s.runtime_seconds,
    'xp_awarded', v_s.xp_awarded,
    'xp', v_stats.xp,
    'xp_gained', v_gain + v_bonus,
    'level', v_new_level,
    'level_up', case when v_new_level > v_prev_level
                     then jsonb_build_object('from', v_prev_level, 'to', v_new_level)
                     else null end,
    'next_level_xp', 60 * v_new_level * v_new_level,
    'current_streak', v_stats.current_streak,
    'longest_streak', v_stats.longest_streak,
    'streak_incremented', v_streak_incremented,
    'titles_completed', v_titles_total,
    'title_completed', v_title_complete,
    'achievements_unlocked', v_unlocked,
    'daily_credited_seconds', v_day_credited_after,
    'daily_cap_seconds', case when v_presence
                              then v_cfg.presence_daily_credit_cap
                              else v_cfg.daily_credit_cap_seconds end,
    'session_expired', false
  );
end;
$$;

create or replace function public.gamification_profile()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_cfg public.gamification_config%rowtype;
  v_stats public.user_stats%rowtype;
  v_titles integer := 0;
  v_level integer;
  v_daily integer := 0;
  v_daily_cap integer := 0;
  v_opt_in boolean := true;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_week_start timestamptz := date_trunc('week', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  v_week_xp integer := 0;
  v_xp integer := 0;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  select * into v_cfg from public.gamification_config where id = 1;
  select * into v_stats from public.user_stats where user_id = v_uid;
  v_xp := coalesce(v_stats.xp, 0);
  select count(*)::int into v_titles from public.completed_titles where user_id = v_uid;

  select
    coalesce(credited_seconds, 0) + coalesce(presence_credited_seconds, 0),
    case when coalesce(credited_seconds, 0) = 0
         then v_cfg.presence_daily_credit_cap
         else v_cfg.daily_credit_cap_seconds end
  into v_daily, v_daily_cap
  from public.daily_watch where user_id = v_uid and day = v_today;

  if not found then
    v_daily := 0;
    v_daily_cap := v_cfg.daily_credit_cap_seconds;
  end if;

  select coalesce(leaderboard_opt_in, true) into v_opt_in
    from public.profiles where id = v_uid;
  select coalesce(sum(amount), 0)::int into v_week_xp
    from public.xp_events where user_id = v_uid and created_at >= v_week_start;

  v_level := (floor(sqrt(v_xp / 60.0)) + 1)::int;

  return jsonb_build_object(
    'ok', true,
    'xp', v_xp,
    'level', v_level,
    'level_start_xp', 60 * (v_level - 1) * (v_level - 1),
    'next_level_xp', 60 * v_level * v_level,
    'total_credited_seconds', coalesce(v_stats.total_credited_seconds, 0),
    'current_streak', coalesce(v_stats.current_streak, 0),
    'longest_streak', coalesce(v_stats.longest_streak, 0),
    'last_watch_date', v_stats.last_watch_date,
    'watched_today', coalesce(v_stats.last_watch_date = v_today, false),
    'daily_credited_seconds', coalesce(v_daily, 0),
    'daily_cap_seconds', v_daily_cap,
    'weekly_xp', v_week_xp,
    'titles_completed', v_titles,
    'leaderboard_opt_in', coalesce(v_opt_in, true),
    'achievements', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'slug', a.slug,
        'category', a.category,
        'threshold', a.threshold,
        'title', a.title,
        'title_hi', a.title_hi,
        'description', a.description,
        'description_hi', a.description_hi,
        'badge_icon', a.badge_icon,
        'accent', a.accent,
        'xp_reward', a.xp_reward,
        'unlocked', ua.unlocked_at is not null,
        'unlocked_at', ua.unlocked_at,
        'progress', case
          when a.category = 'titles' then least(1.0, v_titles::numeric / a.threshold)
          else least(1.0, greatest(coalesce(v_stats.current_streak, 0),
                                   coalesce(v_stats.longest_streak, 0))::numeric / a.threshold)
        end
      ) order by a.sort_order), '[]'::jsonb)
      from public.achievements a
      left join public.user_achievements ua
        on ua.achievement_slug = a.slug and ua.user_id = v_uid
    )
  );
end;
$$;

-- Backfill presence XP from existing daily watch totals -----------------------
with cfg as (
  select * from public.gamification_config where id = 1
),
targets as (
  select
    dw.user_id,
    dw.day,
    least(
      floor(dw.presence_credited_seconds::numeric / cfg.presence_xp_seconds_per_point)::int,
      cfg.presence_daily_xp_cap
    ) as target
  from public.daily_watch dw, cfg
  where dw.presence_credited_seconds > 0
)
insert into public.xp_events (user_id, kind, amount, dedupe_key, created_at)
select
  t.user_id,
  'watch_presence',
  1,
  'p:' || t.user_id::text || ':' || t.day::text || ':' || chunk.n,
  ((t.day::timestamp + time '12:00') at time zone 'Asia/Kolkata')
from targets t
cross join lateral generate_series(1, t.target) as chunk(n)
where t.target > 0
on conflict (dedupe_key) do nothing;

update public.daily_watch dw
set presence_xp_earned = least(
  floor(dw.presence_credited_seconds::numeric / cfg.presence_xp_seconds_per_point)::int,
  cfg.presence_daily_xp_cap
)
from public.gamification_config cfg
where cfg.id = 1;

-- Rebuild streaks from days with at least 60s of real or presence credit -----
with days as (
  select user_id, day
  from public.daily_watch
  where credited_seconds + presence_credited_seconds >= 60
),
numbered as (
  select user_id, day, row_number() over (partition by user_id order by day) as rn
  from days
),
grouped as (
  select user_id, day, day - rn::int as grp
  from numbered
),
runs as (
  select user_id, count(*)::int as len, max(day) as last_day
  from grouped
  group by user_id, grp
),
summary as (
  select
    user_id,
    max(len) as longest,
    max(case when last_day >= (now() at time zone 'Asia/Kolkata')::date - 1
             then len else 0 end) as current,
    max(last_day) as last_watch
  from runs
  group by user_id
)
update public.user_stats us
set longest_streak = greatest(us.longest_streak, s.longest),
    current_streak = s.current,
    last_watch_date = s.last_watch,
    updated_at = now()
from summary s
where us.user_id = s.user_id;

-- Unlock streak achievements that the backfill made eligible ----------------
with unlocked as (
  insert into public.user_achievements (user_id, achievement_slug)
  select us.user_id, a.slug
  from public.user_stats us
  join public.achievements a
    on a.category = 'streak'
   and a.threshold <= greatest(us.current_streak, us.longest_streak)
  on conflict do nothing
  returning user_id, achievement_slug
)
insert into public.xp_events (user_id, kind, amount, achievement_slug, dedupe_key)
select
  u.user_id,
  'achievement',
  a.xp_reward,
  u.achievement_slug,
  'a:' || u.user_id::text || ':' || u.achievement_slug
from unlocked u
join public.achievements a on a.slug = u.achievement_slug
where a.xp_reward > 0
on conflict (dedupe_key) do nothing;

-- XP is the sum of its events; recompute once so backfill is idempotent ------
update public.user_stats us
set xp = coalesce((
      select sum(e.amount)::int from public.xp_events e where e.user_id = us.user_id
    ), 0),
    last_xp_at = (
      select max(e.created_at) from public.xp_events e where e.user_id = us.user_id
    ),
    updated_at = now();

notify pgrst, 'reload schema';
