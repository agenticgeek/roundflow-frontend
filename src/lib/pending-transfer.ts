const KEY = 'rf_pending_transfer'
/** Same life as the link itself. */
const TTL_MS = 24 * 60 * 60 * 1000

/**
 * The account transfer link's token, kept across sign-in: a Google redirect, or a sign-up confirmation email that opens
 * in a new tab (so localStorage, not sessionStorage). It never goes into a URL we hand to Supabase or Google, and it is
 * useless without a login for the address it was sent to.
 */
export function stashPendingTransfer(token: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ token, at: Date.now() }))
  } catch {
    // Storage blocked: the person has to open the emailed link again after signing in.
  }
}

export function clearPendingTransfer() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing was stored.
  }
}

export function readPendingTransfer(): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { token?: unknown; at?: unknown } | null
    const fresh = typeof saved?.at === 'number' && Date.now() - saved.at < TTL_MS
    return fresh && typeof saved.token === 'string' && saved.token ? saved.token : null
  } catch {
    return null
  }
}

/** The token from `#token=…` (then removed from the address bar and history), else the saved one. */
export function takeTransferToken(): string | null {
  const token = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('token')?.trim()
  if (!token) return readPendingTransfer()
  stashPendingTransfer(token)
  window.history.replaceState(window.history.state, '', window.location.pathname)
  return token
}
