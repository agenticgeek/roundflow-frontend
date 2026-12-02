import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { HttpResponse, http, type JsonBodyType } from 'msw'
import { CustomersScreen } from '@/components/customers/CustomersScreen'
import type { SetupStep9BulkInput } from '@/api/types'
import { queryKeys } from '@/lib/query-keys'
import { server } from '@/test/msw/server'
import { API } from '@/test/msw/typed'
import { renderWithProviders } from '@/test/render'

vi.mock('@/features/customers/hooks/useCustomers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/customers/hooks/useCustomers')>()),
  useCustomers: () => ({ data: { customers: [], summary: {} }, isPending: false, isFetching: false, isError: false }),
}))
vi.mock('@/features/rounds/hooks/useRounds', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/rounds/hooks/useRounds')>()),
  useRounds: () => ({
    data: [
      { id: 'r6', name: 'Amble 6-weekly', frequency: 'SIX_WEEKLY' },
      { id: 'r0', name: 'No frequency', frequency: null },
    ],
  }),
}))
vi.mock('@/features/settings/hooks/useSettings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/settings/hooks/useSettings')>()),
  useServiceAreas: () => ({ data: [{ id: 'a1', name: 'Alnwick' }] }),
  useServices: () => ({
    data: [
      { id: 's1', name: 'Windows', defaultPrice: '18' },
      { id: 's2', name: 'Gutters', defaultPrice: '40' },
    ],
  }),
}))

const csv = [
  'First name,Last name,Mobile phone,Email,Service street 1,Service city,Service postcode',
  'Oliver,Clarke,07500 208733,oliver@example.com,63 Manor Road,Alnwick,NE66 1TD',
  'Oliver,Clarke,07500 208733,oliver@example.com,64 Manor Road,Alnwick,NE66 1TD',
].join('\n')

const requests: SetupStep9BulkInput[] = []
beforeEach(() => {
  requests.length = 0
})

function respondWith(body: JsonBodyType, status = 201) {
  server.use(
    http.post(`${API}/properties/bulk`, async ({ request }) => {
      requests.push((await request.json()) as SetupStep9BulkInput)
      return HttpResponse.json(body, { status })
    }),
  )
}

/** Imports both rows into `round` with both services ticked. */
async function runImport(round = 'Amble 6-weekly') {
  const { user, queryClient } = renderWithProviders(<CustomersScreen />)
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  await user.click(screen.getByRole('button', { name: 'Import from CSV' }))
  expect(screen.getByText(/same mobile or email are added to the same customer/)).toBeInTheDocument()
  fireEvent.change(screen.getByPlaceholderText(/First name/), { target: { value: csv } })
  await user.click(screen.getByRole('button', { name: 'Preview' }))
  await user.click(screen.getByRole('button', { name: 'Select a service area' }))
  await user.click(screen.getByRole('option', { name: 'Alnwick' }))
  await user.click(screen.getByRole('button', { name: 'Select a round' }))
  await user.click(screen.getByRole('option', { name: round }))
  await user.click(screen.getByRole('button', { name: /Select services/ }))
  await user.click(screen.getByRole('option', { name: /Windows/ }))
  await user.click(screen.getByRole('option', { name: /Gutters/ }))
  await user.click(screen.getByRole('button', { name: 'Import 2 properties' }))
  return invalidate
}

describe('Customers CSV import', () => {
  it.each([
    ['Amble 6-weekly', 'r6'],
    ['No frequency', 'r0'],
  ])('sends one bulk request without made-up defaults (round: %s)', async (round, roundId) => {
    respondWith({ created: 2, failed: 0, results: [] })
    const invalidate = await runImport(round)
    expect(await screen.findByText('Imported 2 properties.')).toBeInTheDocument()

    const row = {
      customerName: 'Oliver Clarke',
      postcode: 'NE66 1TD',
      phone: '07500 208733',
      email: 'oliver@example.com',
      serviceAreaId: 'a1',
      roundId,
      price: 58,
      serviceId: 's1',
      serviceIds: ['s1', 's2'],
    }
    // Exact match: no propertyType, cleaningFrequency or paymentMethod.
    expect(requests).toEqual([
      {
        idempotencyKey: expect.any(String),
        properties: [
          { ...row, fullAddress: '63 Manor Road, Alnwick' },
          { ...row, fullAddress: '64 Manor Road, Alnwick' },
        ],
      },
    ])
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.customers.all })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.rounds.all })
  })

  it('lists the rows the server rejected and keeps only those', async () => {
    const message = 'Round is not in this service area'
    respondWith({ created: 1, failed: 1, results: [], errors: [{ row: 1, field: 'roundId', message }] })
    await runImport()
    expect(await screen.findByText(new RegExp(message))).toHaveTextContent('Row 2 · Oliver Clarke')
    expect(screen.getByText(/Imported 1 of 2\. 1 failed/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Import 1 properties' })).toBeInTheDocument()
  })

  it('handles a 400 where every row failed, without retrying', async () => {
    const errors = [0, 1].map((row) => ({ row, field: 'roundId', message: `Bad round ${row}` }))
    respondWith({ created: 0, failed: 2, results: [], errors }, 400)
    await runImport()
    expect(await screen.findByText(/Bad round 0/)).toBeInTheDocument()
    expect(screen.getByText(/Bad round 1/)).toBeInTheDocument()
    expect(screen.getByText(/Imported 0 of 2\. 2 failed/)).toBeInTheDocument()
    expect(requests).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Import 2 properties' })).toBeEnabled()
  })
})
