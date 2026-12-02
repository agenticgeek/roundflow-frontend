import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearPendingTransfer, readPendingTransfer, stashPendingTransfer, takeTransferToken } from '@/lib/pending-transfer'

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  window.history.replaceState({}, '', '/')
})

describe('pending transfer token', () => {
  it('takes the token from the fragment, removes it from the address bar and keeps it for later', () => {
    window.history.replaceState({}, '', '/accept-transfer#token=tok')
    expect(takeTransferToken()).toBe('tok')
    expect(window.location.href).not.toContain('tok')
    expect(takeTransferToken()).toBe('tok')
    clearPendingTransfer()
    expect(takeTransferToken()).toBeNull()
  })

  it('forgets it after 24 hours and ignores damaged values', () => {
    stashPendingTransfer('tok')
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 24 * 60 * 60 * 1000)
    expect(readPendingTransfer()).toBeNull()
    vi.restoreAllMocks()
    for (const bad of ['{', '{}', `{"at":${Date.now()}}`, `{"at":${Date.now()},"token":""}`]) {
      localStorage.setItem('rf_pending_transfer', bad)
      expect(readPendingTransfer()).toBeNull()
    }
  })

  it('never throws when storage is blocked', () => {
    const blocked = () => {
      throw new Error('blocked')
    }
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked)
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
    stashPendingTransfer('tok')
    clearPendingTransfer()
    expect(readPendingTransfer()).toBeNull()
  })
})
