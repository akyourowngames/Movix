import type { Metadata } from 'next'
import HistoryClient from './HistoryClient'

export const metadata: Metadata = {
  title: 'Watch History',
  robots: { index: false, follow: false },
}

export default function HistoryPage() {
  return <HistoryClient />
}
