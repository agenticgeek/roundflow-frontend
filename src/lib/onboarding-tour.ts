import { readStored, writeStored } from '@/lib/safe-storage'

/** Key in the user's preferences bag (`/auth/me/preferences`): true once the tour was skipped or finished. */
export const TOUR_SEEN_PREFERENCE = 'appTourSeen'

/** Seen this session: keeps the tour closed even when both the API and storage refuse the write. */
const seenInMemory = new Set<string>()

const keyFor = (userId?: string) => `roundflow.app-tour-seen.${userId ?? 'anon'}`

/** Has this user skipped or finished the tour in this browser? The API holds the cross-device answer. */
export function isTourSeenLocally(userId?: string): boolean {
  const key = keyFor(userId)
  return seenInMemory.has(key) || readStored(key) === '1'
}

/** Remember it for this user, in this browser. */
export function markTourSeenLocally(userId?: string): void {
  const key = keyFor(userId)
  seenInMemory.add(key)
  writeStored(key, '1')
}

/** Test seam: forget what was seen this session. */
export function resetTourSession(): void {
  seenInMemory.clear()
}
