import type { CustomerPaymentBadge, PaymentStanding } from '@/features/customers/lib/payment-status'
export type CustomerStatus = 'active' | 'hold' | 'cancelled'

/** List badges, plus Property detail's standing (PropertyDetail reuses this record). */
export type CustomerPaymentStatus = CustomerPaymentBadge | PaymentStanding

export interface CustomerPropertyRecord {
  id: string
  propertyId: string
  customer: string
  address: string
  status: CustomerStatus
  round: string
  frequency: string
  price: string
  technician: string
  nextDue: string
  paymentStatus: CustomerPaymentStatus
  amountDue?: string
  needsAssignment?: boolean
  /** A customer created without a property: nothing to open until one is added. */
  hasNoProperty?: boolean
}

export interface CustomerFilterOption {
  value: string
  label: string
}

export const customersContent = {
  header: {
    title: 'Customers & Properties',
    subtitle: 'Every customer and the properties you service for them',
  },
  howToUse:
    'How to use: Click any customer row below to view their full property record. All text on this screen is selectable - just highlight and copy (Ctrl/Cmd+C).',
  search: {
    label: 'Search customers',
    placeholder: 'Search customers by name, address, or postcode...',
  },
  filters: {
    round: {
      label: 'Rounds',
    },
    propertyGroup: {
      label: 'Property type',
      options: [
        { value: 'all', label: 'All property types' },
        { value: 'commercial', label: 'Commercial' },
        { value: 'residential', label: 'Residential' },
        { value: 'unset', label: 'Not set' },
      ] satisfies CustomerFilterOption[],
    },
    status: {
      label: 'Status',
      allLabel: 'All Statuses',
      options: [
        { value: 'active', label: 'Active' },
        { value: 'hold', label: 'Hold' },
        { value: 'payment-overdue', label: 'Payment Overdue' },
        { value: 'cancelled', label: 'Cancelled' },
      ] satisfies CustomerFilterOption[],
    },
  },
  recordLabels: {
    round: 'Round',
    frequency: 'Frequency',
    price: 'Price',
    technician: 'Technician',
    nextDue: 'Next Due',
    paymentStatus: 'Payment Status',
  },
  statusLabels: {
    active: 'Active',
    hold: 'Hold',
    cancelled: 'Cancelled',
  },
  /** GAP-021: one label per server `paymentStatus`. */
  paymentStatusLabels: {
    none: 'No invoices',
    paid: 'Paid',
    unpaid: 'Unpaid',
    overdue: 'Overdue',
    hold: 'On hold',
    failed: 'Payment failed',
    pending: 'Pending',
  } satisfies Record<CustomerPaymentStatus, string>,
  noProperty: {
    title: 'No property yet',
    description: 'Add a property so visits can be scheduled for this customer.',
    action: 'Add property',
  },
  assignment: {
    title: 'Not assigned to a round or technician yet',
    description:
      'Assign this property to a round so visits can be scheduled and payments collected.',
    action: 'Assign to Round & Technician',
  },
  assignToRoundModal: {
    title: 'Assign to Round',
    subtitle: '{customer} — {address}',
    fields: {
      round: 'Round',
      technician: 'Technician',
      roundPlaceholder: 'Select round',
      technicianPlaceholder: 'Select technician',
      technicianHint: 'The technician assigned to the selected round will be pre-filled',
    },
    actions: {
      cancel: 'Cancel',
      confirm: 'Assign Property',
    },
    successToast: 'Property assigned to round',
    failed: 'Could not assign property',
  },
  emptyLabel: 'No customers match the selected filters.',
} as const
