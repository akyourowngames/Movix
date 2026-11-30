# Watch Party backend

Server-created rooms, invite-token access, Realtime chat/reactions/presence,
host playback snapshots, and spoiler-safe scene notes.

## Architecture

```
 Browser                          Next.js routes (server)              Postgres (Supabase)
 ───────                          ───────────────────────              ───────────────────
 WatchPartyLauncher ──POST──────▶ /api/watch-party/rooms  ──rpc──▶ watch_party_create_room
   (raw token created server-side, only SHA-256 hash stored)

 WatchPartyRoom ──GET───────────▶ /rooms/[id]?t=token     ──rpc──▶ watch_party_resolve_invite
                ──POST──────────▶ /rooms/[id]/join        ──rpc──▶ watch_party_join_room
                ──POST──────────▶ /rooms/[id]/close       ──rpc──▶ watch_party_close_room

 useWatchParty  ──rpc────────────────────────────────────────────▶ send_message / add_comment /
   (browser, user JWT)                                               update_playback / touch_member
                ◀─Realtime (presence, broadcast, postgres_changes)──
```

- Table writes are **only** available through `SECURITY DEFINER` functions.
  Clients have `SELECT` (RLS-gated) and nothing else.
- The raw invite token never leaves the Node/Browser boundary in stored form.
  Routes hash it (`hashInviteToken`) and send the 64-char digest to Postgres.
- No service-role key is used by the watch party. All RPCs run as the caller
  (`auth.uid()`), so host/member checks are derived from the JWT.

## Migration steps

Apply the migration with the Supabase CLI or the SQL editor:

1. `supabase db push` (or paste
   `supabase/migrations/20261127050846_watch_party.sql` into the SQL editor,
   followed by `20261127051016_watch_party_playback_index.sql`).
2. The migration creates `watch_party_rooms`, `watch_party_members`,
   `watch_party_messages`, `watch_party_comments`, `watch_party_playback`,
   their indexes, RLS policies, RPCs, private-channel policies, and adds the four tables to the
   `supabase_realtime` publication.
3. Verify Realtime is enabled for the project (Dashboard → Database →
   Replication) and that `supabase_realtime` contains the watch party tables.
4. In Dashboard → Realtime → Settings, turn off **Allow public access** so
   clients cannot bypass private-channel authorization. This is project-wide;
   this app currently uses Realtime only for watch rooms. There are no new
   environment variables.

Existing order dependency: `20261115000000_user_library.sql` creates
`public.profiles`, which room creation reads for the host display name.

## Environment variables

None added. The feature uses the existing:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

`SUPABASE_SERVICE_ROLE_KEY` is **not** used here and must stay server-only.

## Routes

| Method | Route | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/api/watch-party/rooms` | required | Create room, return `inviteToken` + `invitePath` |
| GET | `/api/watch-party/rooms/[roomId]?t=token` | optional | Token-gated preview + `ok/expired/closed/full/invalid` |
| POST | `/api/watch-party/rooms/[roomId]/join` | required | Validate token, join room, return membership |
| POST | `/api/watch-party/rooms/[roomId]/close` | host | Close the room |

HTTP rate limits (per IP, in-memory):

| Route | Limit |
| --- | --- |
| create | 6 / min |
| preview | 60 / min |
| join | 30 / min |
| close | 10 / min |

Database rate limits (per user, enforced inside RPCs):

| Action | Limit |
| --- | --- |
| room creation | 10 / hour |
| joins | 20 / min |
| chat messages | 8 / 10 s and 40 / min |
| scene notes | 20 / min |

## Database objects

Tables:

- `watch_party_rooms` — context (TMDB id, media type, title, season, episode),
  `host_id`, `invite_token_hash`, `capacity`, `status`, `expires_at`.
- `watch_party_members` — `(room_id, user_id)`, `role`, `display_name`,
  `last_seen_at`. Capacity counts members seen in the last 2 minutes (host
  always counts).
- `watch_party_messages` — persisted chat, max 400 chars.
- `watch_party_comments` — timestamped scene notes, max 300 chars,
  `position_seconds` in `[0, 86400]`.
- `watch_party_playback` — last host-authored snapshot.

RPCs (all `SECURITY DEFINER`, `search_path = public`):

`watch_party_create_room`, `watch_party_resolve_invite`,
`watch_party_join_room`, `watch_party_send_message`,
`watch_party_add_comment`, `watch_party_list_comments`,
`watch_party_update_playback`, `watch_party_touch_member`,
`watch_party_close_room`, `watch_party_leave_room`,
`watch_party_is_member` and `watch_party_is_host` (policy helpers).

### RLS summary

| Table | SELECT | Writes |
| --- | --- | --- |
| rooms | members (`watch_party_is_member(id)`) | RPC only |
| members | members of the same room | RPC only |
| messages | members | RPC only |
| comments | members | RPC only |
| playback | members | RPC only (host) |

`watch_party_rooms.invite_token_hash` is excluded from the column grant, so it
is not readable via `select('*')` and is never returned by RPCs.

## Realtime contract

One channel per room: `watch-party:{roomId}`, presence keyed by `user.id`.
Presence payload is `{ user_id, display_name, online_at }`. **Role is never
taken from presence**; the UI compares `user_id` to `room.host_id`.

Channels are private. The `realtime.messages` policies allow members to read
room broadcasts and presence, members to send presence and reactions, and the
host alone to send playback and room-close broadcasts. Database chat and scene
notes remain RPC-backed and use Postgres Changes for delivery.

Postgres changes (RLS-filtered per subscriber):

- `watch_party_messages` INSERT
- `watch_party_comments` INSERT
- `watch_party_playback` UPDATE
- `watch_party_members` INSERT/UPDATE/DELETE

Ephemeral broadcasts:

- `reaction` → `{ emoji, user_id, display_name, at }` (no persistence)
- `playback` → `{ positionSeconds, isPlaying, at }` (host only)
- `room:closed`

### UI → transport seam (`src/lib/watchPartyProtocol.ts`)

`window` event `cinehindi:watch-party-action`, detail `{ roomId, action }`:

```ts
type WatchPartyAction =
  | { type: 'chat:send'; text: string }
  | { type: 'reaction:send'; emoji: string }
  | { type: 'playback:follow'; enabled: boolean }
  | { type: 'playback:sync'; positionSeconds: number }
  | { type: 'comment:add'; text: string; positionSeconds: number; spoilerSafe: boolean }
  | { type: 'room:close' }
```

### Transport → UI seam

`window` event `cinehindi:watch-party-event`, detail `{ roomId, event }`:

```ts
type WatchPartyServerEvent =
  | { type: 'room:ready'; room; membership; inviteUrl }
  | { type: 'room:status'; status; detail? }
  | { type: 'connection'; status; detail? }
  | { type: 'members'; members }
  | { type: 'chat:message'; message }
  | { type: 'reaction:received'; emoji; userId; displayName; at }
  | { type: 'comment:added'; comment }
  | { type: 'playback'; playback; source: 'snapshot' | 'broadcast' }
  | { type: 'room:closed' }
  | { type: 'error'; code; message }
```

Connection states surfaced to the UI: `idle`, `connecting`, `connected`,
`reconnecting`, `error`. Join states: `loading`, `needs_auth`, `joining`,
`ready`, `expired`, `closed`, `full`, `invalid`, `rate_limited`, `error`.

## Player adapter contract

```ts
type WatchPartyPlayerKind = 'seekable' | 'embed' | 'none'

interface WatchPartyPlayerAdapter {
  kind: 'seekable' | 'embed'
  getState(): { positionSeconds; isPlaying; durationSeconds; at }
  play(): void
  pause(): void
  seek(seconds: number): void
  subscribe(listener): () => void
  dispose?(): void
}
```

- `VideoPlayer` registers an adapter under the room id
  (`registerWatchPartyPlayer`).
- HLS/file streams (AniWaves, Anime Hindi via the resolver → `HLSPlayer`)
  register a `seekable` adapter and support real play/pause/seek sync.
- Third-party iframes register an `embed` adapter. The UI explicitly says sync
  is unavailable for them — **do not claim playback sync there**.

The transport:
- Host (`seekable` only) broadcasts position at most once per second and on
  play/pause/seek, and persists a snapshot on meaningful changes / every 10 s.
- Guests that follow the host seek/play/pause their `seekable` adapter.
- `playback:sync` and `playback:follow` act on the current snapshot.

### Still required for true playback sync

1. The host must be on a seekable provider (HLS). External iframes cannot
   report or receive playback state; this is a provider limitation.
2. For perfect drift correction, add periodic seek re-alignment thresholds once
   real HLS streams are available to verify against (current threshold ±1.5 s,
   broadcast ≥1 s).
3. Optional: a "resync" toast when a guest is more than N seconds off after
   buffering. Not implemented because it needs a live HLS fixture to validate.

## Spoiler-safe scene notes

- Initial read uses `watch_party_list_comments(room_id, max_position_seconds)`
  where the max is the viewer's current progress while spoiler-safe mode is on.
- The database returns only notes at or before that point plus
  `hidden_count`/`total`.
- Toggling "Show all" re-reads with `null` (reveal). Turning it back on re-reads
  with the current progress.
- Live inserts are filtered client-side against the current progress so a new
  note ahead of the viewer stays hidden until they reach it.
- Moving the slider re-reads from the server (debounced), pulling in newly
  unlocked notes. Playback advancing past the last loaded point also triggers a
  background re-read.

## Verification

- `npm test` — Node test runner; covers authorization derivation, invite token
  format/hash/entropy, spoiler filtering, message/comment/name/position
  validation, capacity/TTL bounds, and host-position extrapolation.
- `npx tsc --noEmit`
- `npm run lint`

## Known limitations

- Rooms do not auto-close at `expires_at`; RPCs reject expired rooms and the
  invite resolver reports `expired`. A scheduled cleanup job can delete expired
  rooms later.
- Member rows are not deleted on disconnect; presence drives the online badges
  and capacity only counts members seen in the last 2 minutes.
- `watch_party_rooms` is not on Realtime (to avoid exposing the token hash);
  host close is announced with a broadcast and persisted in the row.
