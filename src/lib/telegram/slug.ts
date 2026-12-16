export type MediaType = 'movie' | 'tv'

export interface ParsedTitleSlug {
  id: number
  mediaType: MediaType
  slug: string
}

const DEVANAGARI_CONSONANTS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'ng',
  च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'ny',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm',
  य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh', ष: 'sh', स: 's', ह: 'h',
  क़: 'q', ख़: 'kh', ग़: 'g', ज़: 'z', ड़: 'r', ढ़: 'rh', फ़: 'f', य़: 'y',
}

const DEVANAGARI_NUKTA: Record<string, string> = {
  क: 'q', ख: 'kh', ग: 'g', ज: 'z', ड: 'r', ढ: 'rh', फ: 'f', य: 'y',
}

const DEVANAGARI_VOWELS: Record<string, string> = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ऋ: 'ri', ऌ: 'li',
  ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऑ: 'o', ऍ: 'e', ऎ: 'e', ऒ: 'o',
}

const DEVANAGARI_MATRAS: Record<string, string> = {
  '': '', 'ा': 'aa', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri',
  'ॄ': 'ri', 'ॢ': 'li', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o',
  'ॅ': 'e', 'ॆ': 'e', 'ॊ': 'o',
}

const isDevanagari = (char: string) => /[\u0900-\u097f]/.test(char)
const isDevanagariConsonant = (char: string) => Boolean(DEVANAGARI_CONSONANTS[char])
const isDevanagariVowel = (char: string) => char in DEVANAGARI_VOWELS
const isDevanagariMatra = (char: string) => char in DEVANAGARI_MATRAS && char !== ''

export const transliterateDevanagari = (input: string): string => {
  const chars = Array.from(input)
  let output = ''
  let index = 0

  while (index < chars.length) {
    const char = chars[index]

    if (char >= '०' && char <= '९') {
      output += String(char.charCodeAt(0) - 0x0966)
      index += 1
      continue
    }

    const hasNukta = isDevanagariConsonant(char) && chars[index + 1] === '़'
    const latinRoot = hasNukta ? DEVANAGARI_NUKTA[char] : DEVANAGARI_CONSONANTS[char]

    if (latinRoot) {
      const consumed = hasNukta ? 2 : 1
      const next = chars[index + consumed]
      const latin = latinRoot

      if (next === '्') {
        output += latin
        index += consumed + 1
        continue
      }

      if (next && isDevanagariMatra(next)) {
        output += latin + DEVANAGARI_MATRAS[next]
        index += consumed + 1
        continue
      }

      if (next === 'ं' || next === 'ँ') {
        output += `${latin}an`
        index += consumed + 1
        continue
      }

      // Hindi drops the inherent schwa at the end of a word (राम → raam).
      const isWordFinal = !next || !isDevanagari(next)
      output += isWordFinal ? latin : `${latin}a`
      index += consumed
      continue
    }

    if (isDevanagariVowel(char)) {
      output += DEVANAGARI_VOWELS[char]
      index += 1
      continue
    }

    if (char === 'ं' || char === 'ँ') {
      output += 'n'
      index += 1
      continue
    }
    if (char === 'ः') {
      output += 'h'
      index += 1
      continue
    }
    if (char === '्' || char === '़' || char === 'ऽ' || char === '।') {
      index += 1
      continue
    }

    output += char
    index += 1
  }

  return output
}

/**
 * Best-effort Latin transliteration used for fuzzy matching and readable slugs.
 * Devanagari gets a phonetic mapping; other scripts fall back to Unicode
 * decomposition (strips accents) so Latin titles still compare cleanly.
 */
export const transliterateToLatin = (input: string): string => {
  if (!input) return ''
  const devanagari = transliterateDevanagari(input)
  return devanagari
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export const normalizeQuery = (raw: string): string =>
  raw
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100)
    .trim()

export const slugifyTitle = (value: string): string => {
  const ascii = transliterateToLatin(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36)
    .replace(/-+$/g, '')
  return ascii || 'title'
}

const hasLatinLetters = (value: string) => /[a-z]/i.test(value)

export const buildTitleSlug = ({
  title,
  originalTitle,
  mediaType,
  id,
}: {
  title: string
  originalTitle?: string | null
  mediaType: MediaType
  id: number
}): string => {
  const source = originalTitle && hasLatinLetters(originalTitle)
    ? originalTitle
    : title || originalTitle || 'title'
  const name = slugifyTitle(source)
  return `${name}-${id}-${mediaType}`
}

export const parseTitleSlug = (raw: string): ParsedTitleSlug | null => {
  const slug = decodeURIComponent(raw || '').trim().toLowerCase()
  const match = slug.match(/^(.*?)(?:-)?(\d{1,9})-(movie|tv)$/)
  if (!match) return null
  const id = Number(match[2])
  if (!Number.isSafeInteger(id) || id <= 0) return null
  return {
    id,
    mediaType: match[3] as MediaType,
    slug: slug.replace(/^\/+|\/+$/g, ''),
  }
}
