import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { GoCardlessTokenForm } from '@/components/payments/GoCardlessConnect'
import { AddPropertyStep } from '@/components/setup-wizard/steps/AddPropertyStep'
import { ServiceAreaStep } from '@/components/setup-wizard/steps/ServiceAreaStep'
import { renderWithProviders } from '@/test/render'

describe('setup wizard tips', () => {
  it('Areas: says how to add a sector, and Enter and comma really do', async () => {
    const onSubmit = vi.fn()
    const { user } = renderWithProviders(<ServiceAreaStep initialValues={{ areas: [] }} onSubmit={onSubmit} />)
    const sectors = screen.getByRole('textbox', { name: 'Postcode sectors' })
    expect(sectors).toHaveAccessibleDescription(/Press Enter or type a comma after each sector to add it/)

    await user.type(sectors, 'ne66 1{Enter}ne66 2,')
    expect(screen.getByRole('button', { name: 'Remove NE66 1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove NE66 2' })).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('Areas: reminds you to press Add area, but not while editing one', async () => {
    const { user } = renderWithProviders(
      <ServiceAreaStep
        initialValues={{ areas: [{ id: 'a1', name: 'Alnwick', postcodeSectors: ['NE66 1'], notes: '', roundCount: 0 }] }}
        onSubmit={vi.fn()}
      />,
    )
    expect(screen.getByText(/Press Add area before you continue/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    expect(screen.queryByText(/Press Add area before you continue/)).not.toBeInTheDocument()
  })

  it('Properties: explains a postcode outside every area, and that a property must be saved', async () => {
    const { user } = renderWithProviders(
      <AddPropertyStep
        initialValues={{ properties: [] }}
        areas={[]}
        rounds={[]}
        serviceAreaOptions={[]}
        roundOptions={[]}
        defaultPaymentMethod="CASH"
        connectedProviders={{ gocardless: false, stripe: false }}
        onAddProperty={vi.fn()}
        onSubmit={vi.fn()}
      />,
    )
    expect(screen.getByText('Save the property before you continue, or it won’t be added.')).toBeInTheDocument()
    expect(screen.getByText('Enter the postcode to see the rounds in its area.')).toBeInTheDocument()
    await user.type(screen.getByPlaceholderText('Postcode'), 'NE65 0AA')
    expect(screen.getByText(/None of your areas cover this postcode\. Add its sector in Step 2/)).toBeInTheDocument()
  })

  it('Payments: says where the GoCardless access token comes from', () => {
    renderWithProviders(<GoCardlessTokenForm onConnected={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByText(/Developers → Create → Access token/)).toBeInTheDocument()
  })
})
