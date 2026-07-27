import { describe, expect, it } from 'vitest'

import {
  CQ_ACCENT,
  CQ_CANVAS,
  CQ_NAV,
  CQ_RADIUS,
} from '@/components/student-dashboard/cq/cqTheme'

describe('student design tokens', () => {
  it('keeps frozen canvas, nav, accent, and 8px radius', () => {
    expect(CQ_CANVAS).toContain('#F4F5F7')
    expect(CQ_NAV).toBe('#0A1020')
    expect(CQ_ACCENT).toBe('#2563EB')
    expect(CQ_RADIUS).toBe('rounded-lg')
  })
})
