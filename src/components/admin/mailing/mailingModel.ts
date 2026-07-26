/** Faculty-facing Mailing (renamed from Email Station) — digest compose helpers. */

export const MAILING_SECTION_KEY = 'email-station' as const

export const MAILING_COPY = {
  title: 'Mailing',
  description:
    'Compose a job digest and send it to selected active students. Preview and test send are safe; live send requires mail to be enabled on the server.',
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
    'Live send to selected students stays disabled until JOB_MAIL_ENABLED=true is set on the server.',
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
