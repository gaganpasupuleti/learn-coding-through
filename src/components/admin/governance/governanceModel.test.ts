import { describe, expect, it } from 'vitest'

import {
  GOVERNANCE_SECTION_KEY,
  GOVERNANCE_TABS,
  isGovernanceTab,
  resolveGovernanceTab,
} from './governanceModel'

describe('governanceModel', () => {
  it('exposes Activity | Feedback | Access in that order', () => {
    expect(GOVERNANCE_TABS.map((t) => t.id)).toEqual(['activity', 'feedback', 'access'])
    expect(GOVERNANCE_TABS.map((t) => t.label)).toEqual(['Activity', 'Feedback', 'Access'])
  })

  it('uses the governance section key Agent A expects', () => {
    expect(GOVERNANCE_SECTION_KEY).toBe('governance')
  })

  it('resolves tab ids and rejects unknowns', () => {
    expect(isGovernanceTab('activity')).toBe(true)
    expect(isGovernanceTab('feedback')).toBe(true)
    expect(isGovernanceTab('access')).toBe(true)
    expect(isGovernanceTab('governance')).toBe(false)
    expect(resolveGovernanceTab('feedback')).toBe('feedback')
    expect(resolveGovernanceTab('nope')).toBe('activity')
    expect(resolveGovernanceTab(null, 'access')).toBe('access')
  })
})
