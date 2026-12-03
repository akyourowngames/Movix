import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, BarChart3, Database, LockKeyhole, LogIn, MessageSquare } from 'lucide-react'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import AdminPlansClient, {
  type PlanHolder,
  type PlanRow,
  type PlanStats,
} from './AdminPlansClient'

export const metadata: Metadata = {
  title: 'Plans',
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

const Shell = ({ children }: { children: React.ReactNode }) => (
  <main className="min-h-screen bg-background pb-24 pt-28">
    <div className="page-shell max-w-6xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Admin
        </Link>
        <div className="flex items-center gap-5">
          <Link
            href="/admin/analytics"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-white"
          >
            <BarChart3 className="h-4 w-4" />
            Analytics
          </Link>
          <Link
            href="/admin/feedback"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-white"
          >
            <MessageSquare className="h-4 w-4" />
            Feedback
          </Link>
        </div>
      </div>
      {children}
    </div>
  </main>
)

const Panel = ({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode
  title: string
  children: React.ReactNode
}) => (
  <div className="mx-auto max-w-xl rounded-2xl border border-white/10 bg-card p-6 shadow-2xl sm:p-8">
    <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
      {icon}
    </div>
    <h1 className="font-display text-2xl font-bold text-white">{title}</h1>
    <div className="mt-3 space-y-3 text-sm leading-6 text-muted-foreground">{children}</div>
  </div>
)

export default async function PlansAdminPage() {
  const supabase = createServerSupabaseClient()

  if (!supabase) {
    return (
      <Shell>
        <Panel icon={<Database className="h-6 w-6" />} title="Supabase is not configured">
          <p>Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to this deployment.</p>
        </Panel>
      </Shell>
    )
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return (
      <Shell>
        <Panel icon={<LogIn className="h-6 w-6" />} title="Sign in required">
          <p>Plans are available to the site owner only.</p>
          <Link
            href="/login?next=/admin/plans"
            className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-black transition-colors hover:bg-amber-400"
          >
            Sign in
          </Link>
        </Panel>
      </Shell>
    )
  }

  const [catalogRes, statsRes, holdersRes] = await Promise.all([
    supabase.rpc('admin_plan_catalog'),
    supabase.rpc('admin_plan_stats'),
    supabase.rpc('admin_plan_holders', { p_limit: 100 }),
  ])

  if (catalogRes.error) {
    if (catalogRes.error.code === '42501' || /not_admin/i.test(catalogRes.error.message || '')) {
      const adminUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
        ? `https://supabase.com/dashboard/project/${
            new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname.split('.')[0]
          }/sql/new`
        : 'https://supabase.com/dashboard'

      return (
        <Shell>
          <Panel icon={<LockKeyhole className="h-6 w-6" />} title="Admin access required">
            <p>
              You are signed in as <span className="text-white">{user.email}</span>, but this
              account is not an analytics admin.
            </p>
            <p>To grant access, run this once in the Supabase SQL editor:</p>
            <pre className="overflow-x-auto rounded-lg border border-white/10 bg-black/40 p-3 text-xs text-amber-200">
{`insert into public.analytics_admins (email)
values ('${user.email || 'your@email.com'}')
on conflict (email) do nothing;`}
            </pre>
            <a
              href={adminUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center rounded-lg border border-white/15 px-4 font-medium text-white transition-colors hover:bg-white/5"
            >
              Open Supabase SQL editor
            </a>
          </Panel>
        </Shell>
      )
    }

    if (/does not exist|schema cache|PGRST202|42P01/i.test(catalogRes.error.message || '')) {
      return (
        <Shell>
          <Panel icon={<Database className="h-6 w-6" />} title="Plans schema not installed">
            <p>
              Apply{' '}
              <span className="text-white">
                supabase/migrations/20261203000000_plans_and_admin_grants.sql
              </span>{' '}
              and its v2 catalog migration to this Supabase project, then reload this page.
            </p>
          </Panel>
        </Shell>
      )
    }

    return (
      <Shell>
        <Panel icon={<Database className="h-6 w-6" />} title="Plans unavailable">
          <p>{catalogRes.error.message}</p>
        </Panel>
      </Shell>
    )
  }

  const plans = ((catalogRes.data as { plans?: PlanRow[] } | null)?.plans ?? []) as PlanRow[]
  const stats = (statsRes.data as unknown as PlanStats) ?? {
    active_total: 0,
    expiring_7d: 0,
    plans: {},
  }
  const holders = ((holdersRes.data as { holders?: PlanHolder[] } | null)?.holders ??
    []) as PlanHolder[]

  return (
    <Shell>
      <AdminPlansClient initialPlans={plans} initialStats={stats} initialHolders={holders} />
    </Shell>
  )
}
