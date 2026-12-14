// Download source chain: HDHub4u/hubdrive first, NextDrive as fallback.

import { getHubDriveMirrors, type DownloadProvider, type SourceMirror } from './hdhub4u'
import { getDirectMirrors } from './nextdrive'

export interface MirrorChain {
  provider: DownloadProvider | null
  mirrors: SourceMirror[]
  total: number
  truncated: boolean
}

const EMPTY_CHAIN: MirrorChain = { provider: null, mirrors: [], total: 0, truncated: false }

export const getDownloadMirrors = async (
  name: string | null | undefined,
  year: string | number | null | undefined,
  options: { series?: boolean; imdbId?: string | null } = {}
): Promise<MirrorChain> => {
  try {
    const hub = await getHubDriveMirrors(name, year, options)
    if (hub.mirrors.length > 0) {
      return {
        provider: 'HubDrive',
        mirrors: hub.mirrors,
        total: hub.total,
        truncated: hub.total > hub.mirrors.length,
      }
    }

    const nexdrive = await getDirectMirrors(name, year, { series: options.series })
    if (nexdrive.length > 0) {
      return {
        provider: 'NextDrive',
        mirrors: nexdrive.map((mirror) => ({
          provider: 'NextDrive' as const,
          quality: mirror.quality,
          sizeText: mirror.sizeText,
          sizeBytes: mirror.sizeBytes,
          url: mirror.url,
          meta: 'NextDrive · fast file server',
        })),
        total: nexdrive.length,
        truncated: false,
      }
    }

    return EMPTY_CHAIN
  } catch {
    return EMPTY_CHAIN
  }
}
