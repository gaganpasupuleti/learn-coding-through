/** Faculty-facing Mailing (renamed from Email Station) — digest compose helpers. */

export const MAILING_SECTION_KEY = 'email-station' as const

export const LIVE_SEND_CONFIRM_WORD = 'SEND' as const

export const MAILING_COPY = {
  title: 'Mailing',
  description:
    'Compose a job digest and send it to selected active students. Preview, test, and dry run are safe; live send is gated.',
  recipientsHeading: 'Recipients',
  recipientsHint: 'Pick individual active students from the roster.',
  composeHeading: 'Compose digest',
  advancedKeySummary: 'Advanced: mail API key',
  advancedKeyHint:
    'Optional fallback when the signed-in session cannot authorize mail ops. Prefer your admin login; only enter a key if send/preview fails.',
  keyConfigured: 'Mail API key saved for this browser',
  changeKey: 'Change',
  saveKey: 'Save key',
  keyPlaceholder: 'Mail API key',
  liveSendWarning:
    'Live send stays disabled until you preview the digest, select recipients, type SEND, and the server has mail delivery enabled.',
  liveSendGateHint: 'Preview first, then confirm with SEND before a live delivery.',
} as const

/** Copy that must not appear in faculty Mailing UI. */
export const MAILING_BANNED_PATTERN =
  /email station|jobspy|batch targeting|group targeting|target by batch|target by group/i

export function isFacultySafeMailingCopy(text: string): boolean {
  return !MAILING_BANNED_PATTERN.test(text)
}

export const EMAIL_MAX_JOBS_OPTIONS = [5, 10, 20, 30, 50] as const

/** ponytail: mail endpoints still accept X-Admin-Key; keep form collapsed until an action needs it. */
export function shouldPromptForMailKey(hasStoredKey: boolean, actionRequested: boolean): boolean {
  return actionRequested && !hasStoredKey
}

export type LiveSendGateInput = {
  selectedCount: number
  hasPreview: boolean
  confirmText: string
}

/** Live send requires preview + recipients + explicit SEND confirmation. */
export function canAttemptLiveSend(input: LiveSendGateInput): boolean {
  return (
    input.selectedCount > 0 &&
    input.hasPreview &&
    input.confirmText.trim().toUpperCase() === LIVE_SEND_CONFIRM_WORD
  )
}

export function liveSendBlockReason(input: LiveSendGateInput): string | null {
  if (!input.hasPreview) return 'Preview the digest before a live send.'
  if (input.selectedCount <= 0) return 'Select at least one student.'
  if (input.confirmText.trim().toUpperCase() !== LIVE_SEND_CONFIRM_WORD) {
    return `Type ${LIVE_SEND_CONFIRM_WORD} to unlock live send.`
  }
  return null
}

export function liveSendConfirmPrompt(selectedCount: number): string {
  return `Send this digest live to ${selectedCount} selected student${selectedCount === 1 ? '' : 's'}? This cannot be undone from Admin.`
}
