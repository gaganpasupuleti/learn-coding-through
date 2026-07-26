import type { AdminBatch, AdminClassInsights } from '@/lib/api'

/** Copy for faculty — schedule APIs exist but Admin has no session UI yet. */
export const SCHEDULE_FOLLOW_UP_NOTE =
  'Session scheduling is available on the backend but not wired in Admin yet. Use batch days and time IST for the standing cadence until a Classes & Schedule workspace ships.'

export function filterBatches(batches: AdminBatch[], query: string): AdminBatch[] {
  const q = query.trim().toLowerCase()
  if (!q) return batches
  return batches.filter((batch) => {
    const haystack = [
      String(batch.id),
      batch.name,
      batch.track,
      batch.days,
      batch.time_ist,
      batch.mode,
      batch.mentor_name ?? '',
      batch.start_date,
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(q)
  })
}

export function formatBatchCode(batch: Pick<AdminBatch, 'id' | 'name'>): string {
  return `#${batch.id}`
}

export function formatSeatSummary(batch: Pick<AdminBatch, 'seats_filled' | 'seats_total'>): string {
  return `${batch.seats_filled}/${batch.seats_total} seats`
}

/** Prefer insights roster length when loaded for this batch; otherwise seats_filled. */
export function rosterCount(
  batch: Pick<AdminBatch, 'id' | 'seats_filled'>,
  insights: AdminClassInsights | null,
): number {
  if (insights?.batch.id === batch.id) {
    return insights.students.length
  }
  return batch.seats_filled
}

export function formatStandingCadence(batch: Pick<AdminBatch, 'days' | 'time_ist'>): string {
  const days = batch.days?.trim() || '—'
  const time = batch.time_ist?.trim() || '—'
  return `${days} · ${time}`
}

export type BatchDetailField = {
  key: string
  label: string
  value: string
}

export function batchDetailFields(batch: AdminBatch): BatchDetailField[] {
  return [
    { key: 'code', label: 'Batch ID', value: formatBatchCode(batch) },
    { key: 'name', label: 'Name', value: batch.name },
    { key: 'track', label: 'Track', value: batch.track || '—' },
    { key: 'mentor', label: 'Mentor', value: batch.mentor_name?.trim() || '—' },
    { key: 'cadence', label: 'Days / time', value: formatStandingCadence(batch) },
    { key: 'mode', label: 'Mode', value: batch.mode || '—' },
    { key: 'start', label: 'Start date', value: batch.start_date || '—' },
    { key: 'seats', label: 'Seats', value: formatSeatSummary(batch) },
  ]
}
