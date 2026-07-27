import { describe, expect, it } from 'vitest'

import type { UpcomingSession } from '@/lib/api'

import { canJoinLiveSession, liveSessionJoinHref } from './live-classes-join'

const base: UpcomingSession = {
  id: 1,
  batch_name: 'Cohort',
  title: 'Live',
  topic: null,
  session_date: '2026-07-27',
  start_time: '10:00:00',
  end_time: '11:00:00',
  status: 'live',
}

describe('live session join honesty', () => {
  it('disables join when live but meeting_url is missing', () => {
    expect(canJoinLiveSession(base)).toBe(false)
    expect(liveSessionJoinHref(base)).toBeNull()
  })

  it('enables join only when live and meeting_url is set', () => {
    const withUrl = { ...base, meeting_url: ' https://meet.example/class ' }
    expect(canJoinLiveSession(withUrl)).toBe(true)
    expect(liveSessionJoinHref(withUrl)).toBe('https://meet.example/class')
  })

  it('keeps join off for scheduled sessions even with a URL', () => {
    expect(
      canJoinLiveSession({
        ...base,
        status: 'scheduled',
        meeting_url: 'https://meet.example/class',
      }),
    ).toBe(false)
  })
})
