import { createServerSupabaseClient } from '@/lib/supabase/server'

export type DownloadMediaType = 'movie' | 'tv'

export interface DownloadLink {
  id: number
  resolution: string
  codec: string
  audioTrack: string
  fileSizeBytes: number
  checksum: string | null
  hostName: string
  durabilityRank: number
  urlB64: string
  verifiedAt: string | null
}

export interface CodecGroup {
  codec: string
  links: DownloadLink[]
}

export interface ResolutionGroup {
  resolution: string
  codecs: CodecGroup[]
}

const resolutionRank = (value: string) => {
  const match = value.match(/\d{3,4}/)
  return match ? Number(match[0]) : 0
}

export const groupDownloads = (links: DownloadLink[]): ResolutionGroup[] => {
  const byResolution = new Map<string, DownloadLink[]>()
  for (const link of links) {
    const bucket = byResolution.get(link.resolution)
    if (bucket) bucket.push(link)
    else byResolution.set(link.resolution, [link])
  }

  return Array.from(byResolution.entries())
    .sort(([a], [b]) => resolutionRank(b) - resolutionRank(a) || a.localeCompare(b))
    .map(([resolution, resolutionLinks]) => {
      const byCodec = new Map<string, DownloadLink[]>()
      for (const link of resolutionLinks) {
        const bucket = byCodec.get(link.codec)
        if (bucket) bucket.push(link)
        else byCodec.set(link.codec, [link])
      }

      const codecs = Array.from(byCodec.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([codec, codecLinks]) => ({
          codec,
          links: codecLinks.sort(
            (a, b) => a.durabilityRank - b.durabilityRank || a.hostName.localeCompare(b.hostName)
          ),
        }))

      return { resolution, codecs }
    })
}

export const getTitleDownloads = async (
  mediaType: DownloadMediaType,
  titleId: number
): Promise<DownloadLink[]> => {
  const supabase = createServerSupabaseClient()
  if (!supabase) return []

  const { data, error } = await supabase
    .from('downloads')
    .select(
      'id, resolution, codec, audio_track, file_size_bytes, checksum, host_id, url_b64, verified_at'
    )
    .eq('media_type', mediaType)
    .eq('title_id', titleId)
    .eq('status', 'ok')

  if (error || !data || data.length === 0) return []

  const hostIds = Array.from(new Set(data.map((row) => row.host_id)))
  const { data: hostRows } = await supabase
    .from('hosts')
    .select('id, name, durability_rank')
    .in('id', hostIds)

  const hosts = new Map((hostRows ?? []).map((host) => [host.id, host]))

  return data.map((row) => {
    const host = hosts.get(row.host_id)
    return {
      id: row.id,
      resolution: row.resolution,
      codec: row.codec,
      audioTrack: row.audio_track,
      fileSizeBytes: row.file_size_bytes,
      checksum: row.checksum,
      hostName: host?.name ?? 'Unknown host',
      durabilityRank: host?.durability_rank ?? 100,
      urlB64: row.url_b64,
      verifiedAt: row.verified_at,
    }
  })
}
