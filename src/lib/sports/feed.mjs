import { deriveLive, onlyHindi, sortFeed } from './normalize.mjs';
import { readSportsStore } from './store.mjs';
import { formatEventTimes, resolveTimeZone } from './format.mjs';

export async function getSportsFeed({
  hindi = false,
  timeZone,
  now = Date.now(),
  fallbackEvents,
  fallbackGeneratedAt,
} = {}) {
  const snapshot = await readSportsStore();
  const stored =
    snapshot?.events ?? (Array.isArray(fallbackEvents) ? fallbackEvents : []);
  const withLive = sortFeed(deriveLive(stored, now));
  const events = hindi ? onlyHindi(withLive) : withLive;
  const zone = resolveTimeZone(timeZone);

  return {
    events,
    count: events.length,
    generated_at: snapshot?.generated_at ?? fallbackGeneratedAt ?? null,
    timezone: zone,
    display: Object.fromEntries(
      events.map((event) => [event.id, formatEventTimes(event, zone)]),
    ),
  };
}
