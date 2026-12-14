-- Leaderboard divisions (owner decision 2026-12-14): users compete in cohorts
-- of at most 10, numbered by signup order — the first 10 accounts share
-- division 1, the next 10 division 2, and so on. Nobody sees one giant board,
-- and early users are not squatting on the same list as everyone joining later.
-- Guests (and anyone asking without a division) view division 1; members
-- default to their own division and can browse the rest.

drop function if exists public.gamification_leaderboard(text, integer);

create or replace function public.gamification_leaderboard(
  p_scope text default 'weekly',
  p_limit integer default 50,
  p_division integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_division_size constant integer := 10;
  v_scope text := lower(coalesce(p_scope, 'weekly'));
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_week_start timestamptz := date_trunc('week', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_uid uuid := auth.uid();
  v_your_division integer := null;
  v_division_count integer := 1;
  v_division integer := 1;
  v_rows jsonb := '[]'::jsonb;
  v_me jsonb := null;
begin
  if v_scope not in ('weekly', 'all') then
    raise exception 'invalid_scope' using errcode = '22023';
  end if;

  -- Stable cohorts by signup order; the division map never reshuffles.
  select coalesce(max(d.division), 1) into v_division_count
  from (
    select (((row_number() over (order by u.created_at, u.id)) - 1) / v_division_size + 1) as division
    from auth.users u
  ) d;

  if v_uid is not null then
    select d.division into v_your_division
    from (
      select u.id as user_id,
             (((row_number() over (order by u.created_at, u.id)) - 1) / v_division_size + 1) as division
      from auth.users u
    ) d
    where d.user_id = v_uid;
  end if;

  v_division := least(greatest(coalesce(p_division, v_your_division, 1), 1), v_division_count);

  if v_scope = 'weekly' then
    with divisioned as (
      select u.id as user_id,
             (((row_number() over (order by u.created_at, u.id)) - 1) / v_division_size + 1) as division
      from auth.users u
    ), totals as (
      select x.user_id, sum(x.amount)::int as xp, max(x.created_at) as touched
      from public.xp_events x
      where x.created_at >= v_week_start
      group by x.user_id
    ), ranked as (
      select t.user_id, t.xp,
             row_number() over (order by t.xp desc, t.touched asc, t.user_id) as rank
      from totals t
      join divisioned d on d.user_id = t.user_id and d.division = v_division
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
      with divisioned as (
        select u.id as user_id,
               (((row_number() over (order by u.created_at, u.id)) - 1) / v_division_size + 1) as division
        from auth.users u
      ), totals as (
        select user_id, sum(amount)::int as xp, max(created_at) as touched
        from public.xp_events where created_at >= v_week_start group by user_id
      ), ranked as (
        select t.user_id, t.xp,
               row_number() over (order by t.xp desc, t.touched asc, t.user_id) as rank
        from totals t
        join divisioned d on d.user_id = t.user_id and d.division = v_division
        join public.profiles p on p.id = t.user_id and p.leaderboard_opt_in
      )
      select jsonb_build_object('rank', r.rank, 'xp', r.xp)
      into v_me
      from ranked r
      where r.user_id = v_uid;
    end if;
  else
    with divisioned as (
      select u.id as user_id,
             (((row_number() over (order by u.created_at, u.id)) - 1) / v_division_size + 1) as division
      from auth.users u
    ), ranked as (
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
      join divisioned d on d.user_id = p.id and d.division = v_division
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
      with divisioned as (
        select u.id as user_id,
               (((row_number() over (order by u.created_at, u.id)) - 1) / v_division_size + 1) as division
        from auth.users u
      ), ranked as (
        select p.id as user_id, coalesce(us.xp, 0) as xp, us.updated_at,
               row_number() over (
                 order by coalesce(us.xp, 0) desc, us.updated_at asc nulls last, p.id
               ) as rank
        from public.profiles p
        join divisioned d on d.user_id = p.id and d.division = v_division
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
    'viewer_signed_in', v_uid is not null,
    'division', v_division,
    'division_count', v_division_count,
    'division_size', v_division_size,
    'your_division', v_your_division
  );
end;
$$;

revoke all on function public.gamification_leaderboard(text, integer, integer) from public, anon, authenticated;
grant execute on function public.gamification_leaderboard(text, integer, integer) to anon, authenticated;

notify pgrst, 'reload schema';
