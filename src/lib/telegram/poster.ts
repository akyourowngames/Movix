import sharp from 'sharp'

export const POSTER_MAX_WIDTH = 1080
export const POSTER_MAX_BYTES = 10 * 1024 * 1024
const POSTER_TIMEOUT_MS = 9_000
const MAX_SOURCE_BYTES = 25 * 1024 * 1024

export class PosterUnavailableError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PosterUnavailableError'
  }
}

export interface PreparedPoster {
  buffer: Buffer
  filename: string
  width: number
  height: number
  bytes: number
}

const fetchPoster = async (posterUrl: string): Promise<Buffer> => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), POSTER_TIMEOUT_MS)
  try {
    const response = await fetch(posterUrl, {
      signal: controller.signal,
      headers: { accept: 'image/jpeg,image/webp,image/png,image/*;q=0.8' },
      cache: 'no-store',
    })
    if (!response.ok) throw new PosterUnavailableError(`Poster responded ${response.status}`)
    const contentType = (response.headers.get('content-type') || '').toLowerCase()
    if (contentType && !contentType.startsWith('image/')) {
      throw new PosterUnavailableError(`Poster content-type is ${contentType}`)
    }
    const contentLength = Number(response.headers.get('content-length') || 0)
    if (contentLength > MAX_SOURCE_BYTES) {
      throw new PosterUnavailableError('Poster source is too large')
    }
    const buffer = Buffer.from(await response.arrayBuffer())
    if (buffer.byteLength === 0) throw new PosterUnavailableError('Poster is empty')
    return buffer
  } catch (error) {
    if (error instanceof PosterUnavailableError) throw error
    throw new PosterUnavailableError((error as Error)?.message || 'Poster fetch failed')
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Fetches a poster, resizes it to at most 1080px wide (never upscales), and
 * encodes a JPEG under 10MB. Throws PosterUnavailableError so callers fall
 * back to a text card with the same caption and buttons.
 */
export const preparePoster = async (posterUrl: string | null | undefined): Promise<PreparedPoster> => {
  if (!posterUrl || !/^https?:\/\//i.test(posterUrl)) {
    throw new PosterUnavailableError('No poster URL')
  }
  const source = await fetchPoster(posterUrl)

  const attempts: Array<{ width: number; quality: number }> = [
    { width: POSTER_MAX_WIDTH, quality: 82 },
    { width: POSTER_MAX_WIDTH, quality: 68 },
    { width: POSTER_MAX_WIDTH, quality: 52 },
    { width: 900, quality: 50 },
    { width: 720, quality: 44 },
  ]

  for (const attempt of attempts) {
    try {
      const { data, info } = await sharp(source, { failOn: 'none' })
        .rotate()
        .resize({ width: attempt.width, withoutEnlargement: true })
        .flatten({ background: '#0a0a0b' })
        .jpeg({ quality: attempt.quality, mozjpeg: true })
        .toBuffer({ resolveWithObject: true })

      if (data.byteLength <= POSTER_MAX_BYTES) {
        return {
          buffer: data,
          filename: 'poster.jpg',
          width: info.width,
          height: info.height,
          bytes: data.byteLength,
        }
      }
    } catch (error) {
      throw new PosterUnavailableError(`Poster processing failed: ${(error as Error)?.message || 'unknown'}`)
    }
  }

  throw new PosterUnavailableError('Poster could not be compressed below 10MB')
}
