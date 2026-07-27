/**
 * Parent-side Code Quest ↔ Resume Matcher embed handshake (codequest-resume-embed/v1).
 * Identity-only — no tokens, JWTs, pairing secrets, or private emails.
 */
export const RESUME_EMBED_PROTOCOL = 'codequest-resume-embed/v1' as const

export type ResumeEmbedReadyMessage = {
  protocol: typeof RESUME_EMBED_PROTOCOL
  type: 'ready'
  app: 'resume-matcher'
}

export type ResumeEmbedParentMessage = {
  protocol: typeof RESUME_EMBED_PROTOCOL
  type: 'parent'
  parent: 'codequest'
}

export type ResumeEmbedParentAckMessage = {
  protocol: typeof RESUME_EMBED_PROTOCOL
  type: 'parent-ack'
}

export function buildEmbedParentMessage(): ResumeEmbedParentMessage {
  return {
    protocol: RESUME_EMBED_PROTOCOL,
    type: 'parent',
    parent: 'codequest',
  }
}

export function parseEmbedReadyMessage(data: unknown): ResumeEmbedReadyMessage | null {
  if (!data || typeof data !== 'object') return null
  const msg = data as Record<string, unknown>
  if (msg.protocol !== RESUME_EMBED_PROTOCOL) return null
  if (msg.type !== 'ready') return null
  if (msg.app !== 'resume-matcher') return null
  return {
    protocol: RESUME_EMBED_PROTOCOL,
    type: 'ready',
    app: 'resume-matcher',
  }
}

export function parseEmbedParentAckMessage(data: unknown): ResumeEmbedParentAckMessage | null {
  if (!data || typeof data !== 'object') return null
  const msg = data as Record<string, unknown>
  if (msg.protocol !== RESUME_EMBED_PROTOCOL) return null
  if (msg.type !== 'parent-ack') return null
  return {
    protocol: RESUME_EMBED_PROTOCOL,
    type: 'parent-ack',
  }
}

export type EmbedHandshakeDecision =
  | { action: 'ignore' }
  | { action: 'ack-ready'; reply: ResumeEmbedParentMessage }
  | { action: 'parent-ack' }

/**
 * Validate a child→parent message. Wrong origins and unknown payloads are ignored.
 */
export function decideEmbedHandshake(
  event: Pick<MessageEvent, 'origin' | 'data'>,
  allowedChildOrigin: string | null,
): EmbedHandshakeDecision {
  if (!allowedChildOrigin || event.origin !== allowedChildOrigin) {
    return { action: 'ignore' }
  }
  if (parseEmbedReadyMessage(event.data)) {
    return { action: 'ack-ready', reply: buildEmbedParentMessage() }
  }
  if (parseEmbedParentAckMessage(event.data)) {
    return { action: 'parent-ack' }
  }
  return { action: 'ignore' }
}

export function attachResumeEmbedHandshake(
  getIframe: () => HTMLIFrameElement | null,
  allowedChildOrigin: string | null,
  onReady?: () => void,
): () => void {
  if (!allowedChildOrigin) return () => {}

  const handler = (event: MessageEvent) => {
    const iframe = getIframe()
    if (!iframe?.contentWindow || event.source !== iframe.contentWindow) return
    const decision = decideEmbedHandshake(event, allowedChildOrigin)
    switch (decision.action) {
      case 'ignore':
        return
      case 'ack-ready': {
        iframe.contentWindow.postMessage(decision.reply, allowedChildOrigin)
        onReady?.()
        return
      }
      case 'parent-ack': {
        onReady?.()
        return
      }
      default: {
        const _exhaustive: never = decision
        return _exhaustive
      }
    }
  }

  window.addEventListener('message', handler)
  return () => window.removeEventListener('message', handler)
}
