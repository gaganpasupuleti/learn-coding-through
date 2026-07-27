import type { UpcomingSession } from '@/lib/api'

/** Join is honest only when the session is live and a real meeting URL exists. */
export function canJoinLiveSession(session: UpcomingSession): boolean {
  const url = session.meeting_url?.trim()
  return session.status === 'live' && Boolean(url)
}

export function liveSessionJoinHref(session: UpcomingSession): string | null {
  if (!canJoinLiveSession(session)) return null
  return session.meeting_url!.trim()
}
