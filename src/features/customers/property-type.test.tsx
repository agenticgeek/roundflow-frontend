import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { HttpResponse } from 'msw'
import { CustomersScreen } from '@/components/customers/CustomersScreen'
import { EditCustomerRecordModal } from '@/components/property-detail/EditCustomerRecordModal'
import { customerDetailToPropertyRecord } from '@/features/customers/lib/mappers'
import { customerDetailFixture } from '@/test/fixtures'
import { server } from '@/test/msw/server'
import { on } from '@/test/msw/typed'
import { renderWithProviders } from '@/test/render'

describe('Customers "Property type" filter', () => {
  it('sends propertyGroup, goes back to page 1, and prefetches with the same filter', async () => {
    const requests: string[] = []
    server.use(
      on('get', '/rounds', () => HttpResponse.json([])),
      on('get', '/customers', ({ request }) => {
        const params = new URL(request.url).searchParams
        const page = Number(params.get('page'))
        const group = params.get('propertyGroup')
        requests.push(`${group}:${page}`)
        return HttpResponse.json({
          summary: {},
          customers: [{ customerId: 'c1', propertyId: 'p1', customerName: `${group ?? 'all'} page ${page}` }],
          pagination: { page, pageSize: 20, total: 60, totalPages: 3 },
        } as never)
      }),
    )
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const { user } = renderWithProviders(<CustomersScreen />)
    await screen.findByText('all page 1')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByText('all page 2')

    for (const [label, group] of [['Commercial', 'commercial'], ['Residential', 'residential'], ['Not set', 'unset']]) {
      await user.click(screen.getByRole('button', { name: 'Property type' }))
      await user.click(screen.getByRole('option', { name: label }))
      await screen.findByText(`${group} page 1`)
      await waitFor(() => expect(requests).toContain(`${group}:2`))
      await user.click(screen.getByRole('button', { name: 'Next' }))
      await screen.findByText(`${group} page 2`)
    }

    await user.click(screen.getByRole('button', { name: 'Property type' }))
    await user.click(screen.getByRole('option', { name: 'All property types' }))
    expect(await screen.findByText('all page 1')).toBeInTheDocument()
  })
})

describe('Edit Customer Record saves to the opened property', () => {
  function setup(propertyType: string | undefined, over: { id?: string; primaryPlanId?: null } = {}) {
    const calls: { url: string; body: unknown }[] = []
    const record = async ({ request }: { request: Request }) => {
      calls.push({ url: new URL(request.url).pathname.replace(/^.*(?=\/(customers|properties)\/)/, ''), body: await request.json() })
      return HttpResponse.json({} as never)
    }
    server.use(
      on('get', '/settings/payment', () => HttpResponse.json({ stripeConnected: true, gocardlessConnected: true, ghlConnected: false })),
      on('get', '/settings/services', () => HttpResponse.json([])),
      on('patch', '/customers/{id}', record),
      on('patch', '/properties/{id}', record),
    )
    const detail = customerDetailFixture()
    const property = customerDetailToPropertyRecord({
      ...detail,
      property: { ...detail.property, id: 'p2', propertyType: propertyType as never },
    })!
    const onClose = vi.fn()
    const { user } = renderWithProviders(<EditCustomerRecordModal open property={{ ...property, ...over }} customerId="c1" onClose={onClose} />)
    return { calls, onClose, user }
  }

  it('shows Office, and saving another change leaves the type alone', async () => {
    const { calls, onClose, user } = setup('OFFICE')
    expect(screen.getByRole('button', { name: 'Office' })).toBeInTheDocument()
    await user.type(screen.getByDisplayValue('Jo Coates'), ' Ltd')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(calls).toEqual([{ url: '/customers/c1', body: { name: 'Jo Coates Ltd' } }])
  })

  it('sends address, postcode and notes to the opened property, not the customer', async () => {
    const { calls, onClose, user } = setup('HOUSE')
    for (const [from, to] of [
      ['4 Hotspur Street', '9 Second St'], ['NE66 1TD', 'NE66 2BB'], ['Gate code 1234', 'Side gate'], ['Dog in garden', 'Cat'],
    ] as const) {
      const box = screen.getByDisplayValue(from)
      await user.clear(box)
      await user.type(box, to)
    }
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(calls).toEqual([
      { url: '/properties/p2', body: { addressLine: '9 Second St', postcode: 'NE66 2BB', accessNotes: 'Side gate', riskNotes: 'Cat' } },
    ])
  })

  it('never writes a price to the main property when the opened one has no plan', async () => {
    const { calls, onClose, user } = setup('HOUSE', { primaryPlanId: null })
    const price = screen.getByDisplayValue('20')
    await user.clear(price)
    await user.type(price, '35')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(calls).toEqual([])
  })

  it('never sends the customer id to the property endpoint when there is no property', async () => {
    const { calls, onClose, user } = setup('HOUSE', { id: 'c1' })
    await user.type(screen.getByDisplayValue('Jo Coates'), ' Ltd')
    await user.type(screen.getByDisplayValue('4 Hotspur Street'), ' North')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(calls).toEqual([{ url: '/customers/c1', body: { name: 'Jo Coates Ltd' } }])
  })

  it.each([
    [undefined, 'Not set', 'Conservatory', 'CONSERVATORY'],
    ['FLAT_APARTMENT', 'Flat / Apartment', 'Not set', null],
  ])('changes the type of the opened property only (%s)', async (from, shown, pick, sent) => {
    const { calls, onClose, user } = setup(from)
    await user.click(screen.getAllByRole('button', { name: shown })[0]!)
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Not set', 'House', 'Flat / Apartment', 'Commercial', 'Office', 'Conservatory',
    ])
    await user.click(screen.getByRole('option', { name: pick }))
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(calls).toEqual([{ url: '/properties/p2', body: { propertyType: sent } }])
  })
})
