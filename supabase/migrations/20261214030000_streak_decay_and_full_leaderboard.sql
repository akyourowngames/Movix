-- Leaderboard + streak truth fixes (owner report 2026-12-14):
-- 1. The all-time board only listed users with xp > 0 (6 of 25 accounts).
--    Drive it from profiles instead so every opted-in account is ranked.
-- 2. current_streak never decayed: a user who stopped watching kept their
--    old streak forever until the next watch day. Streaks that missed
--    yesterday (IST) now read as 0 in the profile and both boards.
-- longest_streak keeps the historical best; only the live streak decays.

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
  v_streak integer := 0;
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

  -- A streak lapses once a full IST day passes without a counted watch.
  v_streak := case
    when v_stats.last_watch_date is not null
     and v_stats.last_watch_date >= v_today - 1
    then coalesce(v_stats.current_streak, 0)
    else 0
  end;

  return jsonb_build_object(
    'ok', true,
    'xp', v_xp,
    'level', v_level,
    'level_start_xp', 60 * (v_level - 1) * (v_level - 1),
    'next_level_xp', 60 * v_level * v_level,
    'total_credited_seconds', coalesce(v_stats.total_credited_seconds, 0),
    'current_streak', v_streak,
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

create or replace function public.gamification_leaderboard(
  p_scope text default 'weekly',
  p_limit integer default 50
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_scope text := lower(coalesce(p_scope, 'weekly'));
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_week_start timestamptz := date_trunc('week', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_rows jsonb := '[]'::jsonb;
  v_me jsonb := null;
  v_uid uuid := auth.uid();
begin
  if v_scope not in ('weekly', 'all') then
    raise exception 'invalid_scope' using errcode = '22023';
  end if;

  if v_scope = 'weekly' then
    with totals as (
      select x.user_id, sum(x.amount)::int as xp, max(x.created_at) as touched
      from public.xp_events x
      where x.created_at >= v_week_start
      group by x.user_id
    ), ranked as (
      select t.user_id, t.xp,
             row_number() over (order by t.xp desc, t.touched asc, t.user_id) as rank
      from totals t
      join public.profiles p on p.id = t.user_id and p.leaderboard_opt_in
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'rank', r.rank,
      'user_id', r.user_id,
      'display_name', coalesce(nullif(btrim(p.display_name), ''), 'Movie Lover'),
      'avatar_url', p.avatar_url,
      'xp', r.xp,
      'current_streak', case
        when us.last_watch_date >= v_today - 1 then coalesce(us.current_streak, 0)
        else 0
      end
    ) order by r.rank), '[]'::jsonb)
    into v_rows
    from (select * from ranked order by rank limit v_limit) r
    join public.profiles p on p.id = r.user_id
    left join public.user_stats us on us.user_id = r.user_id;

    if v_uid is not null then
      with totals as (
        select user_id, sum(amount)::int as xp, max(created_at) as touched
        from public.xp_events where created_at >= v_week_start group by user_id
      ), ranked as (
        select t.user_id, t.xp,
               row_number() over (order by t.xp desc, t.touched asc, t.user_id) as rank
        from totals t
        join public.profiles p on p.id = t.user_id and p.leaderboard_opt_in
      )
      select jsonb_build_object('rank', r.rank, 'xp', r.xp)
      into v_me
      from ranked r
      where r.user_id = v_uid;
    end if;
  else
    -- Everyone who opted in appears; zero-XP accounts rank at the bottom.
    with ranked as (
      select p.id as user_id,
             coalesce(us.xp, 0) as xp,
             case
               when us.last_watch_date >= v_today - 1 then coalesce(us.current_streak, 0)
               else 0
             end as current_streak,
             us.updated_at,
             row_number() over (
               order by coalesce(us.xp, 0) desc, us.updated_at asc nulls last, p.id
             ) as rank
      from public.profiles p
      left join public.user_stats us on us.user_id = p.id
      where p.leaderboard_opt_in
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'rank', r.rank,
      'user_id', r.user_id,
      'display_name', coalesce(nullif(btrim(p.display_name), ''), 'Movie Lover'),
      'avatar_url', p.avatar_url,
      'xp', r.xp,
      'current_streak', r.current_streak
    ) order by r.rank), '[]'::jsonb)
    into v_rows
    from (select * from ranked order by rank limit v_limit) r
    join public.profiles p on p.id = r.user_id;

    if v_uid is not null then
      with ranked as (
        select p.id as user_id, coalesce(us.xp, 0) as xp, us.updated_at,
               row_number() over (
                 order by coalesce(us.xp, 0) desc, us.updated_at asc nulls last, p.id
               ) as rank
        from public.profiles p
        left join public.user_stats us on us.user_id = p.id
        where p.leaderboard_opt_in
      )
      select jsonb_build_object('rank', r.rank, 'xp', r.xp)
      into v_me
      from ranked r
      where r.user_id = v_uid;
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'scope', v_scope,
    'week_start', v_week_start,
    'generated_at', now(),
    'total_shown', jsonb_array_length(v_rows),
    'rows', v_rows,
    'me', v_me,
    'viewer_signed_in', v_uid is not null
  );
end;
$$;

notify pgrst, 'reload schema';
