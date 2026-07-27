/** Host chrome around the Resume Matcher iframe (CQ-side only). */
export type ResumeEmbedHostState = 'loading' | 'ready' | 'unavailable'

export type ResumeEmbedHostEvent = 'load' | 'timeout' | 'retry' | 'handshake-ready'

export function reduceResumeEmbedHostState(
  state: ResumeEmbedHostState,
  event: ResumeEmbedHostEvent,
): ResumeEmbedHostState {
  switch (event) {
    case 'retry':
      return 'loading'
    case 'load':
    case 'handshake-ready':
      return 'ready'
    case 'timeout':
      return state === 'ready' ? 'ready' : 'unavailable'
    default: {
      const _exhaustive: never = event
      return _exhaustive
    }
  }
}
