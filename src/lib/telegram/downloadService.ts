import { cacheGetJson, cacheSetJson } from './redis.ts'
import { fetchDownloads } from './siteApi.ts'
import type { MediaType } from './slug.ts'
import type { DownloadPayload } from './types.ts'

export const DOWNLOAD_CACHE_TTL_SECONDS = 10 * 60

/**
 * Structured provider mirrors for a title, cached in Redis so the provider
 * menu and mirror-list steps don't refetch on every button tap.
 */
export const getDownloadPayload = async (
  mediaType: MediaType,
  id: number
): Promise<DownloadPayload> => {
  const key = `tg:downloads:${mediaType}:${id}`
  const cached = await cacheGetJson<DownloadPayload>(key)
  if (cached?.title && Array.isArray(cached.providers)) return cached

  const payload = await fetchDownloads(mediaType, id)
  await cacheSetJson(key, payload, DOWNLOAD_CACHE_TTL_SECONDS)
  return payload
}
