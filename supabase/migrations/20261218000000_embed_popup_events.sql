-- Store which embed host tried to open a tab and through which vector.
-- The RPC gains optional p_host/p_kind parameters; existing callers keep working.

alter table public.analytics_events
  add column if not exists host text,
  add column if not exists kind text;

drop function if exists public.track_analytics_event(text, text, text, uuid, uuid, text, text, text);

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
  if v_event not in ('page_view', 'heartbeat', 'download_unlock', 'embed_popup_blocked') then return; end if;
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
  if v_event in ('download_unlock', 'embed_popup_blocked') then
    insert into public.analytics_events (event, path, visitor_id, session_id, user_id, device, country, host, kind)
    values (v_event, v_path, p_visitor_id, p_session_id, v_user_id, v_device, v_country, v_host, v_kind);
  end if;
end;
$function$;
