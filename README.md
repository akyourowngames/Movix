<p align="center">
  <img src="./public/assets/cinema-reel-cityscape.webp" alt="CineHindi — cinematic movie discovery" width="100%" />
</p>

<h1 align="center">🎬 CineHindi</h1>

<p align="center">
  <b>Discover. Watchlist. Resume. Repeat.</b><br/>
  A cinematic movie &amp; web-series discovery app with Hindi-first anime failover,
  synced libraries, resumes, trailers and personal recommendations.
</p>

<p align="center">
  <a href="https://cine-hindi.vercel.app">
    <img src="https://img.shields.io/badge/▶_Open_CineHindi-FFB000?style=for-the-badge&logo=vercel&logoColor=black" alt="Live demo" />
  </a>
  <a href="https://github.com/akyourowngames/Movix/stargazers">
    <img src="https://img.shields.io/github/stars/akyourowngames/Movix?style=for-the-badge&logo=github&color=FFB000" alt="GitHub stars" />
  </a>
  <a href="https://github.com/akyourowngames/Movix/network/members">
    <img src="https://img.shields.io/github/forks/akyourowngames/Movix?style=for-the-badge&logo=github&color=8B5CF6" alt="GitHub forks" />
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-14-000000?style=flat-square&logo=next.js&logoColor=white" alt="Next.js 14" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 18" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Supabase-Auth_+_Postgres-3ECF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/TMDB-API-01B4E4?style=flat-square&logo=themoviedatabase&logoColor=white" alt="TMDB" />
  <img src="https://img.shields.io/badge/HLS.js-Streaming-orange?style=flat-square" alt="HLS.js" />
  <img src="https://img.shields.io/badge/Deployed_on-Vercel-000000?style=flat-square&logo=vercel&logoColor=white" alt="Vercel" />
</p>

<p align="center">
  <img src="https://img.shields.io/github/last-commit/akyourowngames/Movix?style=flat-square&color=FFB000" alt="Last commit" />
  <img src="https://img.shields.io/github/repo-size/akyourowngames/Movix?style=flat-square&color=8B5CF6" alt="Repo size" />
  <a href="https://cine-hindi.vercel.app"><img src="https://img.shields.io/website?url=https%3A%2F%2Fcine-hindi.vercel.app&style=flat-square&color=3ECF8E" alt="Website status" /></a>
</p>

---

## ✨ Why CineHindi?

CineHindi is **guest-first**: open it and start watching. No signup wall, no empty dashboard. If you want your library everywhere, sign in and your local history, likes, watchlist and resume points merge into Supabase.

It was built around one idea: **discovery should feel cinematic, and playback should fail over quietly**.

- 🎯 **Hindi-first discovery** — Bollywood, South Indian, Indian web series, Hollywood, K-dramas and anime in one catalogue.
- 🍿 **One-button Hindi anime** — the **Anime Hindi** server tries Hindidub first, verifies the source, then falls back to HDAnime automatically.
- ▶️ **Continue Playing on home** — guests and signed-in users resume the exact title/episode **and the same playback server**.
- 🔄 **Daily recommendations** — quality-band rotation and changing source pages keep the feed from freezing on the same titles.
- 🎬 **Re:ANIME anime resolver** — maps a TMDB title to its AniList entry, resolves the exact season/episode, and plays the sub/dub stream from Re:ANIME's FlixCloud player.
- 🗂️ **AniList anime seasons** — anime season and episode counts come from AniList, so JJK and Bleach are not collapsed into TMDB’s merged seasons.
- 🔁 **Multi-server playback** — HLS.js + embed fallbacks with per-server hints and mobile-friendly defaults.
- 📺 **Episode resume** — TV pages remember the last season and episode you opened.
- 🧠 **Personal recommendations** — “For You” and “Because You Watched …” rows built from genre affinity, recency and language preference.
- 🎞️ **YouTube trailers** — official trailer modal with language chips and a clean in-app player.
- 🌐 **Hindi / English search** — language-aware TMDB queries that keep Japanese and Devanagari titles out of the wrong UI.
- 🔐 **Real accounts, real sync** — Supabase Auth, Postgres and row-level security.
- 📊 **Live analytics** — active users, total accounts, anonymous visitors and pageviews, with dedupe.
- 🚀 **SEO built in** — canonical URLs, Open Graph/Twitter images, JSON-LD, sitemap and robots rules.

> **Live:** [cine-hindi.vercel.app](https://cine-hindi.vercel.app)  
> **Repo:** [github.com/akyourowngames/Movix](https://github.com/akyourowngames/Movix)

---

## 📸 Screenshots

<p align="center">
  <img src="./public/screenshots/home.png" alt="CineHindi home — cinematic discovery rows" width="92%" />
</p>

| 🎬 Anime Hindi server | 🎥 Movie detail |
| --- | --- |
| ![Anime Hindi](./public/screenshots/anime-hindi.png) | ![Movie detail](./public/screenshots/movie.png) |

| 📺 TV resume & episodes | 👤 Synced profile |
| --- | --- |
| ![TV resume](./public/screenshots/tv.png) | ![Profile](./public/screenshots/profile.png) |

<details>
<summary><b>🖼️ More screenshots</b></summary>

| Browse | Search |
| --- | --- |
| ![Browse](./public/screenshots/browse.png) | ![Search](./public/screenshots/search.png) |

| Anime catalogue | Home categories |
| --- | --- |
| ![Anime catalogue](./public/screenshots/browse-anime.png) | ![Home categories](./public/screenshots/home-categories.png) |

| Watchlist | Sign in |
| --- | --- |
| ![Watchlist](./public/screenshots/profile-watchlist.png) | ![Sign in](./public/screenshots/login.png) |

<p align="center">
  <img src="./public/screenshots/browse-mobile.png" alt="CineHindi on mobile" width="360" />
</p>

</details>

---

## 🧭 Architecture

```mermaid
flowchart TB
    subgraph Client["🖥️ Client"]
        UI["Next.js App Router<br/>React 18 · Tailwind · Framer Motion"]
        PLAYER["Playback surface<br/>HLS.js + iframe fallbacks"]
        PROFILE["Guest library<br/>localStorage + listener store"]
    end

    subgraph Server["⚙️ Next.js Route Handlers"]
        CATALOG["Catalog + TMDB proxy"]
        SEARCH["Language-aware search"]
        REC["Recommendation engine"]
        ANIME["Anime Hindi resolver<br/>source probe + failover"]
        PULSE["Analytics pulse<br/>dedupe + bot filter"]
    end

    subgraph Data["☁️ Data & Services"]
        TMDB[("TMDB API")]
        SB[("Supabase<br/>Auth · Postgres · RLS")]
        HINDIDUB["Hindidub"]
        HDANIME["HDAnime"]
    end

    UI --> CATALOG --> TMDB
    UI --> SEARCH --> TMDB
    UI --> REC --> TMDB
    UI --> PROFILE
    PROFILE -->|sign in + merge| SB
    PLAYER --> ANIME
    ANIME -->|1 · try first| HINDIDUB
    ANIME -->|2 · verified fallback| HDANIME
    UI -->|trailers / metadata| TMDB
    UI -->|watch history / watchlist / resume| SB
    PULSE --> SB
```

### 🗂️ Project organization

```text
src/
├── app/
│   ├── page.tsx                 # cinematic home
│   ├── browse/                  # category + genre rows
│   ├── search/                  # live search (Hindi / English)
│   ├── movie/[id]/              # movie detail + trailer + player
│   ├── tv/[id]/                 # seasons, episodes, resume + player
│   ├── profile/                 # library, watchlist, likes
│   ├── admin/analytics/         # live analytics dashboard
│   └── api/
│       ├── anime-hindi/         # one-button Hindi anime resolver
│       ├── reanime/             # Re:ANIME episode/server resolver
│       ├── catalog/             # TMDB catalogue
│       ├── search/              # language-aware search
│       ├── recommend/           # personal recommendations
│       ├── season/              # episode lists
│       └── pulse/               # first-party analytics
├── components/                  # player, cards, nav, auth, rows
├── lib/
│   ├── tmdb.ts                  # TMDB client + caching
│   ├── recommend.ts             # scoring engine
│   ├── hindiAnime.ts            # Hindidub → HDAnime failover
│   ├── safeUrl.ts               # public-URL / SSRF checks
│   ├── cloud.ts                 # Supabase reads/writes + merge
│   └── supabase/                # browser/server clients + DB types
├── hooks/useLocalProfile.ts     # guest library store
└── supabase/migrations/         # schema, RLS, analytics
```

---

## 🧰 Tech stack

| Layer | Choice |
| --- | --- |
| **Framework** | Next.js 14 — App Router + Route Handlers |
| **Language** | TypeScript 5 |
| **UI** | React 18, Tailwind CSS, shadcn-style primitives, Framer Motion |
| **Data** | TMDB catalogue + AniList anime seasons |
| **Auth & DB** | Supabase Auth, Postgres, row-level security |
| **Playback** | HLS.js, multi-source iframe fallbacks, Anime Hindi resolver |
| **Analytics** | First-party cookies + Supabase RPCs |
| **Deployment** | Vercel |

---

## 🚀 Getting started

```bash
git clone https://github.com/akyourowngames/Movix.git
cd Movix
npm install
cp .env.example .env.local
```

### Environment

```env
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_TMDB_KEY=your-tmdb-v3-api-key
NEXT_PUBLIC_TMDB_READ_TOKEN=your-tmdb-v4-read-token
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-publishable-or-anon-key
```

TMDB is required. Supabase is optional — without it the app runs in guest-only mode.

```bash
npm run dev       # http://localhost:3000
npm run lint      # ESLint
npm run build     # production build
npm run start     # production server
```

### 🗄️ Supabase setup

1. Create a project at [supabase.com](https://supabase.com).
2. Apply the migrations in [`supabase/migrations/`](./supabase/migrations) (`supabase db push` or paste into the SQL editor).
3. In **Authentication → URL Configuration**, set the Site URL and add:
   - `http://localhost:3000/auth/callback`
   - `https://your-domain.com/auth/callback`
4. Copy the project URL and publishable/anon key into `.env.local` and Vercel.

The schema includes `profiles`, `watch_history`, `watchlist`, `likes`, `playback`, analytics tables, RLS policies and the signup trigger.

### ☁️ Deploy

Import the repo into Vercel, add the environment variables, and deploy. No database connection string is needed in the app — all access goes through Supabase with RLS.

---

## 🔌 API routes

| Route | Purpose |
| --- | --- |
| `GET /api/catalog` | Catalogue rows by category / type |
| `GET /api/search?q=&limit=&lang=hi\|en` | Language-aware TMDB search; `limit` (max 20) returns card-ready Telegram fields |
| `POST /api/telegram` | grammY webhook for the CineHindi Telegram bot |
| `GET /api/telegram/health` | Hourly Vercel Schedule health ping; checks Upstash |
| `GET /api/telegram/title?slug=\|media=&id=` | Resolve a Telegram card by slug or TMDB id |
| `GET /api/telegram/downloads?media=&id=` | Structured direct mirrors from HDHub4u, WorldFree4u, KatMovieHD and NextDrive |
| `GET /api/telegram/channel` | Daily channel drop (cron-authorised, trending title) |
| `GET /watch/{slug}` · `GET /download/{slug}` | Attribution redirects to the title/download page |
| `GET /api/season?tv=&season=` | Season episode list |
| `GET /api/recommend` | Personal recommendation scoring |
| `GET /api/anime-hindi?type=&tmdbId=&season=&episode=` | One-button Hindi anime resolver |
| `GET /api/reanime?type=&tmdbId=&season=&episode=` | Re:ANIME (FlixCloud) anime resolver |
| `POST /api/pulse` | First-party analytics heartbeat |
| `GET /api/admin/analytics` | Admin analytics overview |

`/api/anime-hindi` tries **Hindidub** first, checks the top sources, then falls back to **HDAnime**. It caches results for five minutes, rate-limits requests, and only accepts public HTTPS embed URLs.

`/api/reanime` maps the TMDB title to an AniList id (ani.zip, with an AniList search fallback for later seasons), requests the episode from Re:ANIME, and returns the sub HD server's FlixCloud embed.

---

### 🤖 Telegram search bot

`@cinehinid_bot` lets people search the CineHindi catalogue and get straight to a watch or download link. It is a grammY bot behind a Next.js App Router webhook at `/api/telegram` (Vercel, Node runtime), with Upstash Redis for cache, rate limits and stats. It has no database of its own: cards are built from the site's `/api/search?q={query}&limit=8` and `/api/telegram/title` APIs.

| Command | Who | What it does |
| --- | --- | --- |
| `/start` | Everyone | One-line intro + prompt to type a film name. `?start={slug}` deep links resolve the title and show its card immediately. |
| `/help` | Everyone | Search tips, inline-mode usage and a link to the site. |
| `/random` | Everyone | Shows one title from the site's trending row. |
| `/missing` | `ADMIN_IDS` | Top 20 zero-result queries from the last 30 days (from the Redis sorted set). |
| `/stats` | `ADMIN_IDS` | Searches today (IST), cards sent, watch clicks, download clicks. |
| `/push [title]` | `ADMIN_IDS` | Pushes the best match (or a fresh trending title with no argument) to the channel immediately. |

**Required environment variables**

```env
TG_TOKEN=123456:bot-token-from-BotFather
TG_WEBHOOK_SECRET=generate-with-openssl-rand-hex-32
SITE=https://cine-hindi.vercel.app
REDIS_URL=https://default:<upstash-rest-token>@<your-db>.upstash.io
ADMIN_IDS=9291261808
```

- `TG_WEBHOOK_SECRET` is 1–256 chars of `[A-Za-z0-9_-]`. Every `POST /api/telegram` compares `X-Telegram-Bot-Api-Secret-Token` in constant time and rejects mismatches with `401`.
- `SITE` is the public origin the bot links to and calls for `/api/search`, `/api/catalog` and `/api/telegram/title`.
- `REDIS_URL` accepts an Upstash **REST** URL, optionally with the token embedded as `https://default:<token>@host.upstash.io`; or use `REDIS_TOKEN` beside a plain REST URL. On Vercel, the Upstash for Redis integration injects `KV_REST_API_URL` + `KV_REST_API_TOKEN` automatically and those are honoured too (the integration's `rediss://` `REDIS_URL` still works because the REST pair is preferred).
- Optional: `TG_CHANNEL_ID` (defaults to `@cinehindi_official`) and `CRON_SECRET` (Vercel cron bearer secret). When `CRON_SECRET` is unset, `/api/telegram/channel` accepts requests bearing Vercel Cron's `vercel-cron/1.0` user agent plus `x-vercel-cron-schedule` header (or `Authorization: Bearer $CRON_SECRET` when set).
- Scheduling: Vercel's legacy Cron Jobs on Hobby reject sub-daily expressions, so the daily `/api/telegram/channel` drop (03:30 UTC = 09:00 IST) uses `crons`, while the hourly `/api/telegram/health` ping uses Vercel **Schedules** (`schedules.telegram-health-hourly`, `0 * * * *`), which supports hourly on Hobby (15-minute minimum).

**Deploy / enable**

1. Provision Upstash Redis (Vercel Marketplace → Upstash for Redis) and set the env vars above in Vercel Production/Preview.
2. Deploy `main`. The crons and all routes ship with the app.
3. Run the one-off webhook script locally (it reads `.env.local`, registers `https://$SITE/api/telegram` with `secret_token`, sets the public command menu, and prints webhook + inline-mode status):
   ```bash
   SITE=https://cine-hindi.vercel.app npm run telegram:webhook
   ```
4. In **@BotFather → `/setinline` → `@cinehinid_bot`**, enable inline mode with a placeholder such as `Search CineHindi films…` (Telegram has no Bot API call for this switch).
5. Keep the bot an admin in `@cinehindi_official` with post rights for daily channel cards and `/push`.
6. Add `@cinehinid_bot` to the linked discussion group (**Cinehindi Request**) and promote it to admin with **Delete Messages**. Admin status lets it read every message (no @mention needed) and clean up the chat. In @BotFather, `/setprivacy` → Disable is also recommended; if the bot was **already in the group when you changed privacy**, remove it from the group and add it again (Telegram caches the privacy setting at join time), then re-promote.

**Search flow**

1. Non-command text is trimmed, lowercased, punctuation-stripped (Unicode letters/marks kept for Hindi), collapsed and capped at 100 chars.
2. Upstash sliding-window limit: **20 searches per user per minute**; a throttled user gets one short reply.
3. Redis cache keyed by the normalized query (10 min TTL, hits and misses). On miss the bot calls `GET {SITE}/api/search?q={query}&limit=8` with an internal header so the site's public rate limit doesn't throttle bot traffic.
4. Candidates are scored with RapidFuzz-compatible `token_set_ratio` (fuzzball) against `title`, `original_title` and `transliterated_title` (Devanagari is transliterated phonetically), ranked by **score → popularity → year**.
5. `> 70` sends the top card; `45–70` sends `Closest matches —` with up to 5 numbered alternates; `< 45` sends `Nothing for "{query}" yet.` with a **Search on the site** button and logs `{query, user_id, timestamp}` to the `tg:missing` Redis sorted set.

**Card + inline mode**

- `sendPhoto` uploads the poster resized to **1080px wide** as a JPEG (never upscaled, hard 10MB ceiling, sharp). A 404/failed poster or rejected photo falls back to `sendMessage` with the identical HTML caption and keyboard.
- Caption: `<b>{title}</b> ({year})` / `{languages} · {quality} · {runtime}` / one-line tagline (≤120 chars) / up to 3 genres.
- Keyboard: two rows — `[▶ Watch now] [⬇ Download]` then `[More like this] [Share]`. Watch opens `{SITE}/watch/{slug}` with `utm_source=telegram&utm_medium=bot`; Share uses `t.me/share/url?url=…`; More like this repeats the search with the primary genre.
- **Download stays inside Telegram**: `⬇ Download` opens a provider menu (`NextDrive`, `HDHub4u`, `WorldFree4u`, `KatMovieHD` — only sources that returned mirrors), backed by `/api/telegram/downloads` and cached in Redis for 10 minutes. Tapping a source replies with direct mirror URL buttons (`1080p · 2.4GB`, …) instead of sending users to the CineHindi download page. No mirrors → a `▶ Watch now` button.
- **Instant request deletion + 20-second bot replies (everything outside the channel)**: in private chats and the discussion group, every incoming human message (text, media, commands, forwards) is deleted **immediately** on receipt, and every bot reply — cards, alternates, not-found, download menus, `/help`, `/start`, admin replies, errors — is deleted after **20 seconds** via `deleteMessage` using `waitUntil` from `@vercel/functions` (webhook `maxDuration = 60`). **Channel posts are never auto-deleted** (daily drops and `/push` stay in `@cinehindi_official` for the owner to manage). Channel auto-forwards, channel-identity posts (`sender_chat` / 777000) and other bots' messages (captcha/welcome) are never searched or deleted; inline-mode messages cannot be deleted through the Bot API.
- **Discussion group mode (Cinehindi Request)**: being a group admin means bare titles work without mentioning the bot. Anonymous-admin messages (“Send anonymously…”, `sender_chat` = the group itself) are treated as normal requests; channel-identity posts / linked-channel auto-forwards (`sender_chat` = the channel, `777000`) stay protected. A group gate ignores greetings/small talk (`hi`, `thanks`, `good morning`, …), links, `@mentions`, promo phrases, phone numbers, channel forwards, messages sent via bots and channel auto-forwards. A genuine title query is searched normally; if no title matches, the group stays silent (no “Nothing for…” noise) while the request message is deleted instantly. Close matches still post alternates.
- Inline queries return up to 20 `InlineQueryResultPhoto` items (10 per page with `next_offset`, `cache_time: 300`, `is_personal: false`, `id = slug`, `thumb_url = poster`). Inline results are cached 5 minutes; tapping Download on an inline card edits its caption into the provider/mirror buttons.
- `/watch/{slug}` redirects to the real title page and bumps watch clicks when the UTM tags match Telegram. Download clicks are counted when `⬇ Download` is tapped; the legacy `/download/{slug}` redirect remains for compatibility.

**Channel drops**

The `03:30 UTC` cron picks a trending title not posted in the last 14 days, sends the same card to `TG_CHANNEL_ID`, and records it in Redis; a day-lock keeps retries idempotent. Admins can post on demand with `/push` or `/push <title>`. Channel posts never auto-delete. Errors never leave a spinner hanging: site failures reply `Search is briefly down, try the site` with a site button, and every callback/inline query is answered.

**Discussion group moderation (Cinehindi Request)**

The bot itself handles film search and instant request deletion + 20s reply cleanup; add these to keep chat/spam/promos under control:

1. **Telegram built-in controls** (no bot): Group Settings → enable **Approve New Members** if open to public; Permissions → restrict **Send links** / **Forward messages** for regular members; enable **Slow Mode** (e.g. 10–30s); turn on **Aggressive Anti-Spam** if available; pin a rules message.
2. **Rose — `@MissRose_bot`** (free, rules/moderation): add to the group and promote to admin. In the group, open `/help` for its menu; typical setup: `/setwelcome …`, `/setflood 5`, `/setfloodmode mute 1h`, `/lock links`, `/lock forward`, `/addblocklist <word>`, `/captcha on`.
3. **Shieldy — `@shieldy_bot`** (free, open source captcha gate): add and promote to admin with **Delete messages** + **Ban users**. Send `/shieldy` (or `/help`) in the group and configure `/captcha`, `/timeLimit`, `/greeting`, `/cas` (Combot Anti-Spam), `/restrict`.
4. Optional: **Combot — `@combot`** for analytics + moderation (paid tiers), **Group Help — `@GroupHelpBot`** for a huge free toggle set, or **collony.ai** for AI scam detection. Run Shieldy + Rose together; avoid stacking two bots with identical auto-delete duties.

**Tests**

```bash
npm run test:telegram
```

Covers normalization/transliteration, scoring thresholds and tie-breaks, caption/keyboard URLs, poster compression + 404 fallback, download provider menus + direct mirror links, instant user-message deletion + 20-second reply scheduling (chats/groups only, never channel), discussion-group search without mentions + spam/chat gate + channel-origin protection, mocked end-to-end command/search/inline/callback flows, site-down replies and admin gating.

---

## 🔐 Security & reliability

- Supabase RLS keeps every user row scoped to `auth.uid()`.
- Auth callbacks validate the `next` path before redirecting.
- API routes are rate-limited; analytics heartbeats are deduped.
- The Hindi anime resolver validates public URLs and blocks private/internal hosts.
- Security headers: HSTS, `X-Content-Type-Options`, `X-Frame-Options`, Referrer-Policy and Permissions-Policy.
- Guest data lives in `localStorage`; account data is merged on first sign-in.

> Playback runs through third-party iframe providers. Resume is tracked at the **episode level**, not to the exact second.

---

## 📊 Analytics

The admin dashboard at [`/admin/analytics`](https://cine-hindi.vercel.app/admin/analytics) shows:

- 👥 Active users (5-minute / 30-minute windows)
- 🧑‍🤝‍🧑 Total accounts
- 🕵️ Anonymous visitors
- 📈 Pageviews and top pages
- ⏱️ Session heartbeats with idle cutoff and pageview dedupe

Analytics uses first-party HttpOnly cookies (`ch_vid`, `ch_sid`) instead of a third-party script.

---

## 🗺️ Roadmap

- [x] Guest-first local library
- [x] Optional Supabase accounts + cloud sync
- [x] Episode-level resume
- [x] Personal recommendation engine
- [x] YouTube trailers
- [x] Language-aware Hindi / English search
- [x] Hindi anime one-button failover
- [x] Live analytics dashboard
- [x] Security headers + rate limiting
- [ ] Position-based resume (waiting on player time events)
- [ ] OAuth providers (Google / GitHub)
- [ ] Automated tests for auth, sync merge and resume selection

---

## 📚 Docs

- [Account setup](./docs/ACCOUNT_SETUP.md)
- [SEO & launch playbook](./docs/SEO_OUTREACH.md)
- [Agent project notes](./docs/agent/STATE.md)

---

## 👤 Author

**Krish Verma** — [@akyourowngames](https://github.com/akyourowngames)

Full-stack developer. Built CineHindi end to end: product design, Next.js architecture, Supabase auth and sync, the recommendation engine, the Hindi anime resolver and the cinematic UI.

- 🐙 GitHub: [github.com/akyourowngames](https://github.com/akyourowngames)
- 💻 Source: [github.com/akyourowngames/Movix](https://github.com/akyourowngames/Movix)
- 🌐 Live: [cine-hindi.vercel.app](https://cine-hindi.vercel.app)
- ℹ️ About: [cine-hindi.vercel.app/about](https://cine-hindi.vercel.app/about)

<p align="center">
  <b>⭐ If CineHindi helped you or sparked an idea, star the repo.</b>
</p>
