import { describe, expect, it } from 'vitest'

import {
  LIVE_SEND_CONFIRM_WORD,
  MAILING_COPY,
  MAILING_SECTION_KEY,
  canAttemptLiveSend,
  isFacultySafeMailingCopy,
  liveSendBlockReason,
  liveSendConfirmPrompt,
  shouldPromptForMailKey,
} from './mailingModel'

describe('mailingModel', () => {
  it('keeps the email-station section key for nav compat', () => {
    expect(MAILING_SECTION_KEY).toBe('email-station')
  })

  it('uses Mailing branding without batch/group targeting claims', () => {
    expect(MAILING_COPY.title).toBe('Mailing')
    expect(isFacultySafeMailingCopy(MAILING_COPY.title)).toBe(true)
    expect(isFacultySafeMailingCopy(MAILING_COPY.description)).toBe(true)
    expect(isFacultySafeMailingCopy(MAILING_COPY.recipientsHint)).toBe(true)
    expect(isFacultySafeMailingCopy(MAILING_COPY.advancedKeyHint)).toBe(true)
    expect(isFacultySafeMailingCopy(MAILING_COPY.liveSendWarning)).toBe(true)
    expect(isFacultySafeMailingCopy('Email Station')).toBe(false)
    expect(isFacultySafeMailingCopy('Target by batch')).toBe(false)
    expect(isFacultySafeMailingCopy('group targeting')).toBe(false)
    expect(isFacultySafeMailingCopy('JobSpy')).toBe(false)
  })

  it('only prompts for mail API key when an action needs it and none is stored', () => {
    expect(shouldPromptForMailKey(true, true)).toBe(false)
    expect(shouldPromptForMailKey(false, false)).toBe(false)
    expect(shouldPromptForMailKey(false, true)).toBe(true)
  })

  it('gates live send on preview, recipients, and SEND confirmation', () => {
    expect(
      canAttemptLiveSend({ selectedCount: 3, hasPreview: true, confirmText: LIVE_SEND_CONFIRM_WORD }),
    ).toBe(true)
    expect(canAttemptLiveSend({ selectedCount: 3, hasPreview: false, confirmText: 'SEND' })).toBe(false)
    expect(canAttemptLiveSend({ selectedCount: 0, hasPreview: true, confirmText: 'SEND' })).toBe(false)
    expect(canAttemptLiveSend({ selectedCount: 2, hasPreview: true, confirmText: 'send' })).toBe(true)
    expect(canAttemptLiveSend({ selectedCount: 2, hasPreview: true, confirmText: 'yes' })).toBe(false)
    expect(liveSendBlockReason({ selectedCount: 2, hasPreview: false, confirmText: 'SEND' })).toMatch(
      /preview/i,
    )
    expect(liveSendConfirmPrompt(1)).toContain('1 selected student')
    expect(liveSendConfirmPrompt(4)).toContain('4 selected students')
  })
})
