/**
 * Pure post-processing for the sports feed. Runs between the scraper's return
 * value and whatever persists it. No I/O, no deps, no schema changes: in and out
 * are both arrays of the exact 15-key event object from src/scrapers/sports-agg.mjs.
 *
 * Order matters: dedupe unions channels, which can CREATE hindi capability, so
 * filtering happens last.
 */

export const ENDED_GRACE_MS = 6 * 60 * 60 * 1000;
const DEFAULT_DURATION_MS = 4 * 60 * 60 * 1000;
const SLOT_MS = 30 * 60 * 1000;

const RANK = { "4K": 4, FHD: 3, HD: 2, SD: 1 };
const qRank = (q) => RANK[q] || 0;

const normTeam = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(fc|sc|ac|afc|cf|club|united|utd|xi|women|womens|u\d{2})\b/g, " ")
    .replace(/[^a-z0-9]+/g, "")
    .trim();

const pairKey = (e) => {
  const a = normTeam(e.team1);
  const b = normTeam(e.team2);
  const pair = a && b ? (a < b ? `${a}|${b}` : `${b}|${a}`) : normTeam(e.title);
  return `${pair}@${Math.floor(Date.parse(e.start_utc) / SLOT_MS)}`;
};

const endOf = (e) =>
  Date.parse(e.end_utc) || Date.parse(e.start_utc) + DEFAULT_DURATION_MS;

// Higher wins. Prefer the record that already carries the most information so
// the canonical row is the richest one, not whichever source happened to be
// crawled first.
const score = (e) =>
  (e.channels?.length || 0) * 1000 +
  (e.end_utc ? 100 : 0) +
  (e.cover ? 50 : 0) +
  (e.team1_logo ? 20 : 0) +
  (e.league ? 10 : 0) +
  (e.live ? 5 : 0);

const FILLABLE = [
  "title", "team1", "team2", "team1_logo", "team2_logo",
  "league", "sport", "cover", "end_utc", "event_url",
];

export function dedupe(events) {
  const groups = new Map();
  for (const e of events) {
    if (!e || !e.id) continue;
    const key = pairKey(e);
    const g = groups.get(key);
    if (g) g.push(e);
    else groups.set(key, [e]);
  }

  const out = [];
  for (const members of groups.values()) {
    const event = { ...members.reduce((a, b) => (score(b) > score(a) ? b : a)) };

    // Cross-source gap filling: BITE has no end_utc, CRIC-AT has no cover.
    for (const m of members) {
      for (const k of FILLABLE) if (event[k] == null && m[k] != null) event[k] = m[k];
    }

    const seen = new Set();
    const channels = [];
    for (const m of members) {
      for (const c of m.channels || []) {
        if (!c?.url || seen.has(c.url)) continue;
        seen.add(c.url);
        channels.push(c);
      }
    }
    channels.sort((x, y) => qRank(y.quality) - qRank(x.quality));

    event.channels = channels;
    out.push(event);
  }
  return out;
}

export function deriveLive(events, now = Date.now()) {
  return events.map((e) => {
    const start = Date.parse(e.start_utc);
    return { ...e, live: Number.isFinite(start) && start <= now && now < endOf(e) };
  });
}

export function prune(events, now = Date.now()) {
  return events.filter((e) => {
    const end = endOf(e);
    return Number.isFinite(end) ? end + ENDED_GRACE_MS > now : true;
  });
}

const isHindi = (c) =>
  /^(hi|hin|hindi)$/i.test(String(c?.lang || "").trim()) ||
  /\bhindi\b/i.test(c?.name || "");

export const hasHindi = (e) => (e.channels || []).some(isHindi);
export const onlyHindi = (events) => events.filter(hasHindi);

export function sortFeed(events) {
  return [...events].sort((a, b) => {
    if (a.live !== b.live) return a.live ? -1 : 1;
    return (Date.parse(a.start_utc) || 0) - (Date.parse(b.start_utc) || 0);
  });
}

export function prepare(raw, { hindi = false, now = Date.now() } = {}) {
  let events = raw.filter(Boolean);
  events = dedupe(events);
  events = deriveLive(events, now);
  events = prune(events, now);
  events = sortFeed(events);
  return hindi ? onlyHindi(events) : events;
}
