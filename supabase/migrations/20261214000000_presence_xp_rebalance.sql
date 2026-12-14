-- Rebalance iframe presence XP. All Movix playback runs through third-party
-- iframes, so the original anti-farming rate (1 XP / 10 min, 6 XP/day, 1h
-- credit) kept almost every real viewer below the first daily chunk.
-- 3 min per XP with a 30 XP/day cap keeps farming bounded while making
-- progression visible to actual viewers.

update public.gamification_config
set presence_xp_seconds_per_point = 180,
    presence_daily_xp_cap = 30,
    presence_daily_credit_cap = 7200,
    updated_at = now()
where id = 1;

notify pgrst, 'reload schema';
