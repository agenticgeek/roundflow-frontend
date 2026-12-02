import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { Link } from 'react-router-dom'
import { AppShell } from '@/components/app/AppShell'
import { SettingsScreen } from '@/components/settings/SettingsScreen'
import { Modal } from '@/components/ui/modal'
import { appShellContent } from '@/content/app-shell'
import { onboardingGuideContent } from '@/content/onboarding-guide'
import { useAppQuickActions } from '@/hooks/use-app-quick-actions'
import { createAppQueryClient } from '@/lib/query-client'
import { resetTourSession } from '@/lib/onboarding-tour'
import { useUiStore } from '@/stores/ui.store'
import { setBootstrap } from '@/test/bootstrap'
import { server } from '@/test/msw/server'
import { API, gate } from '@/test/msw/typed'
import { renderWithProviders } from '@/test/render'

const PREFERENCES = `${API}/auth/me/preferences`
const STORAGE_KEY = 'roundflow.app-tour-seen.anon'
const { steps } = onboardingGuideContent

let stored: Record<string, unknown>
let gets: number
let patches: unknown[]

/** A small preferences API that remembers what it is sent. */
function servePreferences() {
  server.use(
    http.get(PREFERENCES, () => {
      gets += 1
      return HttpResponse.json({ preferences: stored })
    }),
    http.patch(PREFERENCES, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>
      patches.push(body)
      stored = { ...stored, ...body }
      return HttpResponse.json({ preferences: stored })
    }),
  )
}

function Page({ children }: { children?: React.ReactNode }) {
  return (
    <AppShell quickActions={useAppQuickActions()}>
      <button type="button">page button</button>
      <Link to="/customers">leave</Link>
      {children}
    </AppShell>
  )
}

const renderDashboard = (children?: React.ReactNode, options = {}) =>
  renderWithProviders(<Page>{children}</Page>, { route: '/dashboard', ...options })

const tour = () => screen.queryByRole('dialog', { name: 'Quick tour' })
const findTour = () => screen.findByRole('dialog', { name: 'Quick tour' })
const button = (name: string) => screen.getByRole('button', { name })

/** A new browser with the same account, or the same browser after a reload. */
function forgetSession({ storage = false } = {}) {
  resetTourSession()
  if (storage) localStorage.clear()
}

async function expectNoTour() {
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
  expect(tour()).not.toBeInTheDocument()
}

beforeEach(() => {
  localStorage.clear()
  resetTourSession()
  stored = {}
  gets = 0
  patches = []
  servePreferences()
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('first-run tour: when it opens', () => {
  it.each(['ADMIN', 'MANAGER'] as const)('opens once for a new %s on the Dashboard', async (role) => {
    setBootstrap({ role })
    renderDashboard()
    const dialog = await findTour()
    expect(within(dialog).getByText('Step 1 of 6')).toBeInTheDocument()
    expect(within(dialog).getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
  })

  it.each([
    ['a technician', { role: 'TECHNICIAN', isTechnician: true, canMutate: false }],
    ['an unfinished (or skipped) setup', { setupCompleted: false }],
    ['a bootstrap that is still loading', { ready: false }],
  ] as const)('stays closed for %s, without asking the API', async (_case, overrides) => {
    setBootstrap(overrides)
    renderDashboard()
    await expectNoTour()
    expect(gets).toBe(0)
  })

  it('only opens by itself on the Dashboard', async () => {
    renderWithProviders(<Page />, { route: '/customers' })
    await expectNoTour()
    expect(gets).toBe(0)
  })

  it('never opens on top of another dialog', async () => {
    renderDashboard(
      <Modal open onClose={vi.fn()} title="Something else">
        body
      </Modal>,
    )
    await waitFor(() => expect(gets).toBe(1))
    await expectNoTour()
    expect(screen.getByRole('dialog', { name: 'Something else' })).toBeInTheDocument()
  })

  it('closes when the page goes away, without counting as seen', async () => {
    const { unmount } = renderDashboard()
    await findTour()
    unmount()
    expect(useUiStore.getState().tourOpen).toBe(false)
    expect(patches).toEqual([])
  })
})

describe('first-run tour: remembered', () => {
  it('skipping is saved to the API and holds in this browser and on another device', async () => {
    const first = renderDashboard()
    await findTour()
    await first.user.click(button('Skip tour'))
    expect(tour()).not.toBeInTheDocument()
    await waitFor(() => expect(patches).toEqual([{ appTourSeen: true }]))
    first.unmount()

    // Same browser after a reload: storage answers, so the API isn't asked.
    forgetSession()
    gets = 0
    const second = renderDashboard()
    await expectNoTour()
    expect(gets).toBe(0)
    second.unmount()

    // Another device: the API answers.
    forgetSession({ storage: true })
    renderDashboard()
    await waitFor(() => expect(gets).toBe(1))
    await expectNoTour()
  })

  it('finishing walks through every step and is saved too', async () => {
    const { user } = renderDashboard()
    const dialog = await findTour()
    for (const [index, step] of steps.entries()) {
      expect(within(dialog).getByRole('heading', { name: step.title, level: 3 })).toBeInTheDocument()
      expect(within(dialog).getByText(`Step ${index + 1} of ${steps.length}`)).toBeInTheDocument()
      if (index < steps.length - 1) await user.click(button('Next'))
    }
    expect(screen.queryByRole('button', { name: 'Skip tour' })).not.toBeInTheDocument()
    await user.click(button('Done'))
    expect(tour()).not.toBeInTheDocument()
    await waitFor(() => expect(patches).toEqual([{ appTourSeen: true }]))
    expect(localStorage.getItem(STORAGE_KEY)).toBe('1')
  })

  it('stays closed, and the app works, when the preferences cannot be loaded', async () => {
    let failed = 0
    server.use(
      http.get(PREFERENCES, () => {
        failed += 1
        return HttpResponse.json({ error: 'down' }, { status: 500 })
      }),
    )
    renderDashboard()
    await waitFor(() => expect(failed).toBe(1))
    await expectNoTour()
    expect(button('page button')).toBeEnabled()
  })

  it('closes quietly and stays closed when both the API and storage refuse the save', async () => {
    const saving = gate()
    server.use(
      http.patch(PREFERENCES, async () => {
        await saving.wait()
        return HttpResponse.json({ error: 'down' }, { status: 500 })
      }),
    )
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const queryClient = createAppQueryClient()
    const first = renderDashboard(undefined, { queryClient })
    await findTour()
    await first.user.click(button('Skip tour'))
    expect(tour()).not.toBeInTheDocument()
    saving.release()
    await waitFor(() => expect(queryClient.getMutationCache().getAll()[0]?.state.status).toBe('error'))
    expect(useUiStore.getState().toasts.filter((toast) => toast.message === 'down')).toEqual([])
    first.unmount()

    renderDashboard()
    await expectNoTour()
  })
})

describe('first-run tour: keyboard', () => {
  it('starts on Next, traps Tab, moves with Enter and closes with Escape', async () => {
    const { user } = renderDashboard()
    await findTour()
    expect(button('Next')).toHaveFocus()

    await user.keyboard('{Enter}')
    expect(screen.getByText('Step 2 of 6')).toBeInTheDocument()
    expect(button('Next')).toHaveFocus()

    await user.tab()
    expect(button('Skip tour')).toHaveFocus()
    await user.tab({ shift: true })
    expect(button('Next')).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(tour()).not.toBeInTheDocument()
    await waitFor(() => expect(patches).toEqual([{ appTourSeen: true }]))
    await user.click(button('page button'))
    expect(button('page button')).toHaveFocus()
  })

  it('keeps focus in the dialog when Back disappears on the first step', async () => {
    const { user } = renderDashboard()
    await findTour()
    await user.click(button('Next'))
    await user.click(button('Next'))
    await user.click(button('Back'))
    expect(button('Back')).toHaveFocus()
    await user.click(button('Back'))
    expect(screen.getByText('Step 1 of 6')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument()
    expect(button('Next')).toHaveFocus()
  })
})

describe('first-run tour: the highlighted sidebar item', () => {
  it('points at real sidebar items that a manager can see too', () => {
    for (const step of steps) {
      const item = appShellContent.sidebar.nav.find((entry) => entry.id === step.navId)
      expect(item, step.navId).toBeDefined()
      expect(item).not.toHaveProperty('adminOnly')
    }
  })

  it('outlines the visible item, and follows it when the window changes to a phone size', async () => {
    let width = 184
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      () => ({ top: 80, left: 12, width, height: 34 }) as DOMRect,
    )
    renderDashboard()
    await findTour()
    expect(screen.getByTestId('tour-highlight')).toHaveStyle({ top: '80px', left: '12px', width: '184px', height: '34px' })
    expect(screen.queryByText(/Find it in the menu/)).not.toBeInTheDocument()

    width = 0
    fireEvent(window, new Event('resize'))
    expect(screen.queryByTestId('tour-highlight')).not.toBeInTheDocument()
    expect(screen.getByText(/Find it in the menu at the top right\./)).toBeInTheDocument()
  })

  it('shows just the card when the item is not there at all', async () => {
    const { user } = renderDashboard()
    await findTour()
    document.querySelector('[data-nav-id="round-planner"]')?.removeAttribute('data-nav-id')
    await user.click(button('Next'))
    expect(screen.getByRole('heading', { name: 'Round Planner', level: 3 })).toBeInTheDocument()
    expect(screen.queryByTestId('tour-highlight')).not.toBeInTheDocument()
    expect(screen.queryByText(/Find it in the menu/)).not.toBeInTheDocument()
  })
})

describe('replaying the tour from Settings', () => {
  it('opens from the first step every time, for someone who has seen it', async () => {
    localStorage.setItem(STORAGE_KEY, '1')
    const { user } = renderWithProviders(
      <Page>
        <SettingsScreen />
      </Page>,
      { route: '/settings' },
    )
    await user.click(button('Take the app tour'))
    await user.click(button('Next'))
    await user.click(button('Skip tour'))
    expect(tour()).not.toBeInTheDocument()
    expect(button('Take the app tour')).toHaveFocus()

    await user.click(button('Take the app tour'))
    expect(screen.getByText('Step 1 of 6')).toBeInTheDocument()
  })

  it.each([
    ['a technician', { role: 'TECHNICIAN', isTechnician: true, canMutate: false }],
    ['an unfinished setup', { setupCompleted: false }],
  ] as const)('is not offered to %s', (_case, overrides) => {
    setBootstrap(overrides)
    renderWithProviders(<SettingsScreen />, { route: '/settings' })
    expect(screen.queryByRole('button', { name: 'Take the app tour' })).not.toBeInTheDocument()
  })
})
