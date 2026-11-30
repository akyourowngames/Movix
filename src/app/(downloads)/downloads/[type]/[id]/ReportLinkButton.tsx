'use client'

import { useState } from 'react'
import { Flag, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { initializeSupabase, isSupabaseConfigured } from '@/lib/supabase/client'

const FINGERPRINT_KEY = 'ch:download-fp:v1'

const getFingerprint = () => {
  try {
    const existing = window.localStorage.getItem(FINGERPRINT_KEY)
    if (existing && existing.length >= 8 && existing.length <= 128) return existing

    const generated =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `anon-${Date.now()}-${Math.random().toString(36).slice(2)}`
    window.localStorage.setItem(FINGERPRINT_KEY, generated)
    return generated
  } catch {
    return `anon-${Date.now()}-${Math.random().toString(36).slice(2)}`
  }
}

type ReportState = 'idle' | 'sending' | 'done' | 'error'

export default function ReportLinkButton({ downloadId }: { downloadId: number }) {
  const [state, setState] = useState<ReportState>('idle')

  const report = async () => {
    if (state === 'sending' || state === 'done') return

    const supabase = await initializeSupabase()
    if (!isSupabaseConfigured || !supabase) {
      setState('error')
      return
    }

    setState('sending')
    const { error } = await supabase.from('reports').insert({
      download_id: downloadId,
      user_fingerprint: getFingerprint(),
      reason: 'dead_link',
    })

    setState(error ? 'error' : 'done')
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        type="button"
        variant="outline"
        size="lg"
        onClick={report}
        disabled={state === 'sending' || state === 'done'}
      >
        {state === 'sending' ? (
          <Loader2 className="animate-spin" aria-hidden="true" />
        ) : (
          <Flag aria-hidden="true" />
        )}
        {state === 'done' ? 'Reported' : state === 'sending' ? 'Reporting…' : 'Report dead link'}
      </Button>
      {state === 'done' && (
        <span className="text-xs text-muted-foreground">Thanks — this link is queued for review.</span>
      )}
      {state === 'error' && (
        <span role="alert" className="text-xs text-destructive">
          Could not send the report. Try again.
        </span>
      )}
    </div>
  )
}
