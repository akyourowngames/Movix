-- The leaderboard is public (opted-in users only); guests may view it.
-- Run in the Supabase SQL editor, or with `supabase db push`.

grant execute on function public.gamification_leaderboard(text, integer) to anon;

notify pgrst, 'reload schema';
