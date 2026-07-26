import { describe, expect, it } from 'vitest'

import {
  MAILING_COPY,
  MAILING_SECTION_KEY,
  isFacultySafeMailingCopy,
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
    expect(isFacultySafeMailingCopy('Email Station')).toBe(false)
    expect(isFacultySafeMailingCopy('Target by batch')).toBe(false)
    expect(isFacultySafeMailingCopy('group targeting')).toBe(false)
  })

  it('only prompts for mail API key when an action needs it and none is stored', () => {
    expect(shouldPromptForMailKey(true, true)).toBe(false)
    expect(shouldPromptForMailKey(false, false)).toBe(false)
    expect(shouldPromptForMailKey(false, true)).toBe(true)
  })
})
