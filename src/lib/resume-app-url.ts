const DEFAULT_RESUME_ORIGIN = 'http://localhost:3000'
/** Resume Matcher embed entry (dashboard keeps RM inner nav; embed chrome hides standalone shell). */
const DEFAULT_RESUME_PATH = '/dashboard'

const EMBED_QUERY_KEY = 'embed'
const EMBED_QUERY_VALUE = 'codequest'
const EMBED_PARENT_ORIGIN_KEY = 'parentOrigin'

type RuntimeConfig = {
  VITE_RESUME_APP_URL?: string
}

export type ResumeAppUrlOptions = {
  /** Code Quest shell origin for RM postMessage targetOrigin. Defaults to window.location.origin. */
  parentOrigin?: string | null
}

export type ResumeAppUrlResult =
  | { ok: true; url: string }
  | { ok: false; error: string }

function readConfiguredRaw(): string {
  const runtimeConfig: RuntimeConfig | undefined =
    typeof window !== 'undefined'
      ? (window as Window & { __RUNTIME_CONFIG__?: RuntimeConfig }).__RUNTIME_CONFIG__
      : undefined

  return (
    runtimeConfig?.VITE_RESUME_APP_URL?.trim() ||
    import.meta.env.VITE_RESUME_APP_URL?.trim() ||
    ''
  )
}

function resolveParentOrigin(options?: ResumeAppUrlOptions): string | null {
  if (options && 'parentOrigin' in options) {
    return options.parentOrigin ?? null
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin
  }
  return null
}

function applyCodeQuestEmbedParams(parsed: URL, parentOrigin: string | null): void {
  parsed.searchParams.set(EMBED_QUERY_KEY, EMBED_QUERY_VALUE)
  if (parentOrigin) {
    parsed.searchParams.set(EMBED_PARENT_ORIGIN_KEY, parentOrigin)
  } else {
    parsed.searchParams.delete(EMBED_PARENT_ORIGIN_KEY)
  }
}

/**
 * Resolve the Resume Matcher iframe URL for Code Quest Resume Lab.
 * Appends embed=codequest (+ parentOrigin when known) so RM opens in embed mode.
 */
export function resolveResumeAppUrl(
  rawInput?: string,
  options?: ResumeAppUrlOptions,
): ResumeAppUrlResult {
  const raw = (rawInput ?? readConfiguredRaw()).trim()
  const fallback = `${DEFAULT_RESUME_ORIGIN}${DEFAULT_RESUME_PATH}`
  const candidate = raw || fallback || DEFAULT_RESUME_ORIGIN

  let parsed: URL
  try {
    parsed = new URL(candidate)
  } catch {
    return { ok: false, error: 'Resume application URL is malformed.' }
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Resume application URL must use HTTP or HTTPS.' }
  }

  // Origin-only / root config → RM dashboard embed entry.
  if (!parsed.pathname || parsed.pathname === '/') {
    parsed.pathname = DEFAULT_RESUME_PATH
  }

  applyCodeQuestEmbedParams(parsed, resolveParentOrigin(options))

  return { ok: true, url: parsed.toString() }
}

/** Child origin allowed for postMessage (scheme + host + port only). */
export function resumeAppChildOrigin(rawInput?: string): string | null {
  const resolved = resolveResumeAppUrl(rawInput, { parentOrigin: null })
  if (!resolved.ok) return null
  try {
    return new URL(resolved.url).origin
  } catch {
    return null
  }
}
