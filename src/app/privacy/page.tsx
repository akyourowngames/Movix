import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import PrivacyContent from './PrivacyContent'
import { SITE_NAME } from '@/lib/site'

const title = 'Privacy policy'

export const metadata: Metadata = {
  title,
  description: `How ${SITE_NAME} collects, uses and protects your data: accounts, library, analytics cookies and feedback.`,
  alternates: { canonical: '/privacy' },
  openGraph: {
    title: `${title} · ${SITE_NAME}`,
    description: 'What we collect, why, and how to delete it.',
    url: '/privacy',
    siteName: SITE_NAME,
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${title} · ${SITE_NAME}`,
    description: 'What we collect, why, and how to delete it.',
  },
}

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-background pb-28 pt-24">
      <div className="page-shell max-w-6xl">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 text-sm text-white/55 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to browsing
        </Link>
        <PrivacyContent />
      </div>
    </main>
  )
}
