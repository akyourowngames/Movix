-- Bring remote analytics_events in line with the embed-popup event migration:
-- add the host/kind columns and drop the stale 8-arg RPC overload so 8-argument
-- calls from /api/pulse resolve unambiguously to the 10-arg function.

alter table public.analytics_events
  add column if not exists host text,
  add column if not exists kind text;

drop function if exists public.track_analytics_event(text, text, text, uuid, uuid, text, text, text);
