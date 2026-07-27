import { describe, expect, it } from 'vitest'

import {
  ADMIN_PRODUCT,
  adminBatchCodeClass,
  adminPageTitleClass,
  adminPreviewPanelClass,
  adminTabStripClass,
} from './dashboardPolish'

describe('dashboardPolish product tokens', () => {
  it('locks faculty admin utilitarian tokens', () => {
    expect(ADMIN_PRODUCT.canvas).toBe('#F4F5F7')
    expect(ADMIN_PRODUCT.text).toBe('#111827')
    expect(ADMIN_PRODUCT.textSecondary).toBe('#4B5563')
    expect(ADMIN_PRODUCT.textMuted).toBe('#6B7280')
    expect(ADMIN_PRODUCT.border).toBe('#E5E7EB')
    expect(ADMIN_PRODUCT.accent).toBe('#2563EB')
    expect(ADMIN_PRODUCT.nav).toBe('#0A1020')
    expect(ADMIN_PRODUCT.radius).toBe('8px')
  })

  it('exposes shared chrome classes for headers, preview, batch code, and mobile tabs', () => {
    expect(adminPageTitleClass).toContain('#111827')
    expect(adminPreviewPanelClass).toContain('#2563EB')
    expect(adminBatchCodeClass).toContain('font-mono')
    expect(adminTabStripClass).toContain('overflow-x-auto')
  })
})
