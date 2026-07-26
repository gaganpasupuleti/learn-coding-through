import type { CalendarEvent } from '@/lib/api'

import type { ScheduleCategory, ScheduleEvent, ScheduleTrackId } from './schedule-types'

function timeStrToMinutes(t: string): number {
  const [h, m] = t.slice(0, 5).split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

function trackFor(category: ScheduleCategory): ScheduleTrackId {
  if (category === 'class') return 'live'
  if (category === 'quiz') return 'mentor'
  if (category === 'practice') return 'code'
  return 'focus'
}

export function mapCalendarEventToSchedule(event: CalendarEvent): ScheduleEvent {
  const category: ScheduleCategory =
    event.event_type === 'class' ? 'class' : event.event_type === 'quiz' ? 'quiz' : 'project'

  return {
    id: event.id,
    title: event.title,
    category,
    date: event.event_date,
    startMinutes: timeStrToMinutes(event.start_time),
    endMinutes: timeStrToMinutes(event.end_time),
    trackId: trackFor(category),
    subtitle: event.subtitle ?? event.batch_name ?? undefined,
    meetingUrl: event.meeting_url ?? null,
    navPage:
      category === 'class'
        ? 'live-classes'
        : category === 'quiz'
          ? 'assignments'
          : 'practice-studio',
  }
}

export function mapCalendarEventsToSchedule(events: CalendarEvent[]): ScheduleEvent[] {
  return events.map(mapCalendarEventToSchedule)
}
