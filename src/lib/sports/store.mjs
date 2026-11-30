import path from 'node:path';
import {
  mkdir,
  open,
  readFile,
  rename,
  rm,
  stat,
  unlink,
} from 'node:fs/promises';

const DATA_DIR = path.join(process.cwd(), '.data');
const STORE_FILE = 'sports-feed.json';
const LOCK_FILE = 'sports-feed.lock';
const LOCK_STALE_MS = 10 * 60 * 1000;

export const SPORTS_STORE_PATH = path.join(DATA_DIR, STORE_FILE);
export const SPORTS_LOCK_PATH = path.join(DATA_DIR, LOCK_FILE);

export async function readSportsStore() {
  try {
    const raw = await readFile(SPORTS_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const events = Array.isArray(parsed) ? parsed : parsed?.events;

    if (!Array.isArray(events)) {
      console.error(`[sports-feed] store at ${SPORTS_STORE_PATH} has no events array`);
      return null;
    }

    return {
      version: Array.isArray(parsed) ? 1 : Number(parsed.version) || 1,
      generated_at: Array.isArray(parsed) ? null : parsed.generated_at ?? null,
      events,
    };
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error(`[sports-feed] read failed: ${error.message}`);
    }
    return null;
  }
}

export async function writeSportsStore(events) {
  if (!Array.isArray(events) || events.length === 0) {
    return { written: false, reason: 'empty_feed' };
  }

  await mkdir(DATA_DIR, { recursive: true });

  const payload = `${JSON.stringify(
    {
      version: 1,
      generated_at: new Date().toISOString(),
      count: events.length,
      events,
    },
    null,
    2,
  )}\n`;
  const tempPath = `${SPORTS_STORE_PATH}.${process.pid}.${Date.now()}.tmp`;

  let handle;
  try {
    handle = await open(tempPath, 'w');
    await handle.writeFile(payload, 'utf8');
    await handle.sync();
    await handle.close();
    handle = null;
    await rename(tempPath, SPORTS_STORE_PATH);
    return { written: true, path: SPORTS_STORE_PATH, count: events.length };
  } catch (error) {
    if (handle) await handle.close().catch(() => {});
    await rm(tempPath, { force: true }).catch(() => {});
    throw error;
  }
}

export async function acquireSportsLock() {
  await mkdir(DATA_DIR, { recursive: true });

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const handle = await open(SPORTS_LOCK_PATH, 'wx');
      await handle.writeFile(
        `${JSON.stringify({ pid: process.pid, started_at: new Date().toISOString() })}\n`,
        'utf8',
      );
      await handle.close();

      let released = false;
      return {
        path: SPORTS_LOCK_PATH,
        async release() {
          if (released) return;
          released = true;
          await unlink(SPORTS_LOCK_PATH).catch(() => {});
        },
      };
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;

      const info = await stat(SPORTS_LOCK_PATH).catch(() => null);
      if (!info) continue;

      const ageMs = Date.now() - info.mtimeMs;
      if (ageMs > LOCK_STALE_MS) {
        console.warn(
          `[sports-feed] stale lock (${Math.round(ageMs / 1000)}s) at ${SPORTS_LOCK_PATH}; taking over`,
        );
        await unlink(SPORTS_LOCK_PATH).catch(() => {});
        continue;
      }

      return null;
    }
  }

  return null;
}
