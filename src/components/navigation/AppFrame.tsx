'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { isChromelessPath } from '@/components/ChromeGate'

export default function AppFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const chromeless = isChromelessPath(pathname)

  return <div className={chromeless ? '' : 'md:pl-[264px]'}>{children}</div>
}
