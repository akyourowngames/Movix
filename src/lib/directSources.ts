// Download providers: fetch every source in parallel and return the panels
// that actually have links (empty providers are dropped so the UI never shows
// a dead section). Provider order is a display preference, not a fallback
// chain — the user picks from all of them.

import { getHubDriveMirrors, type SourceMirror } from './hdhub4u'
import { getKatMovieMirrors } from './katmovie'
import { getDirectMirrors } from './nextdrive'
import { getWorldFree4uMirrors } from './worldfree4u'

export type ProviderId = 'hubdrive' | 'worldfree4u' | 'katmovie' | 'nextdrive'

export interface ProviderPanel {
  id: ProviderId
  name: string
  note: string
  mirrors: SourceMirror[]
  total: number
}

const panel = (
  id: ProviderId,
  name: string,
  note: string,
  result: { mirrors: SourceMirror[]; total: number }
): ProviderPanel | null =>
  result.mirrors.length > 0
    ? { id, name, note, mirrors: result.mirrors, total: result.total }
    : null

const asResult = (
  settled: PromiseSettledResult<{ mirrors: SourceMirror[]; total: number }>
): { mirrors: SourceMirror[]; total: number } =>
  settled.status === 'fulfilled' ? settled.value : { mirrors: [], total: 0 }

export const getDownloadProviders = async (
  name: string | null | undefined,
  year: string | number | null | undefined,
  options: { series?: boolean; imdbId?: string | null } = {}
): Promise<ProviderPanel[]> => {
  try {
    const [hub, worldfree, kat, nexdrive] = await Promise.allSettled([
      getHubDriveMirrors(name, year, options),
      getWorldFree4uMirrors(name, year, { series: options.series }),
      getKatMovieMirrors(name, year, { series: options.series }),
      getDirectMirrors(name, year, { series: options.series }).then((mirrors) => ({
        mirrors: mirrors.map((mirror) => ({
          provider: 'NextDrive' as const,
          quality: mirror.quality,
          sizeText: mirror.sizeText,
          sizeBytes: mirror.sizeBytes,
          url: mirror.url,
          meta: 'NextDrive · fast file server',
        })),
        total: mirrors.length,
      })),
    ])

    return [
      panel('hubdrive', 'HDHub4u', 'HubDrive · 10Gbps multi-backend', asResult(hub)),
      panel('worldfree4u', 'WorldFree4u', 'GDFlix network · 4 hosts per quality', asResult(worldfree)),
      panel('katmovie', 'KatMovieHD', 'GDFlix direct files', asResult(kat)),
      panel('nextdrive', 'NextDrive', 'Fast file server', asResult(nexdrive)),
    ].filter((entry): entry is ProviderPanel => entry !== null)
  } catch {
    return []
  }
}
