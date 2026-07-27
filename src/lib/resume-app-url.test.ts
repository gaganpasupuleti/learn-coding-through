import { describe, expect, it } from 'vitest'

import { resolveResumeAppUrl, resumeAppChildOrigin } from '@/lib/resume-app-url'

describe('resolveResumeAppUrl', () => {
  it('maps a plain origin to the Code Quest embed dashboard URL', () => {
    const result = resolveResumeAppUrl('http://localhost:3000', {
      parentOrigin: 'http://localhost:5000',
    })
    expect(result).toEqual({
      ok: true,
      url: 'http://localhost:3000/dashboard?embed=codequest&parentOrigin=http%3A%2F%2Flocalhost%3A5000',
    })
  })

  it('maps root path to dashboard embed entry', () => {
    const result = resolveResumeAppUrl('http://localhost:3000/', {
      parentOrigin: 'http://127.0.0.1:5000',
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.url).toContain('/dashboard')
      expect(result.url).toContain('embed=codequest')
      expect(result.url).toContain('parentOrigin=http%3A%2F%2F127.0.0.1%3A5000')
    }
  })

  it('preserves an explicitly configured path and still adds embed params', () => {
    const result = resolveResumeAppUrl('http://localhost:3000/builder/1', {
      parentOrigin: 'http://localhost:5000',
    })
    expect(result).toEqual({
      ok: true,
      url: 'http://localhost:3000/builder/1?embed=codequest&parentOrigin=http%3A%2F%2Flocalhost%3A5000',
    })
  })

  it('overwrites a stale embed flag to codequest', () => {
    const result = resolveResumeAppUrl('http://localhost:3000/dashboard?embed=other', {
      parentOrigin: 'http://localhost:5000',
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      const url = new URL(result.url)
      expect(url.searchParams.get('embed')).toBe('codequest')
      expect(url.searchParams.get('parentOrigin')).toBe('http://localhost:5000')
    }
  })

  it('omits parentOrigin when not provided', () => {
    const result = resolveResumeAppUrl('http://localhost:3000', { parentOrigin: null })
    expect(result).toEqual({
      ok: true,
      url: 'http://localhost:3000/dashboard?embed=codequest',
    })
  })

  it('accepts HTTPS URLs', () => {
    const result = resolveResumeAppUrl('https://resume.example.com/', {
      parentOrigin: 'https://app.example.com',
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.url.startsWith('https://resume.example.com/dashboard?')).toBe(true)
      expect(result.url).toContain('embed=codequest')
    }
  })

  it('rejects javascript: URLs', () => {
    const result = resolveResumeAppUrl('javascript:alert(1)')
    expect(result).toEqual({
      ok: false,
      error: 'Resume application URL must use HTTP or HTTPS.',
    })
  })

  it('rejects malformed URLs', () => {
    const result = resolveResumeAppUrl('not a url')
    expect(result).toEqual({
      ok: false,
      error: 'Resume application URL is malformed.',
    })
  })

  it('does not embed Reactive Resume paths', () => {
    const result = resolveResumeAppUrl('http://localhost:3000', {
      parentOrigin: 'http://localhost:5000',
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.url.toLowerCase()).not.toContain('reactive')
      expect(result.url).not.toContain('embed-bootstrap')
    }
  })
})

describe('resumeAppChildOrigin', () => {
  it('returns scheme+host+port only', () => {
    expect(resumeAppChildOrigin('http://localhost:3000/dashboard')).toBe('http://localhost:3000')
  })
})
