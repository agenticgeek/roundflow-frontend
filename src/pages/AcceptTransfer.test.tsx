import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { Route, Routes } from 'react-router-dom'
import { renderWithProviders } from '@/test/render'
import { server } from '@/test/msw/server'
import { API, apiError } from '@/test/msw/typed'

const { auth, ctx } = vi.hoisted(() => ({
  auth: { signUp: vi.fn(), signInWithPassword: vi.fn(), signInWithOAuth: vi.fn(), signOut: vi.fn() },
  ctx: { session: null as { access_token: string; user: { email: string; user_metadata?: Record<string, unknown> } } | null },
}))
vi.mock('@/lib/supabase', () => ({
  getCachedAccessToken: () => null,
  refreshAccessToken: async () => null,
  supabase: { auth },
}))
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ session: ctx.session, loading: false }) }))

import AcceptTransfer from '@/pages/AcceptTransfer'
import { readPendingTransfer } from '@/lib/pending-transfer'

const signedInAs = (email: string, user_metadata: Record<string, unknown> = { full_name: 'Nina New' }) => ({
  access_token: 'at',
  user: { email, user_metadata },
})
const invalidLink = () => apiError(410, 'gone', 'TRANSFER_LINK_INVALID')
const preview = vi.fn()
const accept = vi.fn()
const signup = vi.fn()

function open(hash = '#token=tok') {
  window.history.replaceState({}, '', `/accept-transfer${hash}`)
  return renderWithProviders(
    <Routes>
      <Route path="/accept-transfer" element={<AcceptTransfer />} />
      <Route path="/dashboard" element={<p>dashboard page</p>} />
    </Routes>,
    { route: '/accept-transfer' },
  )
}

beforeEach(() => {
  // jsdom has no matchMedia; the layout asks for prefers-reduced-motion.
  window.matchMedia = (() => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia
  ctx.session = null
  for (const fn of Object.values(auth)) fn.mockReset().mockResolvedValue({ data: {}, error: null })
  for (const fn of [preview, accept, signup]) fn.mockReset()
  server.use(
    http.post(`${API}/owner-transfer/preview`, async ({ request }) => {
      preview(await request.json())
      return HttpResponse.json({ email: 'new@example.com', expiresAt: '2026-12-04T00:00:00.000Z' })
    }),
    http.post(`${API}/owner-transfer/accept`, async ({ request }) => {
      accept(request.headers.get('authorization'), await request.json())
      return new HttpResponse(null, { status: 204 })
    }),
    http.post(`${API}/auth/signup`, () => {
      signup()
      return HttpResponse.json({})
    }),
  )
})
afterEach(() => {
  expect(signup).not.toHaveBeenCalled() // no path through this page creates a business
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('AcceptTransfer', () => {
  it('signed in with the right address: says what changes, accepts on a click, and opens the app', async () => {
    ctx.session = signedInAs('NEW@example.com')
    const { user } = open()
    const button = await screen.findByRole('button', { name: 'Accept the transfer' })
    expect(screen.getByText(/Stripe and GoCardless are not changed/)).toBeInTheDocument()
    expect(accept).not.toHaveBeenCalled()
    expect(window.location.hash).toBe('')
    await user.click(button)
    expect(await screen.findByText('dashboard page')).toBeInTheDocument()
    expect(preview).toHaveBeenCalledWith({ token: 'tok' })
    expect(accept).toHaveBeenCalledWith('Bearer at', { token: 'tok', name: 'Nina New' })
    expect(readPendingTransfer()).toBeNull()
  })

  it.each([[{}], [{ name: 5 }]])('asks for a name when the login has none (%o), and sends the typed one', async (metadata) => {
    ctx.session = signedInAs('new@example.com', metadata)
    const { user } = open()
    const button = await screen.findByRole('button', { name: 'Accept the transfer' })
    await user.click(button)
    expect(screen.getByText('Enter your name.')).toBeInTheDocument()
    expect(accept).not.toHaveBeenCalled()
    await user.type(screen.getByLabelText('Your name'), ' Sam Lee ')
    await user.click(button)
    expect(await screen.findByText('dashboard page')).toBeInTheDocument()
    expect(accept).toHaveBeenCalledWith('Bearer at', { token: 'tok', name: 'Sam Lee' })
  })

  it('Google: keeps the token in this browser, not in the redirect, and shows a failure', async () => {
    auth.signInWithOAuth.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: new Error('Google is down') })
    const { user } = open()
    const google = await screen.findByRole('button', { name: /google/i })
    await user.click(google)
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: { login_hint: 'new@example.com', prompt: 'select_account' },
      },
    })
    expect(JSON.stringify(auth.signInWithOAuth.mock.calls)).not.toContain('tok"')
    expect(readPendingTransfer()).toBe('tok')
    await user.click(google)
    expect(await screen.findByText('Google is down')).toBeInTheDocument()
  })

  it('password, new login: validates, signs up with the fixed address and asks to check the email', async () => {
    const { user } = open()
    const create = await screen.findByRole('button', { name: 'Create login' })
    expect(screen.getByLabelText('Email')).toHaveAttribute('readonly')
    await user.type(screen.getByLabelText('Password'), 'short')
    await user.click(create)
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Password'), '12345')
    await user.click(create)
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Confirm password'), 'short12345')
    auth.signUp.mockResolvedValueOnce({ data: {}, error: new Error('Signups are off') })
    await user.click(create)
    expect(await screen.findByText('Signups are off')).toBeInTheDocument()
    await user.click(create)
    expect(await screen.findByText('Check your email')).toBeInTheDocument()
    expect(auth.signUp).toHaveBeenLastCalledWith({
      email: 'new@example.com',
      password: 'short12345',
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    })
    await user.click(screen.getByRole('button', { name: 'Sign in instead' }))
    expect(screen.getByRole('link', { name: 'Forgot password?' })).toBeInTheDocument()
  })

  it.each([
    ['an address that already has a login gets the same screen', { data: {}, error: new Error('User already registered') }, true],
    ['a session straight away needs no email', { data: { session: {} }, error: null }, false],
  ])('password sign-up: %s', async (_label, result, checkEmail) => {
    auth.signUp.mockResolvedValue(result)
    const { user } = open()
    await user.type(await screen.findByLabelText('Password'), 'Window1234')
    await user.type(screen.getByLabelText('Confirm password'), 'Window1234')
    await user.click(screen.getByRole('button', { name: 'Create login' }))
    await waitFor(() => expect(auth.signUp).toHaveBeenCalled())
    if (checkEmail) expect(await screen.findByText('Check your email')).toBeInTheDocument()
    else expect(await screen.findByRole('button', { name: 'Create login' })).toBeEnabled()
  })

  it('password, existing login: signs in and shows failures', async () => {
    auth.signInWithPassword
      .mockResolvedValueOnce({ error: new Error('Invalid login credentials') })
      .mockResolvedValueOnce({ error: new Error('Email not confirmed') })
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'I already have a login' }))
    await user.type(screen.getByLabelText('Password'), 'pw')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Wrong email or password')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Email not confirmed')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'new@example.com', password: 'pw' })
    await user.click(screen.getByRole('button', { name: 'I need to create a login' }))
    expect(screen.getByRole('button', { name: 'Create login' })).toBeInTheDocument()
  })

  it('signed in as the old owner: guides them to sign out first and keeps the link', async () => {
    ctx.session = signedInAs('old@example.com')
    const { user } = open()
    expect(await screen.findByRole('heading', { name: 'Sign out first' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Accept the transfer' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sign out and continue' }))
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(readPendingTransfer()).toBe('tok')
  })

  it('declining on the wrong account forgets the link and leaves', async () => {
    ctx.session = signedInAs('old@example.com')
    const { user } = open()
    const decline = await screen.findByRole('button', { name: 'Don’t accept the transfer' })
    const assign = vi.fn()
    vi.stubGlobal('location', { pathname: '/accept-transfer', assign })
    await user.click(decline)
    expect(assign).toHaveBeenCalledWith('/')
    expect(readPendingTransfer()).toBeNull()
  })

  it('a link that no longer works, on opening and on accepting', async () => {
    ctx.session = signedInAs('new@example.com')
    server.use(http.post(`${API}/owner-transfer/accept`, invalidLink))
    const first = open()
    await first.user.click(await screen.findByRole('button', { name: 'Accept the transfer' }))
    expect(await screen.findByRole('heading', { name: 'This link no longer works' })).toBeInTheDocument()
    expect(readPendingTransfer()).toBeNull()
    first.unmount()

    server.use(http.post(`${API}/owner-transfer/preview`, invalidLink))
    open()
    expect(await screen.findByRole('link', { name: 'Go to log in' })).toBeInTheDocument()
  })

  it('a login that already has an account is refused, with the reason', async () => {
    ctx.session = signedInAs('new@example.com')
    server.use(http.post(`${API}/owner-transfer/accept`, () => apiError(409, 'This login already has a RoundFlow account.', 'PROFILE_EXISTS')))
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'Accept the transfer' }))
    expect(await screen.findByText('This login already has a RoundFlow account.')).toBeInTheDocument()
  })

  it('a failed check can be retried', async () => {
    server.use(http.post(`${API}/owner-transfer/preview`, () => apiError(500, 'Server error'), { once: true }))
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('button', { name: 'Create login' })).toBeInTheDocument()
  })

  it('without a token it asks for the emailed link and calls nothing', () => {
    open('')
    expect(screen.getByRole('heading', { name: 'Open the link in your email' })).toBeInTheDocument()
    expect(preview).not.toHaveBeenCalled()
  })
})
