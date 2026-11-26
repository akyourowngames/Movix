-- Step 3 helpers: due-link selection and domain resolution.
--
-- Both functions are read-only. All writes stay in /api/cron/health-check
-- through the server-only service role. The domain router is called from
-- middleware with the anon key and fails open on unknown hosts.

-- Links due for a probe (default every 3 hours, oldest first) ----------------
create or replace function public.downloads_due_for_check(p_limit integer default 100)
returns table (
  download_id bigint,
  title_id bigint,
  media_type text,
  host_id bigint,
  url_b64 text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    d.id,
    d.title_id,
    d.media_type,
    d.host_id,
    d.url_b64
  from public.downloads d
  left join lateral (
    select lh.checked_at
    from public.links_health lh
    where lh.download_id = d.id
    order by lh.checked_at desc
    limit 1
  ) last_check on true
  where d.status in ('ok', 'unverified')
    and (last_check.checked_at is null or last_check.checked_at < now() - interval '3 hours')
  order by last_check.checked_at asc nulls first, d.added_at asc, d.id asc
  limit greatest(1, least(coalesce(p_limit, 100), 500));
$$;

comment on function public.downloads_due_for_check(integer) is
  'Links due for a 3-hour probe, oldest check first. Dead rows are never selected. Cron/service role only.';

revoke all on function public.downloads_due_for_check(integer) from public;
revoke all on function public.downloads_due_for_check(integer) from anon, authenticated;
grant execute on function public.downloads_due_for_check(integer) to service_role;

-- Domain router decision -----------------------------------------------------
create or replace function public.resolve_domain_route(p_host text)
returns table (
  action text,
  matched_brand_id bigint,
  matched_status text,
  redirect_domain text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_host text := lower(btrim(coalesce(p_host, '')));
  v_brand public.brands%rowtype;
  v_fallback text;
begin
  if v_host = '' then
    return query select 'serve'::text, null::bigint, null::text, null::text;
    return;
  end if;

  -- Match a primary domain first, then a mirror domain.
  select b.* into v_brand
  from public.brands b
  where b.domain = v_host
  limit 1;

  if not found then
    select b.* into v_brand
    from public.mirrors m
    join public.brands b on b.id = m.brand_id
    where m.domain = v_host
    limit 1;
  end if;

  -- Unknown host (localhost, preview deployment, custom domain): serve it.
  if v_brand.id is null then
    return query select 'serve'::text, null::bigint, null::text, null::text;
    return;
  end if;

  if v_brand.status = 'active' then
    return query select 'serve'::text, v_brand.id, v_brand.status, null::text;
    return;
  end if;

  -- Dead or migrating: prefer the healthiest other active brand.
  select b.domain into v_fallback
  from public.brands b
  where b.status = 'active'
    and b.domain <> v_brand.domain
    and b.domain <> v_host
  order by b.tld_risk_score asc, b.created_at asc, b.id asc
  limit 1;

  if v_fallback is null then
    -- Fail open: a missing fallback must never take the current host down.
    return query select 'serve'::text, v_brand.id, v_brand.status, null::text;
    return;
  end if;

  return query select 'redirect'::text, v_brand.id, v_brand.status, v_fallback;
end;
$$;

comment on function public.resolve_domain_route(text) is
  'Returns serve or redirect for a request host. Unknown hosts and missing fallbacks fail open.';

revoke all on function public.resolve_domain_route(text) from public;
grant execute on function public.resolve_domain_route(text) to anon, authenticated, service_role;
