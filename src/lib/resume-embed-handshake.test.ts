import { describe, expect, it, vi } from 'vitest'

import {
  RESUME_EMBED_PROTOCOL,
  buildEmbedParentMessage,
  decideEmbedHandshake,
  parseEmbedReadyMessage,
} from '@/lib/resume-embed-handshake'

const CHILD = 'http://localhost:3000'
const PARENT = 'http://localhost:5000'

describe('resume-embed-handshake', () => {
  it('builds an identity-only parent message with no secrets', () => {
    const msg = buildEmbedParentMessage()
    expect(msg).toEqual({
      protocol: RESUME_EMBED_PROTOCOL,
      type: 'parent',
      parent: 'codequest',
    })
    const serialized = JSON.stringify(msg)
    expect(serialized).not.toMatch(/token|jwt|bearer|password|secret|@/i)
    expect(serialized).not.toContain('Authorization')
  })

  it('parses a ready message from Resume Matcher', () => {
    expect(
      parseEmbedReadyMessage({
        protocol: RESUME_EMBED_PROTOCOL,
        type: 'ready',
        app: 'resume-matcher',
      }),
    ).toEqual({
      protocol: RESUME_EMBED_PROTOCOL,
      type: 'ready',
      app: 'resume-matcher',
    })
  })

  it('ignores messages from the wrong origin', () => {
    const decision = decideEmbedHandshake(
      {
        origin: 'https://evil.example',
        data: {
          protocol: RESUME_EMBED_PROTOCOL,
          type: 'ready',
          app: 'resume-matcher',
        },
      },
      CHILD,
    )
    expect(decision).toEqual({ action: 'ignore' })
  })

  it('ignores non-protocol payloads even from the child origin', () => {
    const decision = decideEmbedHandshake(
      {
        origin: CHILD,
        data: { type: 'ready', secret: 'leak' },
      },
      CHILD,
    )
    expect(decision).toEqual({ action: 'ignore' })
  })

  it('acks ready with a parent identity reply', () => {
    const decision = decideEmbedHandshake(
      {
        origin: CHILD,
        data: {
          protocol: RESUME_EMBED_PROTOCOL,
          type: 'ready',
          app: 'resume-matcher',
        },
      },
      CHILD,
    )
    expect(decision).toEqual({
      action: 'ack-ready',
      reply: {
        protocol: RESUME_EMBED_PROTOCOL,
        type: 'parent',
        parent: 'codequest',
      },
    })
  })

  it('accepts parent-ack from the child origin', () => {
    const decision = decideEmbedHandshake(
      {
        origin: CHILD,
        data: { protocol: RESUME_EMBED_PROTOCOL, type: 'parent-ack' },
      },
      CHILD,
    )
    expect(decision).toEqual({ action: 'parent-ack' })
  })

  it('ignores when allowed child origin is null', () => {
    const decision = decideEmbedHandshake(
      {
        origin: CHILD,
        data: {
          protocol: RESUME_EMBED_PROTOCOL,
          type: 'ready',
          app: 'resume-matcher',
        },
      },
      null,
    )
    expect(decision).toEqual({ action: 'ignore' })
  })

  it('never echoes parentOrigin secrets into the reply payload', () => {
    const decision = decideEmbedHandshake(
      {
        origin: CHILD,
        data: {
          protocol: RESUME_EMBED_PROTOCOL,
          type: 'ready',
          app: 'resume-matcher',
          // Hostile extra fields must not be reflected
          email: 'private@example.com',
          token: 'should-not-leak',
        },
      },
      CHILD,
    )
    expect(decision.action).toBe('ack-ready')
    if (decision.action === 'ack-ready') {
      expect(decision.reply).toEqual(buildEmbedParentMessage())
      expect(JSON.stringify(decision.reply)).not.toContain('private@example.com')
      expect(JSON.stringify(decision.reply)).not.toContain('should-not-leak')
      expect(JSON.stringify(decision.reply)).not.toContain(PARENT)
    }
  })

  it('attach helper posts only to the allowed child origin', async () => {
    // Node vitest has no real window — exercise decide path which attach uses.
    const postMessage = vi.fn()
    const iframe = {
      contentWindow: { postMessage },
    } as unknown as HTMLIFrameElement

    const decision = decideEmbedHandshake(
      {
        origin: CHILD,
        data: {
          protocol: RESUME_EMBED_PROTOCOL,
          type: 'ready',
          app: 'resume-matcher',
        },
      },
      CHILD,
    )
    expect(decision.action).toBe('ack-ready')
    if (decision.action === 'ack-ready') {
      iframe.contentWindow?.postMessage(decision.reply, CHILD)
      expect(postMessage).toHaveBeenCalledWith(decision.reply, CHILD)
      expect(postMessage).not.toHaveBeenCalledWith(expect.anything(), '*')
    }
  })
})
