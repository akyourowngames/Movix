#!/usr/bin/env node
// One-off Telegram webhook + command registration.
// Reads .env.local when present, then environment variables.
// Required: TG_TOKEN, TG_WEBHOOK_SECRET, SITE (or TG_WEBHOOK_URL).

import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const loadEnvLocal = () => {
  const envPath = resolve(process.cwd(), '.env.local')
  if (!existsSync(envPath)) return
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq <= 0) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = value
  }
}

loadEnvLocal()

const token = (process.env.TG_TOKEN || '').trim()
const secret = (process.env.TG_WEBHOOK_SECRET || '').trim()
const site = (process.env.SITE || process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '')
const webhookUrl = (process.env.TG_WEBHOOK_URL || (site ? `${site}/api/telegram` : '')).trim()

if (!token) {
  console.error('Missing TG_TOKEN')
  process.exit(1)
}
if (!secret) {
  console.error('Missing TG_WEBHOOK_SECRET')
  process.exit(1)
}
if (!/^[A-Za-z0-9_-]{1,256}$/.test(secret)) {
  console.error('TG_WEBHOOK_SECRET must be 1-256 chars of [A-Za-z0-9_-] (Telegram secret_token rules)')
  process.exit(1)
}
if (!/^https:\/\//i.test(webhookUrl)) {
  console.error('Webhook URL must be https (set SITE or TG_WEBHOOK_URL)')
  process.exit(1)
}

const api = async (method, payload) => {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data?.ok) {
    throw new Error(`${method} failed: ${data?.description || response.status}`)
  }
  return data.result
}

const run = async () => {
  const me = await api('getMe', {})
  await api('setWebhook', {
    url: webhookUrl,
    secret_token: secret,
    allowed_updates: ['message', 'callback_query', 'inline_query', 'my_chat_member'],
    ...(process.env.TG_DROP_PENDING === '1' ? { drop_pending_updates: true } : {}),
  })
  await api('setMyCommands', {
    commands: [
      { command: 'start', description: 'Find a film or show' },
      { command: 'random', description: 'Pick a trending title' },
      { command: 'help', description: 'How to search and inline mode' },
    ],
  })
  const info = await api('getWebhookInfo', {})

  console.log(
    JSON.stringify(
      {
        bot: `@${me.username}`,
        webhook: info.url,
        pending_updates: info.pending_update_count,
        last_error: info.last_error_message || null,
        inline_mode: me.supports_inline_queries
          ? 'enabled'
          : 'DISABLED — open @BotFather → /setinline → select @' + me.username + ' → set a placeholder',
      },
      null,
      2
    )
  )

  if (!me.supports_inline_queries) {
    console.warn(
      '\nInline mode is still OFF for this bot. Enable it once in @BotFather (/setinline) before testing @' +
        me.username +
        ' queries.'
    )
  }
}

run().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
