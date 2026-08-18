/**
 * Runnable check: node --experimental-strip-types or vite-node not required —
 * kept as a tiny assert module imported by the smoke script.
 */
import { mapCalendarEventToSchedule } from './map-calendar-events'
import type { CalendarEvent } from '@/lib/api'

const sample: CalendarEvent = {
  id: 'class-1',
  event_type: 'class',
  title: 'SQL Joins',
  subtitle: 'Inner vs left',
  event_date: '2026-07-28',
  start_time: '10:00:00',
  end_time: '11:30:00',
  batch_name: 'Batch A',
  status: 'scheduled',
  entity_id: 1,
  stage_id: null,
  all_day: false,
  description: null,
  duration_minutes: 90,
  meeting_url: 'https://zoom.us/j/123',
}

const mapped = mapCalendarEventToSchedule(sample)
if (mapped.category !== 'class') throw new Error('expected class')
if (mapped.startMinutes !== 600 || mapped.endMinutes !== 690) throw new Error('bad minutes')
if (mapped.meetingUrl !== 'https://zoom.us/j/123') throw new Error('meeting url missing')
if (mapped.navPage !== 'live-classes') throw new Error('nav page missing')

console.log('map-calendar-events.selfcheck: ok')
