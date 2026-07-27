import { describe, expect, it } from 'vitest'

import { reduceResumeEmbedHostState } from '@/lib/resume-embed-host-state'

describe('reduceResumeEmbedHostState', () => {
  it('starts loading and becomes ready on load', () => {
    expect(reduceResumeEmbedHostState('loading', 'load')).toBe('ready')
  })

  it('marks unavailable on timeout while still loading', () => {
    expect(reduceResumeEmbedHostState('loading', 'timeout')).toBe('unavailable')
  })

  it('does not demote ready to unavailable on a late timeout', () => {
    expect(reduceResumeEmbedHostState('ready', 'timeout')).toBe('ready')
  })

  it('retry returns to loading from unavailable', () => {
    expect(reduceResumeEmbedHostState('unavailable', 'retry')).toBe('loading')
  })

  it('handshake-ready clears loading', () => {
    expect(reduceResumeEmbedHostState('loading', 'handshake-ready')).toBe('ready')
  })
})
