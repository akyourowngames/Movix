import type { Metadata } from 'next'
import Link from 'next/link'
import { BarChart3, Gift, Megaphone, MessageSquare, Users } from 'lucide-react'

export const metadata: Metadata = {
  title: 'Admin',
  robots: { index: false, follow: false },
}

const LINKS = [
  {
    href: '/admin/announcements',
    title: 'Announcements',
    description: 'Post a notice for everyone or specific accounts in the modal fans use.',
    icon: Megaphone,
  },
  {
    href: '/admin/users',
    title: 'Users',
    description: 'Per-account watch time, sessions, streaks and live playback.',
    icon: Users,
  },
  {
    href: '/admin/analytics',
    title: 'Analytics',
    description: 'Traffic, sessions and device mix.',
    icon: BarChart3,
  },
  {
    href: '/admin/feedback',
    title: 'Feedback',
    description: 'Triage feedback and curate the public roadmap.',
    icon: MessageSquare,
  },
  {
    href: '/admin/plans',
    title: 'Plans',
    description: 'Grant Free, Family or Ultra to any account.',
    icon: Gift,
  },
]

export default function AdminIndexPage() {
  return (
    <main className="min-h-screen bg-background pb-24 pt-28">
      <div className="page-shell max-w-4xl">
        <header className="mb-10">
          <p className="eyebrow text-primary">CineHindi</p>
          <h1 className="font-display text-3xl font-bold md:text-4xl">Admin</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Owner tools. Access is limited to analytics admins.
          </p>
        </header>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {LINKS.map(({ href, title, description, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="group rounded-2xl border border-white/10 bg-card p-5 transition-colors hover:border-primary/40 hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icon aria-hidden="true" className="h-5 w-5" />
              </div>
              <p className="mt-4 font-display text-lg font-semibold">{title}</p>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>
            </Link>
          ))}
        </div>
      </div>
    </main>
  )
}
