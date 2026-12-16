import { waitUntil as vercelWaitUntil } from '@vercel/functions'
import type { Api } from 'grammy'

export const AUTO_DELETE_MS = 30_000

export type WaitUntilFn = (promise: Promise<unknown>) => void

export const defaultWaitUntil: WaitUntilFn = (promise) => {
  try {
    vercelWaitUntil(promise)
  } catch {
    // Outside a Vercel request context (local scripts/tests) just let it run.
    void promise.catch(() => {})
  }
}

export interface CleanupTarget {
  chatId: number | string | null | undefined
  messageId: number | null | undefined
}

/**
 * Schedules deletion of ephemeral chat messages (movie results, download
 * menus and the triggering request) after 30 seconds. On Vercel the work is
 * registered with waitUntil so it survives after the webhook response returns.
 */
export const scheduleCleanup = ({
  api,
  targets,
  delayMs = AUTO_DELETE_MS,
  waitUntil = defaultWaitUntil,
}: {
  api: Api
  targets: CleanupTarget[]
  delayMs?: number
  waitUntil?: WaitUntilFn
}): void => {
  if (delayMs < 0) return

  const valid = targets.filter(
    (target): target is { chatId: number | string; messageId: number } =>
      target.chatId !== null &&
      target.chatId !== undefined &&
      typeof target.messageId === 'number' &&
      Number.isFinite(target.messageId)
  )
  if (valid.length === 0) return

  const task = (async () => {
    await new Promise((resolve) => setTimeout(resolve, delayMs))
    await Promise.all(
      valid.map(async (target) => {
        try {
          await api.deleteMessage(target.chatId, target.messageId)
        } catch {
          // Message already gone, too old, or the bot lacks delete rights.
        }
      })
    )
  })()

  try {
    waitUntil(task)
  } catch {
    void task.catch(() => {})
  }
}
