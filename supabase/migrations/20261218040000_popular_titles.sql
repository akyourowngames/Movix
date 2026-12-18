-- Public aggregate of the most-viewed title pages over a rolling window.
-- Only title ids / media type / counts are exposed; used by the home feed.

create or replace function public.popular_titles(
  p_days integer default 30,
  p_limit integer default 20
)
returns table (
  media_type text,
  title_id bigint,
  views bigint,
  visitors bigint
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  with clipped as (
    select
      greatest(1, least(coalesce(p_days, 30), 365)) as days,
      greatest(1, least(coalesce(p_limit, 20), 100)) as lim
  ),
  matched as (
    select
      case when page.path like '/movie/%' then 'movie' else 'tv' end as media_type,
      substring(page.path from '/([0-9]{1,9})(?:[?&#]|$)')::bigint as title_id,
      page.visitor_id
    from public.analytics_pageviews page
    cross join clipped c
    where page.created_at >= now() - make_interval(days => c.days)
      and page.path ~ '^/(movie|tv)/[0-9]{1,9}([?&#]|$)'
  )
  select
    matched.media_type,
    matched.title_id,
    count(*)::bigint as views,
    count(distinct matched.visitor_id)::bigint as visitors
  from matched
  cross join clipped c
  where matched.title_id is not null
  group by matched.media_type, matched.title_id
  order by views desc, visitors desc, matched.title_id
  limit (select lim from clipped);
$function$;

revoke all on function public.popular_titles(integer, integer) from public;
grant execute on function public.popular_titles(integer, integer) to anon, authenticated;
