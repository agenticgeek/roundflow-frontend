import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { useLocation } from 'react-router-dom'
import { SettingsScreen } from '@/components/settings/SettingsScreen'
import { supabase } from '@/lib/supabase'
import { setBootstrap } from '@/test/bootstrap'
import { server } from '@/test/msw/server'
import { API, apiError } from '@/test/msw/typed'
import { renderWithProviders } from '@/test/render'

const PENDING = { newEmail: 'new@example.com', expiresAt: '2026-12-04T10:00:00.000Z', createdAt: '2026-12-03T10:00:00.000Z', expired: false }
const started = vi.fn()

function Where() {
  return <p data-testid="path">{useLocation().pathname}</p>
}

function open(pending: typeof PENDING | null = null, route = '/settings/account-transfer') {
  let current = pending
  server.use(
    http.get(`${API}/owner-transfer`, () => HttpResponse.json({ pending: current })),
    http.post(`${API}/owner-transfer`, async ({ request }) => {
      started(await request.json())
      current = PENDING
      return HttpResponse.json({ pending: current }, { status: 201 })
    }),
    http.delete(`${API}/owner-transfer`, () => new HttpResponse(null, { status: 204 })),
  )
  return renderWithProviders(
    <>
      <SettingsScreen />
      <Where />
    </>,
    { route },
  )
}

async function send(user: ReturnType<typeof open>['user'], email = 'new@example.com') {
  await user.type(await screen.findByLabelText('New email address'), email)
  await user.click(screen.getByRole('button', { name: 'Send transfer link' }))
  await user.click(await screen.findByRole('button', { name: 'Send link' }))
}

beforeEach(() => {
  started.mockReset()
})

describe('Settings › Account transfer', () => {
  it('opens from its address, says what is not changed, and starts after a confirmation', async () => {
    const { user } = open()
    expect(await screen.findByText(/Your business contact email, Stripe and GoCardless are not changed/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('New email address'), 'nope')
    await user.click(screen.getByRole('button', { name: 'Send transfer link' }))
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument()

    await user.clear(screen.getByLabelText('New email address'))
    await user.type(screen.getByLabelText('New email address'), 'new@example.com')
    await user.click(screen.getByRole('button', { name: 'Send transfer link' }))
    expect(await screen.findByRole('alertdialog')).toHaveAccessibleDescription(/warning to your current address/)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(started).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Send transfer link' }))
    await user.click(await screen.findByRole('button', { name: 'Send link' }))
    expect(await screen.findByText(/Waiting for new@example.com to accept/)).toBeInTheDocument()
    expect(started).toHaveBeenCalledWith({ newEmail: 'new@example.com' })
  })

  it('asks for a fresh sign-in, then signs out on an address that brings them back here', async () => {
    const signOut = vi.spyOn(supabase.auth, 'signOut')
    const { user } = open(null, '/settings')
    await user.click(screen.getByRole('button', { name: 'Account transfer' }))
    server.use(http.post(`${API}/owner-transfer`, () => apiError(403, 'x', 'RECENT_SIGN_IN_REQUIRED')))
    await send(user)
    await user.click(await screen.findByRole('button', { name: 'Sign in again' }))
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ scope: 'local' }))
    expect(screen.getByTestId('path')).toHaveTextContent('/settings/account-transfer')
  })

  it('shows any other failure', async () => {
    const { user } = open()
    server.use(http.post(`${API}/owner-transfer`, () => apiError(503, 'We could not send the transfer emails.', 'TRANSFER_EMAIL_FAILED')))
    await send(user)
    expect(await screen.findByText(/We could not send the transfer emails/)).toBeInTheDocument()
  })

  it('cancels a pending transfer, and reports a failed cancel', async () => {
    const { user } = open(PENDING)
    const cancel = await screen.findByRole('button', { name: 'Cancel transfer' })
    server.use(http.delete(`${API}/owner-transfer`, () => apiError(500, 'Could not cancel'), { once: true }))
    await user.click(cancel)
    expect(await screen.findByText(/Could not cancel/)).toBeInTheDocument()
    await user.click(cancel)
    await waitFor(() => expect(screen.queryByText(/Waiting for/)).not.toBeInTheDocument())
  })

  it('shows an expired transfer', async () => {
    open({ ...PENDING, expired: true })
    expect(await screen.findByText(/The link sent to new@example.com has expired/)).toBeInTheDocument()
  })

  it('a failed load can be retried', async () => {
    const { user } = open()
    server.use(http.get(`${API}/owner-transfer`, () => apiError(500, 'x'), { once: true }))
    await user.click(await screen.findByRole('button', { name: 'Retry' }))
    expect(await screen.findByLabelText('New email address')).toBeInTheDocument()
  })

  it('is not offered to a MANAGER, even by address', async () => {
    setBootstrap({ role: 'MANAGER' })
    open()
    expect(screen.queryByRole('button', { name: 'Account transfer' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('New email address')).not.toBeInTheDocument()
  })
})
