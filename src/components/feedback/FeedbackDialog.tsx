'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react'
import { useAuth } from '@/components/AuthProvider'
import { useLanguage } from '@/components/LanguageProvider'
import { useToast } from '@/components/ui/toast'
import { getGuestFingerprint } from '@/lib/browserId'
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_LIMITS,
  FEEDBACK_PROMPTED_KEY,
  type FeedbackCategoryId,
} from '@/lib/feedback'

type SubmitStatus = 'idle' | 'submitting' | 'success'

interface FeedbackDialogProps {
  open: boolean
  onClose: () => void
}

const ratingHints = (rating: number) => {
  if (rating <= 3) return { en: 'We can do better', hi: 'हम और बेहतर कर सकते हैं' }
  if (rating <= 6) return { en: 'Getting there', hi: 'बेहतर हो रहा है' }
  if (rating <= 8) return { en: 'Pretty good', hi: 'काफ़ी अच्छा' }
  return { en: 'Love it', hi: 'बहुत पसंद' }
}

export default function FeedbackDialog({ open, onClose }: FeedbackDialogProps) {
  const { user } = useAuth()
  const { language } = useLanguage()
  const toast = useToast()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)

  const [rating, setRating] = useState<number | null>(null)
  const [categories, setCategories] = useState<FeedbackCategoryId[]>([])
  const [wantsNext, setWantsNext] = useState('')
  const [loves, setLoves] = useState('')
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<SubmitStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    setRating(null)
    setCategories([])
    setWantsNext('')
    setLoves('')
    setEmail(user?.email ?? '')
    setStatus('idle')
    setError(null)
  }, [open, user?.email])

  useEffect(() => {
    if (!open) return

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panelRef.current?.focus()

    return () => {
      window.removeEventListener('keydown', handleKey)
      document.body.style.overflow = previousOverflow
    }
  }, [open, onClose])

  if (!open) return null

  const toggleCategory = (id: FeedbackCategoryId) => {
    setCategories((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id)
      if (current.length >= FEEDBACK_LIMITS.maxCategories) return current
      return [...current, id]
    })
  }

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (status === 'submitting') return
    if (!rating) {
      setError(l('Pick a rating from 1 to 10 first.', 'पहले 1 से 10 में रेटिंग चुनें।'))
      return
    }

    setStatus('submitting')
    setError(null)

    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating,
          categories,
          wants_next: wantsNext,
          loves,
          contact_email: email,
          page_path: `${window.location.pathname}${window.location.search}`,
          guest_fingerprint: getGuestFingerprint(),
        }),
      })

      if (response.status === 201) {
        setStatus('success')
        try {
          window.localStorage.setItem(FEEDBACK_PROMPTED_KEY, '1')
        } catch {
          // The prompt flag is best-effort.
        }
        toast({
          title: l('Thanks for the feedback', 'फीडबैक के लिए धन्यवाद'),
          description: l('It genuinely shapes what we build next.', 'इससे हमें आगे क्या बनाना है, यह तय होता है।'),
          tone: 'success',
        })
        return
      }

      setStatus('idle')
      if (response.status === 409) {
        setError(
          l(
            'You already shared feedback in the last few hours. Try again later.',
            'आपने पिछले कुछ घंटों में फीडबैक दे दिया है। बाद में फिर कोशिश करें।'
          )
        )
      } else if (response.status === 429) {
        setError(l('Too many submissions. Please try again later.', 'बहुत ज़्यादा सबमिशन। बाद में कोशिश करें।'))
      } else if (response.status === 503) {
        setError(l('Feedback is not available right now.', 'फीडबैक अभी उपलब्ध नहीं है।'))
      } else if (response.status === 400) {
        setError(l('Some details look off. Please review and try again.', 'कुछ जानकारी सही नहीं लग रही। जाँच कर फिर कोशिश करें।'))
      } else {
        setError(l('Could not send feedback. Please try again.', 'फीडबैक नहीं भेजा जा सका। फिर कोशिश करें।'))
      }
    } catch {
      setStatus('idle')
      setError(l('Check your connection and try again.', 'कनेक्शन जाँचें और फिर कोशिश करें।'))
    }
  }

  const hint = rating ? ratingHints(rating) : null

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-zinc-950/95 p-5 shadow-2xl outline-none animate-[soft-rise-in_180ms_ease-out] sm:max-h-[85dvh] sm:p-6"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="feedback-title" className="font-display text-xl font-semibold text-white">
              {l('Help us make CineHindi better', 'CineHindi को और बेहतर बनाने में मदद करें')}
            </h2>
            <p className="mt-1 text-sm leading-6 text-white/55">
              {user
                ? l('Takes about 10 seconds. Tied to your account so you can track it.', 'लगभग 10 सेकंड। आपके अकाउंट से जुड़ा, ताकि आप स्थिति देख सकें।')
                : l('Sign in to send feedback and track what happens next.', 'फीडबैक भेजने और आगे की स्थिति देखने के लिए साइन इन करें।')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={l('Close feedback form', 'फीडबैक फॉर्म बंद करें')}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/50 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {!user ? (
          <div className="rounded-xl border border-primary/25 bg-primary/[0.06] p-5 text-center">
            <CheckCircle2 className="mx-auto h-9 w-9 text-primary" aria-hidden="true" />
            <p className="mt-3 font-display text-lg font-semibold text-white">
              {l('Sign in to send feedback', 'फीडबैक भेजने के लिए साइन इन करें')}
            </p>
            <p className="mt-1 text-sm leading-6 text-white/60">
              {l(
                'Your feedback stays linked to your account so we can follow up and show you the status on the roadmap.',
                'आपका फीडबैक आपके अकाउंट से जुड़ा रहता है ताकि हम संपर्क कर सकें और रोडमैप पर स्थिति दिखा सकें।'
              )}
            </p>
            <Link
              href="/login?next=/"
              onClick={onClose}
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-black transition-colors hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {l('Sign in', 'साइन इन')}
            </Link>
          </div>
        ) : status === 'success' ? (
          <div className="rounded-xl border border-emerald-400/30 bg-emerald-950/30 p-5 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-300" aria-hidden="true" />
            <p className="mt-3 font-display text-lg font-semibold text-white">
              {l('You just made CineHindi better', 'आपने CineHindi को बेहतर बनाया')}
            </p>
            <p className="mt-1 text-sm leading-6 text-white/60">
              {l(
                'Thank you. We read every single response.',
                'धन्यवाद। हम हर जवाब पढ़ते हैं।'
              )}
            </p>
            <div className="mt-4 flex flex-col items-stretch gap-2 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-black transition-colors hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {l('Back to browsing', 'ब्राउज़िंग पर वापस')}
              </button>
              <Link
                href={user ? '/roadmap#your-requests' : '/roadmap'}
                onClick={onClose}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/15 px-5 text-sm font-semibold text-white transition-colors hover:border-white/30 hover:bg-white/5"
              >
                {user
                  ? l('Track your requests', 'अपने अनुरोध देखें')
                  : l('See what we are building', 'देखें हम क्या बना रहे हैं')}
              </Link>
            </div>
            <p className="mt-3 text-[11px] text-white/35">
              {l('We handle this data as described in our', 'हम यह डेटा इस नीति के अनुसार संभालते हैं')}{' '}
              <Link href="/privacy" className="underline-offset-2 hover:text-white hover:underline">
                {l('privacy policy', 'गोपनीयता नीति')}
              </Link>
              .
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-5">
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-white/90">
                {l('How would you rate CineHindi overall?', 'CineHindi को कुल मिलाकर कैसी रेटिंग देंगे?')}
              </legend>
              <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
                {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => {
                  const selected = rating === value
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={selected}
                      aria-label={l(`Rate ${value} out of 10`, `10 में से ${value} रेटिंग दें`)}
                      onClick={() => setRating(value)}
                      className={`flex h-10 items-center justify-center rounded-lg border text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        selected
                          ? 'border-primary bg-primary text-black'
                          : 'border-white/15 bg-white/[0.04] text-white/75 hover:border-white/30 hover:text-white'
                      }`}
                    >
                      {value}
                    </button>
                  )
                })}
              </div>
              <p className="mt-1.5 h-5 text-xs text-white/45" aria-live="polite">
                {hint ? l(hint.en, hint.hi) : l('1 = poor, 10 = excellent', '1 = खराब, 10 = शानदार')}
              </p>
            </fieldset>

            <fieldset>
              <legend className="mb-2 text-sm font-medium text-white/90">
                {l('What should we improve?', 'हमें क्या बेहतर करना चाहिए?')}{' '}
                <span className="font-normal text-white/40">
                  {l(`(up to ${FEEDBACK_LIMITS.maxCategories})`, `(अधिकतम ${FEEDBACK_LIMITS.maxCategories})`)}
                </span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {FEEDBACK_CATEGORIES.map((category) => {
                  const selected = categories.includes(category.id)
                  const atLimit = !selected && categories.length >= FEEDBACK_LIMITS.maxCategories
                  return (
                    <button
                      key={category.id}
                      type="button"
                      aria-pressed={selected}
                      disabled={atLimit}
                      onClick={() => toggleCategory(category.id)}
                      className={`min-h-9 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40 ${
                        selected
                          ? 'border-primary/70 bg-primary/15 text-primary'
                          : 'border-white/15 bg-white/[0.03] text-white/65 hover:border-white/30 hover:text-white'
                      }`}
                    >
                      {l(category.en, category.hi)}
                    </button>
                  )
                })}
              </div>
            </fieldset>

            <div>
              <label htmlFor="feedback-wants" className="mb-1.5 block text-sm font-medium text-white/90">
                {l('What features do you want next?', 'अगली कौन-सी सुविधाएँ चाहिए?')}
              </label>
              <textarea
                id="feedback-wants"
                value={wantsNext}
                onChange={(event) => setWantsNext(event.target.value.slice(0, FEEDBACK_LIMITS.textMax))}
                rows={2}
                maxLength={FEEDBACK_LIMITS.textMax}
                placeholder={l('e.g. offline downloads, more regional films…', 'जैसे ऑफ़लाइन डाउनलोड, और क्षेत्रीय फ़िल्में…')}
                className="w-full resize-none rounded-lg border border-white/15 bg-black/30 px-3 py-2.5 text-sm text-white outline-none transition-colors placeholder:text-white/35 hover:border-white/25 focus:border-primary focus:ring-2 focus:ring-primary/25"
              />
              <p className="mt-1 text-right text-[11px] text-white/35">
                {wantsNext.length}/{FEEDBACK_LIMITS.textMax}
              </p>
            </div>

            <div>
              <label htmlFor="feedback-loves" className="mb-1.5 block text-sm font-medium text-white/90">
                {l('What makes CineHindi great for you?', 'CineHindi आपको क्यों पसंद है?')}
              </label>
              <textarea
                id="feedback-loves"
                value={loves}
                onChange={(event) => setLoves(event.target.value.slice(0, FEEDBACK_LIMITS.textMax))}
                rows={2}
                maxLength={FEEDBACK_LIMITS.textMax}
                placeholder={l('The thing you would not want us to change…', 'जो चीज़ आप कभी नहीं बदलवाना चाहेंगे…')}
                className="w-full resize-none rounded-lg border border-white/15 bg-black/30 px-3 py-2.5 text-sm text-white outline-none transition-colors placeholder:text-white/35 hover:border-white/25 focus:border-primary focus:ring-2 focus:ring-primary/25"
              />
              <p className="mt-1 text-right text-[11px] text-white/35">
                {loves.length}/{FEEDBACK_LIMITS.textMax}
              </p>
            </div>

            <div>
              <label htmlFor="feedback-email" className="mb-1.5 block text-sm font-medium text-white/90">
                {l('Email (optional)', 'ईमेल (वैकल्पिक)')}
              </label>
              <input
                id="feedback-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={l('So we can follow up', 'ताकि हम संपर्क कर सकें')}
                className="h-11 w-full rounded-lg border border-white/15 bg-black/30 px-3 text-sm text-white outline-none transition-colors placeholder:text-white/35 hover:border-white/25 focus:border-primary focus:ring-2 focus:ring-primary/25"
              />
            </div>

            {error ? (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-400/35 bg-red-950/40 p-3 text-sm text-red-100"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={status === 'submitting'}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-black transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
            >
              {status === 'submitting' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  {l('Sending…', 'भेजा जा रहा है…')}
                </>
              ) : (
                l('Send feedback', 'फीडबैक भेजें')
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
