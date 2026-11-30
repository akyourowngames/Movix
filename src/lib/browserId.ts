const FINGERPRINT_KEY = 'ch:feedback-fp:v1'

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const randomUuid = (): string => {
  const source = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined
  if (source && typeof source.randomUUID === 'function') {
    return source.randomUUID()
  }

  const bytes = new Uint8Array(16)
  if (source && typeof source.getRandomValues === 'function') {
    source.getRandomValues(bytes)
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256)
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export const getGuestFingerprint = (): string => {
  try {
    const existing = window.localStorage.getItem(FINGERPRINT_KEY)
    if (existing && UUID_PATTERN.test(existing)) return existing

    const generated = randomUuid()
    window.localStorage.setItem(FINGERPRINT_KEY, generated)
    return generated
  } catch {
    return randomUuid()
  }
}
