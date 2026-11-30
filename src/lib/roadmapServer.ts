import { createServerSupabaseClient } from '@/lib/supabase/server'
import type { RoadmapPayload } from '@/lib/roadmap'

interface RoadmapQuery {
  fingerprint?: string | null
  status?: string | null
  releaseId?: string | null
  limit?: number
}

/** Server-side roadmap read; returns null when unavailable so pages can hide the section. */
export const fetchRoadmap = async (query: RoadmapQuery = {}): Promise<RoadmapPayload | null> => {
  const supabase = createServerSupabaseClient()
  if (!supabase) return null

  try {
    const { data, error } = await supabase.rpc('roadmap_list', {
      p_limit: query.limit ?? 50,
      p_fingerprint: query.fingerprint ?? null,
      p_status: query.status ?? null,
      p_release_id: query.releaseId ?? null,
    })
    if (error || !data) return null

    const payload = data as unknown as RoadmapPayload
    if (!payload || !Array.isArray(payload.items)) return null
    return {
      items: payload.items.map((item) => ({
        ...item,
        vote_count: Number(item.vote_count) || 0,
        voted: Boolean(item.voted),
      })),
      counts: {
        planned: Number(payload.counts?.planned) || 0,
        in_progress: Number(payload.counts?.in_progress) || 0,
        shipped: Number(payload.counts?.shipped) || 0,
      },
    }
  } catch {
    return null
  }
}
