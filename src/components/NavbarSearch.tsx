'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Film, Loader2, Search, Tv } from 'lucide-react'
import { useLanguage } from '@/components/LanguageProvider'
import { getImageUrl, type CatalogItem } from '@/lib/catalog'

const MAX_RESULTS = 6
const DEBOUNCE_MS = 250

export default function NavbarSearch() {
  const router = useRouter()
  const { language } = useLanguage()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)

  const [query, setQuery] = useState('')
  const [focused, setFocused] = useState(false)
  const [results, setResults] = useState<CatalogItem[]>([])
  const [loading, setLoading] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const trimmed = query.trim()
  const expanded = focused || trimmed.length > 0
  const showResults = focused && trimmed.length >= 2

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setFocused(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  useEffect(() => {
    if (trimmed.length < 2) {
      setResults([])
      setLoading(false)
      return
    }

    const controller = new AbortController()
    let cancelled = false
    setLoading(true)

    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}&type=both&lang=${language}`,
          { signal: controller.signal }
        )
        if (!response.ok) throw new Error('search_failed')
        const data = (await response.json()) as { results?: CatalogItem[] }
        if (cancelled) return
        setResults(Array.isArray(data.results) ? data.results.slice(0, MAX_RESULTS) : [])
        setActiveIndex(-1)
      } catch (error) {
        if (!cancelled && (error as Error).name !== 'AbortError') {
          setResults([])
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, DEBOUNCE_MS)

    return () => {
      cancelled = true
      controller.abort()
      clearTimeout(timer)
    }
  }, [trimmed, language])

  const submitSearch = () => {
    if (!trimmed) return
    router.push(`/search?q=${encodeURIComponent(trimmed)}`)
    setFocused(false)
    setActiveIndex(-1)
  }

  const openItem = (item: CatalogItem) => {
    const type = item.media_type === 'tv' ? 'tv' : 'movie'
    router.push(`/${type}/${item.id}`)
    setQuery('')
    setResults([])
    setFocused(false)
    setActiveIndex(-1)
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setFocused(false)
      inputRef.current?.blur()
      return
    }

    if (!showResults || results.length === 0) {
      if (event.key === 'Enter') {
        event.preventDefault()
        submitSearch()
      }
      return
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => (index + 1) % results.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) => (index <= 0 ? results.length - 1 : index - 1))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (activeIndex >= 0 && results[activeIndex]) {
        openItem(results[activeIndex])
      } else {
        submitSearch()
      }
    }
  }

  return (
    <div ref={wrapperRef} className="relative hidden items-center sm:flex">
      <div
        className={`flex h-11 items-center overflow-hidden rounded-full border border-white/10 bg-white/[0.04] transition-[width] duration-300 ${
          expanded ? 'w-[280px] xl:w-[340px]' : 'w-11'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            if (trimmed) {
              submitSearch()
            } else {
              setFocused(true)
              inputRef.current?.focus()
            }
          }}
          className="ml-1 inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-label={l('Search', 'खोज')}
        >
          <Search className="h-4 w-4 text-white/50 transition-colors hover:text-white" />
        </button>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            submitSearch()
          }}
          className="flex-1"
          role="search"
        >
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onFocus={() => setFocused(true)}
            onKeyDown={handleKeyDown}
            placeholder={l('Search movies...', 'फिल्में खोजें...')}
            aria-label={l('Search movies and series', 'फिल्में और सीरीज़ खोजें')}
            aria-expanded={showResults}
            aria-controls="navbar-search-results"
            role="combobox"
            className="w-full border-none bg-transparent px-3 py-2 text-sm text-white outline-none placeholder:text-muted-foreground"
          />
        </form>
      </div>

      {showResults ? (
        <div
          id="navbar-search-results"
          role="listbox"
          className="absolute left-0 top-[52px] z-50 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/95 p-1.5 shadow-2xl backdrop-blur-xl animate-[soft-rise-in_150ms_ease-out]"
        >
          {loading && results.length === 0 ? (
            <div className="flex items-center gap-2 px-3 py-3 text-sm text-white/55">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              {l('Searching…', 'खोज रहे हैं…')}
            </div>
          ) : results.length === 0 ? (
            <p className="px-3 py-3 text-sm text-white/55">
              {l('No matches. Press Enter for full search.', 'कोई मैच नहीं। पूरी खोज के लिए Enter दबाएँ।')}
            </p>
          ) : (
            <>
              <ul>
                {results.map((item, index) => {
                  const isTv = item.media_type === 'tv'
                  const year = item.release_date ? item.release_date.slice(0, 4) : ''
                  return (
                    <li key={`${item.media_type ?? 'movie'}-${item.id}`}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={index === activeIndex}
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => openItem(item)}
                        className={`flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors ${
                          index === activeIndex ? 'bg-white/[0.07]' : 'hover:bg-white/[0.05]'
                        }`}
                      >
                        {/* TMDB thumbnails are tiny; the global optimizer is disabled for this site. */}
                        <img
                          src={getImageUrl(item.poster_path, 'w342')}
                          alt=""
                          loading="lazy"
                          className="h-14 w-10 shrink-0 rounded-md object-cover"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-white">
                            {item.title}
                          </span>
                          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-white/45">
                            {isTv ? (
                              <Tv className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <Film className="h-3 w-3" aria-hidden="true" />
                            )}
                            {isTv ? l('Series', 'सीरीज़') : l('Movie', 'फिल्म')}
                            {year ? <span aria-hidden="true">· {year}</span> : null}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={submitSearch}
                className="mt-1 w-full rounded-xl border-t border-white/5 px-3 py-2 text-left text-xs font-medium text-primary transition-colors hover:bg-white/[0.05]"
              >
                {l('See all results', 'सभी परिणाम देखें')}
              </button>
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}
