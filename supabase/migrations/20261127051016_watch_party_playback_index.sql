-- Covers the nullable updated_by foreign key for lookup and cascade checks.
create index if not exists watch_party_playback_updated_by_idx
  on public.watch_party_playback (updated_by);
