import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, ArrowLeft, ExternalLink, Loader2, RefreshCw } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { STUDENT_PAGE_BG } from '@/components/student-dashboard/dashboard-styles'
import { attachResumeEmbedHandshake } from '@/lib/resume-embed-handshake'
import {
  reduceResumeEmbedHostState,
  type ResumeEmbedHostState,
} from '@/lib/resume-embed-host-state'
import { resolveResumeAppUrl, resumeAppChildOrigin } from '@/lib/resume-app-url'
import { cn } from '@/lib/utils'

type Props = {
  onBack: () => void
}

/** ponytail: cross-origin iframe has no reliable error event — timeout is the host-side unavailable signal. */
const IFRAME_LOAD_TIMEOUT_MS = 20_000

const IFRAME_TITLE = 'Resume Matcher — Code Quest Resume Lab workspace'

export function ResumeBuilderWorkspacePage({ onBack }: Props) {
  const resolved = useMemo(() => resolveResumeAppUrl(), [])
  const childOrigin = useMemo(() => resumeAppChildOrigin(), [])
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const [iframeKey, setIframeKey] = useState(0)
  const [frameState, setFrameState] = useState<ResumeEmbedHostState>('loading')

  const iframeSrc = resolved.ok ? resolved.url : null

  useEffect(() => {
    if (!iframeSrc) return
    setFrameState('loading')
    const timeoutId = window.setTimeout(() => {
      setFrameState((prev) => reduceResumeEmbedHostState(prev, 'timeout'))
    }, IFRAME_LOAD_TIMEOUT_MS)
    return () => window.clearTimeout(timeoutId)
  }, [iframeSrc, iframeKey])

  useEffect(() => {
    if (!iframeSrc || !childOrigin) return
    return attachResumeEmbedHandshake(
      () => iframeRef.current,
      childOrigin,
      () => setFrameState((prev) => reduceResumeEmbedHostState(prev, 'handshake-ready')),
    )
  }, [iframeSrc, childOrigin, iframeKey])

  const handleIframeLoad = useCallback(() => {
    setFrameState((prev) => reduceResumeEmbedHostState(prev, 'load'))
  }, [])

  const handleReload = useCallback(() => {
    setFrameState((prev) => reduceResumeEmbedHostState(prev, 'retry'))
    setIframeKey((key) => key + 1)
  }, [])

  const handleOpenFullscreen = useCallback(() => {
    if (!iframeSrc) return
    window.open(iframeSrc, '_blank', 'noopener,noreferrer')
  }, [iframeSrc])

  if (!resolved.ok) {
    return (
      <div className={cn(STUDENT_PAGE_BG, 'flex min-h-full items-center justify-center p-6')}>
        <div className="max-w-lg rounded-2xl border border-rose-200 bg-white p-6 shadow-sm" role="alert">
          <h1 className="text-xl font-bold text-slate-900">Resume builder configuration error</h1>
          <p className="mt-2 text-sm text-slate-600">{resolved.error}</p>
          <button type="button" onClick={onBack} className="mt-4 text-sm font-medium text-slate-900 underline">
            Back to Resume Lab
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className={cn(STUDENT_PAGE_BG, 'flex min-h-0 min-w-0 flex-1 flex-col p-2 sm:p-3 md:p-4')}>
      <header className="mb-2 flex flex-shrink-0 flex-col gap-2 border-b border-slate-200 pb-2 sm:mb-3 sm:gap-3 sm:pb-3 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Resume Lab
          </button>
          <h1 className="truncate text-[clamp(1rem,2vw,1.25rem)] font-bold tracking-tight text-slate-900">
            Resume builder
          </h1>
          <Badge variant="secondary" className="bg-emerald-100 text-emerald-800">
            Resume Matcher
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReload}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
          >
            <RefreshCw className="h-4 w-4" aria-hidden />
            Retry
          </button>
          <button
            type="button"
            onClick={handleOpenFullscreen}
            disabled={!iframeSrc}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 disabled:opacity-50"
          >
            <ExternalLink className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">Open full screen</span>
            <span className="sm:hidden">Fullscreen</span>
          </button>
        </div>
      </header>

      <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {frameState === 'loading' ? (
          <div
            className="absolute inset-0 z-10 flex items-center justify-center bg-white/80"
            role="status"
            aria-live="polite"
            data-testid="resume-embed-loading"
          >
            <Loader2 className="h-8 w-8 animate-spin text-slate-500" aria-hidden />
            <span className="ml-3 text-sm text-slate-600">Opening Resume Matcher…</span>
          </div>
        ) : null}

        {frameState === 'unavailable' ? (
          <div
            className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-white p-6 text-center"
            role="alert"
            data-testid="resume-embed-unavailable"
          >
            <AlertCircle className="h-8 w-8 text-rose-600" aria-hidden />
            <div className="max-w-md space-y-1">
              <p className="text-base font-semibold text-slate-900">Resume Matcher unavailable</p>
              <p className="text-sm text-slate-600">
                The embedded Resume Matcher app did not load. Confirm it is running on the configured
                URL, then retry. Local AI (Ollama) connector issues appear inside the embed once it
                loads.
              </p>
            </div>
            <button
              type="button"
              onClick={handleReload}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
            >
              <RefreshCw className="h-4 w-4" aria-hidden />
              Retry
            </button>
          </div>
        ) : null}

        {iframeSrc ? (
          <iframe
            key={iframeKey}
            ref={iframeRef}
            title={IFRAME_TITLE}
            src={iframeSrc}
            className="h-full min-h-0 w-full border-0"
            allow="clipboard-read; clipboard-write"
            onLoad={handleIframeLoad}
          />
        ) : null}
      </div>
    </div>
  )
}
