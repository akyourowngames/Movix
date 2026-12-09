export const DOOMSDAY_EVENT = {
  slug: 'doomsday',
  title: 'Avengers: Doomsday',
  publisher: 'Marvel Studios',
  tmdbId: 1003596,
  trailerKey: 'Wb8Tq_HD4E8',
  /** India gets the film first; shows start at 12:01 AM IST on Dec 17, 2026. */
  releaseAtMs: Date.parse('2026-12-17T00:01:00+05:30'),
  windowStartMs: Date.parse('2026-11-20T00:00:00+05:30'),
  windowEndMs: Date.parse('2026-12-24T00:00:00+05:30'),
  releaseLabel: 'IN THEATERS DEC 17, 2026',
  firstShowLabel: 'FIRST SHOW 12:01 AM IST',
  languages: ['English', 'Hindi', 'Tamil', 'Telugu'],
  runtimeMinutes: 152,
  heroImage: '/events/doomsday/hero.jpg',
  posterImage: '/events/doomsday/poster.jpg',
  overview:
    "Amidst the collapse of the multiverse, Earth's Mightiest Heroes, the Fantastic Four, and the X-Men converge to face Victor von Doom. Stream the official trailers, character spotlights, and the essential MCU watch order until release day.",
} as const

export const isDoomsdayTakeoverActive = (now = Date.now()) =>
  now >= DOOMSDAY_EVENT.windowStartMs && now < DOOMSDAY_EVENT.windowEndMs
