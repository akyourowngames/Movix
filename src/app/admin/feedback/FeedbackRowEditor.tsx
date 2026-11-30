'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useToast } from '@/components/ui/toast'
import {
  FEEDBACK_STATUSES,
  FEEDBACK_STATUS_META,
  type FeedbackStatus,
} from '@/lib/feedback'
import type { FeedbackRow } from './FeedbackDashboard'

const PUBLISHABLE: FeedbackStatus[] = ['planned', 'in_progress', 'shipped']

const inputClass =
  'h-10 w-full rounded-lg border border-white/15 bg-black/30 px-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-primary focus:ring-2 focus:ring-primary/25'

export default function FeedbackRowEditor({
  row,
  onSaved,
  onCancel,
}: {
  row: FeedbackRow
  onSaved: (row: FeedbackRow) => void
  onCancel: () => void
}) {
  const toast = useToast()
  const [status, setStatus] = useState<FeedbackStatus>(
    (FEEDBACK_STATUSES as readonly string[]).includes(row.status)
      ? (row.status as FeedbackStatus)
      : 'new'
  )
  const [isPublic, setIsPublic] = useState(row.is_public)
  const [title, setTitle] = useState(row.public_title ?? row.wants_next?.slice(0, 120) ?? '')
  const [titleHi, setTitleHi] = useState(row.public_title_hi ?? '')
  const [note, setNote] = useState(row.public_note ?? '')
  const [releaseId, setReleaseId] = useState(row.release_id ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const publishable = PUBLISHABLE.includes(status)

  const save = async () => {
    if (saving) return
    setSaving(true)
    setError(null)

    try {
      const response = await fetch('/api/admin/feedback', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: row.id,
          status,
          public_title: title,
          public_title_hi: titleHi,
          public_note: note,
          is_public: publishable ? isPublic : false,
          release_id: releaseId,
        }),
      })

      const payload = await response.json().catch(() => null)
      if (!response.ok) {
        setError(
          payload?.error === 'invalid_public_title'
            ? 'Add a public title (4+ characters) before publishing.'
            : payload?.error === 'invalid_public_text'
              ? 'Some text is too long. Shorten the title or note.'
              : 'Could not save this update. Try again.'
        )
        return
      }

      const item = payload?.item as Record<string, unknown> | undefined
      onSaved({
        ...row,
        status: String(item?.status ?? status),
        public_title: (item?.public_title as string | null) ?? null,
        public_title_hi: (item?.public_title_hi as string | null) ?? null,
        public_note: (item?.public_note as string | null) ?? null,
        is_public: Boolean(item?.is_public ?? false),
        release_id: (item?.release_id as string | null) ?? null,
        updated_at: String(item?.updated_at ?? row.updated_at),
      })
      toast({
        title: 'Feedback updated',
        description: 'Roadmap and inbox stay in sync.',
        tone: 'success',
      })
    } catch {
      setError('Could not save this update. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-3 rounded-xl border border-white/10 bg-black/25 p-3 sm:p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block text-xs text-white/60">
          Status
          <select
            value={status}
            onChange={(event) => {
              const next = event.target.value as FeedbackStatus
              setStatus(next)
              if (!PUBLISHABLE.includes(next)) setIsPublic(false)
            }}
            className={`${inputClass} mt-1`}
          >
            {FEEDBACK_STATUSES.map((value) => (
              <option key={value} value={value}>
                {FEEDBACK_STATUS_META[value].en}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-xs text-white/60">
          Release id (for What&apos;s New)
          <input
            value={releaseId}
            onChange={(event) => setReleaseId(event.target.value)}
            placeholder="2026-11-30-feedback"
            className={`${inputClass} mt-1`}
          />
        </label>

        <label className="block text-xs text-white/60 sm:col-span-2">
          Public title (English)
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={120}
            placeholder="Curated, no personal details"
            className={`${inputClass} mt-1`}
          />
        </label>

        <label className="block text-xs text-white/60 sm:col-span-2">
          Public title (Hindi, optional)
          <input
            value={titleHi}
            onChange={(event) => setTitleHi(event.target.value)}
            maxLength={120}
            className={`${inputClass} mt-1`}
          />
        </label>

        <label className="block text-xs text-white/60 sm:col-span-2">
          Public note (optional)
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={400}
            rows={2}
            className="mt-1 w-full resize-none rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-primary focus:ring-2 focus:ring-primary/25"
          />
        </label>
      </div>

      <label className="mt-3 flex items-center gap-2 text-xs text-white/70">
        <input
          type="checkbox"
          checked={isPublic}
          disabled={!publishable}
          onChange={(event) => setIsPublic(event.target.checked)}
          className="h-4 w-4 rounded border-white/20 bg-black/30"
        />
        Publish on the public roadmap
        {!publishable ? <span className="text-white/35">(planned or later only)</span> : null}
      </label>

      {error ? (
        <p role="alert" className="mt-3 rounded-lg border border-red-400/35 bg-red-950/40 p-2.5 text-xs text-red-100">
          {error}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-black transition-colors hover:bg-amber-400 disabled:cursor-wait disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          Save
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="inline-flex min-h-10 items-center rounded-lg border border-white/15 px-4 text-sm font-medium text-white transition-colors hover:bg-white/5"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
