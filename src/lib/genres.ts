// TMDB genre helpers. The curated GENRES list marks the few genres that also
// ship as indexable landing pages (slug canonical, numeric id kept working).

export const GENRE_NAMES: Record<number, string> = {
  12: 'Adventure',
  14: 'Fantasy',
  16: 'Animation',
  18: 'Drama',
  27: 'Horror',
  28: 'Action',
  35: 'Comedy',
  36: 'History',
  37: 'Western',
  53: 'Thriller',
  80: 'Crime',
  99: 'Documentary',
  878: 'Sci-Fi',
  9648: 'Mystery',
  10402: 'Music',
  10749: 'Romance',
  10751: 'Family',
  10752: 'War',
  10759: 'Action & Adventure',
  10762: 'Kids',
  10763: 'News',
  10764: 'Reality',
  10765: 'Sci-Fi & Fantasy',
  10766: 'Soap',
  10767: 'Talk',
  10768: 'War & Politics',
  10770: 'TV Movie',
}

export const genreNamesFor = (ids: number[], limit = 3) =>
  ids
    .slice(0, limit)
    .map((id) => GENRE_NAMES[id])
    .filter(Boolean)

export interface GenreInfo {
  id: string
  slug: string
  name: string
  hindi: string
}

export const GENRES: GenreInfo[] = [
  { id: '28', slug: 'action', name: 'Action', hindi: 'एक्शन' },
  { id: '18', slug: 'drama', name: 'Drama', hindi: 'ड्रामा' },
  { id: '35', slug: 'comedy', name: 'Comedy', hindi: 'कॉमेडी' },
  { id: '53', slug: 'thriller', name: 'Thriller', hindi: 'थ्रिलर' },
  { id: '10749', slug: 'romance', name: 'Romance', hindi: 'रोमांस' },
  { id: '27', slug: 'horror', name: 'Horror', hindi: 'हॉरर' },
]

export const genreByKey = (key: string): GenreInfo | null =>
  GENRES.find((genre) => genre.id === key || genre.slug === key) ?? null

export const genreByTmdbId = (id: number | string): GenreInfo | null =>
  GENRES.find((genre) => genre.id === String(id)) ?? null

export const genrePath = (genre: GenreInfo): string => `/genre/${genre.slug}`
