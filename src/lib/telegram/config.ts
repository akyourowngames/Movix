export interface TelegramConfig {
  token: string
  webhookSecret: string
  site: string
  adminIds: Set<number>
  channelId: string
  cronSecret: string | null
}

export const getSiteBase = (): string => {
  const site = (process.env.SITE || process.env.NEXT_PUBLIC_SITE_URL || '').trim()
  if (!site) throw new Error('SITE is not configured')
  return site.replace(/\/+$/, '')
}

export const getTelegramConfig = (): TelegramConfig => {
  const token = (process.env.TG_TOKEN || '').trim()
  const webhookSecret = (process.env.TG_WEBHOOK_SECRET || '').trim()
  if (!token) throw new Error('TG_TOKEN is not configured')
  if (!webhookSecret) throw new Error('TG_WEBHOOK_SECRET is not configured')

  const adminIds = new Set(
    (process.env.ADMIN_IDS || '')
      .split(/[\s,]+/)
      .map((value) => Number(value.trim()))
      .filter((value) => Number.isSafeInteger(value) && value > 0)
  )

  return {
    token,
    webhookSecret,
    site: getSiteBase(),
    adminIds,
    channelId: (process.env.TG_CHANNEL_ID || '@cinehindi_official').trim(),
    cronSecret: (process.env.CRON_SECRET || '').trim() || null,
  }
}

export const isAdmin = (userId: number | undefined): boolean => {
  if (!userId) return false
  return getTelegramConfig().adminIds.has(userId)
}

export const getCronSecret = (): string | null =>
  (process.env.CRON_SECRET || '').trim() || null

export const isAuthorizedCron = (request: Request): boolean => {
  const secret = getCronSecret()
  if (secret) {
    return (request.headers.get('authorization') || '') === `Bearer ${secret}`
  }
  // Vercel Cron: UA is vercel-cron/1.0 and every invocation includes the
  // schedule header. Keep the legacy x-vercel-cron marker as a fallback.
  const userAgent = request.headers.get('user-agent') || ''
  const hasSchedule = Boolean(request.headers.get('x-vercel-cron-schedule'))
  return (
    (userAgent.startsWith('vercel-cron/') && hasSchedule) ||
    request.headers.get('x-vercel-cron') === '1'
  )
}
