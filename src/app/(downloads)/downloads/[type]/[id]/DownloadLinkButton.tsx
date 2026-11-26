'use client'

import { useState } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function DownloadLinkButton({ urlB64 }: { urlB64: string }) {
  const [invalid, setInvalid] = useState(false)

  const openLink = () => {
    try {
      const decoded = atob(urlB64).trim()
      const url = new URL(decoded)
      if (url.protocol !== 'https:') throw new Error('Unsupported protocol')
      setInvalid(false)
      window.location.assign(url.toString())
    } catch {
      setInvalid(true)
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button type="button" size="lg" onClick={openLink}>
        <Download aria-hidden="true" />
        Download
      </Button>
      {invalid && (
        <span role="alert" className="text-xs text-destructive">
          This link could not be decoded. Please report it.
        </span>
      )}
    </div>
  )
}
