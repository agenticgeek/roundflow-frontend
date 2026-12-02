import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const { supabaseAuth, authApi } = vi.hoisted(() => ({
  supabaseAuth: { getSession: vi.fn(), onAuthStateChange: vi.fn(), signOut: vi.fn() },
  authApi: { getMe: vi.fn(), signup: vi.fn() },
}))
vi.mock('@/lib/supabase', () => ({
  getCachedAccessToken: () => 't',
  refreshAccessToken: async () => 't',
  supabase: { auth: supabaseAuth },
}))
vi.mock('@/api/auth.api', () => ({ authApi }))

import { AuthProvider, useAuth } from '@/lib/auth'
import { ApiError } from '@/lib/errors'
import { readPendingTransfer, stashPendingTransfer } from '@/lib/pending-transfer'

const replace = vi.fn()
const assign = vi.fn()

function Who() {
  const { session, loading } = useAuth()
  return <p>{loading ? 'loading' : (session?.user.email ?? 'signed out')}</p>
}

function open(pathname: string) {
  vi.stubGlobal('location', { pathname, search: '', hash: '', origin: 'http://localhost:3000', replace, assign })
  return render(
    <AuthProvider>
      <Who />
    </AuthProvider>,
  )
}

beforeEach(() => {
  for (const fn of [replace, assign, ...Object.values(supabaseAuth), ...Object.values(authApi)]) fn.mockReset()
  supabaseAuth.getSession.mockResolvedValue({
    data: { session: { access_token: 'at', user: { id: 'sb-new', email: 'new@example.com', user_metadata: {} } } },
    error: null,
  })
  supabaseAuth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: () => {} } } })
  supabaseAuth.signOut.mockResolvedValue({ error: null })
  authApi.getMe.mockRejectedValue(new ApiError(404, 'Profile not found'))
  authApi.signup.mockResolvedValue({})
})
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('AuthProvider and account transfers', () => {
  it('signed in on the way to accepting (Google or a confirmed sign-up): goes back to the transfer page, no new business', async () => {
    stashPendingTransfer('tok')
    open('/auth/callback')
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/accept-transfer'))
    expect(authApi.signup).not.toHaveBeenCalled()
    expect(screen.getByText('loading')).toBeInTheDocument()
  })

  it('never provisions on the transfer page itself', async () => {
    open('/accept-transfer')
    expect(await screen.findByText('new@example.com')).toBeInTheDocument()
    expect(authApi.signup).not.toHaveBeenCalled()
    expect(replace).not.toHaveBeenCalled()
  })

  it('an ordinary new sign-up still gets its business', async () => {
    open('/auth/callback')
    await waitFor(() => expect(authApi.signup).toHaveBeenCalledOnce())
  })

  it('someone with an account drops a leftover token, except on the transfer page', async () => {
    authApi.getMe.mockResolvedValue({ id: 'p1' })
    stashPendingTransfer('tok')
    const { unmount } = open('/accept-transfer')
    await screen.findByText('new@example.com')
    expect(readPendingTransfer()).toBe('tok')
    unmount()
    open('/dashboard')
    await screen.findByText('new@example.com')
    expect(readPendingTransfer()).toBeNull()
  })

  it('a login whose account was transferred away is told so and can sign out', async () => {
    authApi.signup.mockRejectedValue(new ApiError(403, 'This RoundFlow account was transferred to another login.', 'ACCOUNT_TRANSFERRED'))
    open('/dashboard')
    expect(await screen.findByText('This RoundFlow account was transferred to another login.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(supabaseAuth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/login'))
  })
})
