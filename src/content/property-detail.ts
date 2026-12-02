import type { PaymentStanding } from '@/features/customers/lib/payment-status'
import { PAYMENT_METHOD_OPTIONS } from '@/lib/payment-methods'
import type { CleaningFrequency, PaymentMethod } from '@/api/types'

export type PropertyDetailTabId =
  | 'overview'
  | 'service-plan'
  | 'visit-history'
  | 'payments'
  | 'notes-risk'
  | 'photos'

export type PropertyServiceStatus = 'active' | 'paused' | 'unassigned' | 'hold'

export type PropertyPlanStatus = 'active' | 'pending' | 'paused' | 'hold'

export type PropertyPaymentStatus = PaymentStanding

export interface PropertyDetailRecord {
  id: string
  customerName: string
  shortAddress: string
  fullAddress: string
  /** `null` = the address was looked up and not found; `undefined` = the API did not say (ACT-10). */
  latitude?: number | null
  /** The pin is only approximate (postcode centre or similar). */
  locationApproximate?: boolean
  serviceStatus: PropertyServiceStatus
  roundLabel: string
  propertyType: string
  frequency: string
  price: string
  cleanMethod: string
  nextDue: string
  lastCompleted: string
  assignedRound: string
  technician: string
  paymentStatus: PropertyPaymentStatus
  outstandingBalance: string
  paymentMethod: string
  /** The primary plan is PAUSED — independent of a payment hold, which takes over `serviceStatus`. */
  planPaused?: boolean
  /** Formatted start date of a pause that has been scheduled but not started yet. */
  pauseScheduledFor?: string | null
  /** Raw API value behind `paymentMethod` — prefills the edit form so every method round-trips. */
  paymentMethodCode?: PaymentMethod | null
  lastPayment: string
  issuesCount: number
  nextVisitStatus: string
  accessNotes: string
  riskNotes: string
  phone: string
  landline: string
  email: string
  serviceType?: string
  planStatus?: PropertyPlanStatus
  needsAssignment?: boolean
  customerRecordId?: string
  /** Plan the summary fields come from — header actions change this plan by id. */
  primaryPlanId?: string | null
  /** Every service plan on the property (multi-plan). The summary fields above use the primary one. */
  servicePlans?: PropertyServicePlan[]
}

export type PropertyServicePlanStatus = 'active' | 'paused' | 'cancelled'

export interface PropertyServicePlan {
  id: string
  /** Catalogue service behind the plan, when the plan has one. */
  serviceId?: string | null
  serviceName: string
  frequency: string
  price: string
  status: PropertyServicePlanStatus
  nextDue: string
  lastCompleted: string
  paymentMethod: string
  /** e.g. "12 Oct 2026 – 9 Nov 2026" when paused, otherwise null. */
  pauseWindow: string | null
  /** The plan standingInfo and the header summary are based on (backend `isPrimary`). */
  isPrimary: boolean
  /** Raw API values — prefill the per-plan edit form. */
  values: {
    price: number | null
    cleaningFrequency: CleaningFrequency | null
    paymentMethod: PaymentMethod | null
    cleanMethod: string | null
  }
}

/** Shown when a property has no access / risk notes. */
export const NO_ACCESS_NOTES = 'No access notes'
export const NO_RISK_NOTES = 'No risk notes'

/** `cancelled-paused`: cancelled because the plan was paused (A4) — the grey "Cancelled (paused)" chip. */
export type VisitStatus = 'completed' | 'scheduled' | 'in-progress' | 'skipped' | 'cancelled' | 'cancelled-paused'

/** `processing` = a direct debit the bank accepted but has not paid out yet. */
export type VisitPaymentStatus = 'paid' | 'pending' | 'processing' | 'refunded' | 'disputed' | 'overdue' | 'failed'

export type VisitInvoiceAction = 'generate' | 'sent' | 'draft'

export type PaymentRecordStatus = 'paid' | 'unpaid'

export type PaymentInvoiceStatus = 'sent' | 'draft' | 'none'

export type PaymentRowAction = 'download' | 'generate'

export interface PropertyPaymentRecord {
  id: string
  visitId?: string
  invoiceId?: string | null
  invoiceNumber?: string | null
  transactionId?: string | null
  visitDate: string
  visitDateRaw: string
  round: string
  technician: string
  amount: string
  payment: PaymentRecordStatus
  invoice: PaymentInvoiceStatus
  action: PaymentRowAction
  /** The pending BACS / cheque Payment to reconcile — set only when "Mark as paid" applies. */
  markPaidPaymentId?: string | null
}

export type PropertyNoteCategory = 'internal' | 'risk' | 'customer' | 'technician'

export interface PropertyNoteRecord {
  id: string
  category: PropertyNoteCategory
  body: string
  author: string
  addedOn: string
}

export interface PropertyVisitRecord {
  id: string
  visitDate: string
  round: string
  technician: string
  status: VisitStatus
  payment: VisitPaymentStatus
  price: string
  /** The service this visit was for ("—" from an older server). */
  service?: string
  invoice: VisitInvoiceAction
  invoiceId?: string | null
  /** How the technician collected payment on site (`BACS`, `CASH`, ...); null when not recorded. */
  collectedVia?: string | null
}

export const propertyDetailContent = {
  backLabel: 'Back',
  actions: {
    edit: 'Edit',
    pauseService: 'Pause Service',
    resumeService: 'Resume Service',
    cancelScheduledPause: 'Cancel scheduled pause',
    pauseScheduled: 'Pause scheduled for {date}',
    sendMessage: 'Send Message',
  },
  editCustomerModal: {
    title: 'Edit Customer Record',
    subtitle: '{customer} — {street}',
    sections: {
      contactDetails: 'Contact Details',
      propertyAddress: 'Property Address',
      serviceDetails: 'Service Details',
      services: 'Services',
      notes: 'Notes',
    },
    notSet: 'Not set',
    servicesTotal: 'Total per visit: £{total}',
    fields: {
      fullName: 'Full Name',
      phone: 'Phone Number',
      landline: 'Landline Number',
      email: 'Email Address',
      streetAddress: 'Street Address',
      postcode: 'Postcode',
      propertyType: 'Property Type',
      frequency: 'Frequency',
      price: 'Price (£)',
      cleanMethod: 'Clean Method',
      paymentMethod: 'Payment Method',
      accessNotes: 'Access Notes',
      riskNotes: 'Risk Notes',
      riskNotesHint: '— visible to all technicians',
    },
    placeholders: {
      accessNotes: 'e.g. Gate code: 1234, side access only...',
      riskNotes: 'e.g. Aggressive dog, slippery path...',
    },
    propertyTypeOptions: [
      { value: '', label: 'Not set' },
      { value: 'HOUSE', label: 'House' },
      { value: 'FLAT_APARTMENT', label: 'Flat / Apartment' },
      { value: 'COMMERCIAL', label: 'Commercial' },
      { value: 'OFFICE', label: 'Office' },
      { value: 'CONSERVATORY', label: 'Conservatory' },
    ],
    frequencyOptions: [
      { value: 'every-4-weeks', label: 'Every 4 weeks' },
      { value: 'every-6-weeks', label: 'Every 6 weeks' },
      { value: 'every-8-weeks', label: 'Every 8 weeks' },
      { value: 'every-12-weeks', label: 'Every 12 weeks' },
    ],
    cleanMethodOptions: [
      { value: 'water-fed-pole', label: 'Water Fed Pole' },
      { value: 'traditional', label: 'Traditional' },
    ],
    paymentMethodOptions: PAYMENT_METHOD_OPTIONS,
    notConnected: {
      GOCARDLESS: 'GoCardless is not connected yet — connect it in Settings → Payments before relying on Direct Debit.',
      STRIPE: 'Stripe is not connected yet — connect it in Settings → Payments before sending card links.',
    },
    actions: {
      cancel: 'Cancel',
      save: 'Save Changes',
    },
    validation: {
      fullNameRequired: "Enter the customer's full name.",
      phoneRequired: 'Enter a phone number.',
      phoneInvalid: 'Enter a valid phone number.',
      landlineInvalid: 'Enter a valid landline number.',
      emailInvalid: 'Enter a valid email address.',
      streetAddressRequired: 'Enter the street address.',
      postcodeRequired: 'Enter a postcode.',
      postcodeInvalid: 'Enter a valid UK postcode.',
      priceInvalid: 'Enter a price greater than 0.',
      servicesRequired: 'Pick at least one service.',
    },
    successToast: 'Customer record updated',
  },
  assignment: {
    title: 'Not assigned to a round or technician yet',
    description:
      'Assign this property to a round so visits can be scheduled and payments collected.',
    action: 'Assign to Round & Technician',
  },
  pauseServiceModal: {
    title: 'Pause Service',
    subtitle: '{customer}',
    validation: {
      startInPast: 'The pause can start today or later.',
      resumeBeforeStart: 'The resume date must be after the start date.',
    },
    fields: {
      reason: 'Reason for Pause',
      duration: 'Pause Duration',
      startDate: 'Start Date',
      resumeDate: 'Resume Date',
      notifySms: 'Notify customer by SMS',
      notifySmsDescription: 'Send a message to let them know their service is paused',
    },
    reasons: [
      { value: 'holiday', label: 'Customer Holiday/ Away' },
      { value: 'payment', label: 'Payment Issue' },
      { value: 'property', label: 'Property Access Issue' },
      { value: 'other', label: 'Other' },
    ],
    durationOptions: [
      {
        id: 'range',
        title: 'Specific date range',
        description: 'Service will automatically resume on the end date.',
      },
      {
        id: 'indefinite',
        title: 'Indefinite pause',
        description: 'Must be manually resumed — no scheduled visits will be generated.',
      },
    ],
    defaultSmsMessage:
      "Hi {customer}, we're temporarily pausing your window cleaning service as requested. We'll be in touch to reschedule when you're ready. Thanks!",
    smsMeta: '{count} characters · 1 SMS',
    warning: {
      title: 'Upcoming visits will be cancelled',
      description:
        'Every scheduled visit in the pause window will be cancelled (they stay in Visit History as "cancelled (paused)") and are not restored on resume. Payment collection is suspended too.',
    },
    /** GAP-020: what the pause actually did (`cancelledVisits`, `pauseScheduled`). */
    outcome: {
      paused: 'Service paused',
      scheduled: 'Pause scheduled from {date}',
      cancelled: '{count} scheduled visits will be cancelled',
      cancelledOne: '1 scheduled visit will be cancelled',
      cancelledNone: 'No scheduled visits were in the pause window',
    },
    actions: {
      cancel: 'Cancel',
      pause: 'Pause Service',
    },
  },
  sendMessageModal: {
    title: 'Send Message',
    subtitle: '{customer}',
    sendVia: 'Send via',
    channels: {
      sms: 'SMS',
      email: 'Email',
    },
    fields: {
      template: 'Template',
      message: 'Message',
    },
    templates: [
      {
        value: 'visit-reminder',
        label: 'Visit Reminder',
        smsBody:
          'Hi {firstName}, just a reminder that your window cleaning is scheduled for {nextDue}. Our technician {technician} will arrive between 8am and 12pm. Thanks!',
        emailBody:
          'Hi {firstName},\n\nJust a reminder that your window cleaning is scheduled for {nextDue}. Our technician {technician} will arrive between 8am and 12pm.\n\nThanks!',
      },
      {
        value: 'payment-reminder',
        label: 'Payment Reminder',
        smsBody:
          'Hi {firstName}, this is a friendly reminder about your upcoming window cleaning payment of {price}. Thanks!',
        emailBody:
          'Hi {firstName},\n\nThis is a friendly reminder about your upcoming window cleaning payment of {price}.\n\nThanks!',
      },
    ],
    meta: '{count} characters · 1 SMS',
    actions: {
      cancel: 'Cancel',
      sendSms: 'Send SMS',
      sendEmail: 'Send Email',
    },
    successSmsToast: 'SMS sent to customer',
    successEmailToast: 'Email sent to customer',
  },
  statusLabels: {
    active: 'Active',
    paused: 'Paused',
    unassigned: 'Unassigned',
    hold: 'Hold',
  },
  paymentStatusLabels: {
    paid: 'paid',
    hold: 'hold',
    pending: 'pending',
    unpaid: 'unpaid',
    none: 'No invoices',
  },
  planStatusLabels: {
    active: 'Active',
    pending: 'Pending',
    paused: 'Paused',
    hold: 'Hold',
  },
  summaryCards: {
    propertyInformation: 'Property Information',
    paymentStatus: 'Payment & Status',
  },
  summary: {
    propertyType: 'Property Type',
    frequency: 'Frequency',
    price: 'Price',
    cleanMethod: 'Clean Method',
    nextDue: 'Next Due',
    lastCompleted: 'Last Completed',
    assignedRound: 'Assigned Round',
    technician: 'Technician',
    paymentStatus: 'Payment Status',
    outstandingBalance: 'Outstanding Balance',
    paymentMethod: 'Payment Method',
    lastPayment: 'Last Payment',
    issuesCount: 'Issues Count',
    nextVisitStatus: 'Next Visit Status',
  },
  tabs: [
    { id: 'overview', label: 'Overview' },
    { id: 'service-plan', label: 'Service Plan' },
    { id: 'visit-history', label: 'Visit History' },
    { id: 'payments', label: 'Payments' },
    { id: 'notes-risk', label: 'Notes & Risk' },
    { id: 'photos', label: 'Photos' },
  ] satisfies { id: PropertyDetailTabId; label: string }[],
  overview: {
    propertyDetails: {
      title: 'Property Details',
      fullAddress: 'Full Address',
      propertyType: 'Property Type',
      accessNotes: 'Access Notes',
      riskNotes: 'Risk Notes',
      changeFrequency: 'Change Frequency',
    },
    contact: {
      title: 'Contact Information',
      name: 'Name',
      phone: 'Phone',
      landline: 'Landline',
      email: 'Email',
    },
  },
  changeFrequencyModal: {
    title: 'Change Service Frequency',
    labels: {
      customer: 'Customer',
      address: 'Address',
      currentFrequency: 'Current Frequency',
      currentRound: 'Current Round',
      newFrequency: 'New Frequency',
    },
    placeholder: 'Select new frequency',
    currentBadge: 'Current',
    helper:
      'The system will automatically find or create a matching round in the same service area.',
    actions: {
      cancel: 'Cancel',
      submit: 'Change Frequency',
    },
    successToast: 'Service frequency updated',
    /** GAP-018: where the frequency change moved the property. */
    movedToast: 'Moved to {round}',
    createdToast: 'Created {round} and moved the property there',
    /** 409 NO_MATCHING_ROUND: create the proposed round, or pick an existing one. */
    noMatch: {
      create: 'Create “{name}”',
      pickTitle: 'Or move to an existing round',
      move: 'Move to {name}',
      frequency: '{frequency}',
      working: 'Moving…',
    },
    options: [
      { value: 'FOUR_WEEKLY', label: 'Every 4 weeks' },
      { value: 'SIX_WEEKLY', label: 'Every 6 weeks' },
      { value: 'EIGHT_WEEKLY', label: 'Every 8 weeks' },
      { value: 'TWELVE_WEEKLY', label: 'Every 12 weeks' },
    ],
  },
  servicesHistory: {
    title: 'Services history',
    loading: 'Loading history…',
    empty: 'No service changes yet.',
    before: 'Before',
    after: 'After',
    none: 'No services',
  },
  servicePlan: {
    title: 'Service Plan Details',
    frequency: 'Frequency',
    serviceType: 'Service Type',
    roundAssignment: 'Round Assignment',
    planStatus: 'Plan Status',
    notAssigned: 'Not assigned',
    // Shown only when no plan has a service name — never invent a service.
    defaultServiceType: '—',
    plansTitle: 'Services on this property',
    plansCount: '{count} plans',
    noPlans: 'No service plans on this property yet.',
    primaryBadge: 'Primary',
    unnamedService: 'Unnamed service',
    pausedWindow: 'Paused {window}',
    plan: {
      frequency: 'Frequency',
      price: 'Price',
      nextDue: 'Next due',
      lastCompleted: 'Last completed',
      paymentMethod: 'Payment method',
    },
    planStatusLabels: {
      active: 'Active',
      paused: 'Paused',
      cancelled: 'Cancelled',
    },
    planActions: {
      edit: 'Edit',
      pause: 'Pause',
      resume: 'Resume',
      resuming: 'Resuming…',
      resumed: '{service} resumed',
    },
    editPlanModal: {
      title: 'Edit service',
      subtitle: '{customer} · {service}',
      fields: {
        price: 'Price per visit (£)',
        frequency: 'Frequency',
        paymentMethod: 'Payment method',
        cleanMethod: 'Clean method',
      },
      frequencyOptions: [
        { value: 'FOUR_WEEKLY', label: 'Every 4 weeks' },
        { value: 'SIX_WEEKLY', label: 'Every 6 weeks' },
        { value: 'EIGHT_WEEKLY', label: 'Every 8 weeks' },
        { value: 'TWELVE_WEEKLY', label: 'Every 12 weeks' },
      ],
      paymentMethodOptions: PAYMENT_METHOD_OPTIONS,
      cleanMethodOptions: [
        { value: 'Water Fed Pole', label: 'Water Fed Pole' },
        { value: 'Traditional', label: 'Traditional' },
      ],
      priceInvalid: 'Enter a price above £0.',
      cancel: 'Cancel',
      save: 'Save changes',
      saving: 'Saving…',
      saved: 'Service updated',
    },
  },
  visitHistory: {
    title: 'Visit History',
    columns: {
      visitDate: 'Visit Date',
      round: 'Round',
      technician: 'Technician',
      status: 'Status',
      payment: 'Payment',
      price: 'Price',
      invoice: 'Invoice',
    },
    statusLabels: {
      completed: 'completed',
      scheduled: 'scheduled',
      'in-progress': 'in progress',
      skipped: 'skipped',
      cancelled: 'cancelled',
      'cancelled-paused': 'cancelled (paused)',
    },
    collectedVia: 'Collected via {method}',
    paymentLabels: {
      paid: 'paid',
      pending: 'pending',
      processing: 'collecting',
      refunded: 'refunded',
      disputed: 'disputed',
      overdue: 'overdue',
      failed: 'failed',
    },
    invoiceActions: {
      generate: 'Generate',
      sent: 'Sent',
      draft: 'Draft',
    },
    emptyLabel: 'No visits recorded yet.',
    loadError: 'Visit history could not be loaded.',
    retry: 'Retry',
    loading: 'Loading visits…',
  },
  paymentHistory: {
    title: 'Payment History',
    panelTitle: 'Visits & Invoices',
    visitsTotal: '{count} visits total',
    columns: {
      visitDate: 'Visit Date',
      technician: 'Technician',
      amount: 'Amount',
      payment: 'Payment',
      invoice: 'Invoice',
      transaction: 'Transaction',
      action: 'Action',
    },
    paymentLabels: {
      paid: 'Paid',
      unpaid: 'Unpaid',
    },
    invoiceLabels: {
      sent: 'Sent',
      draft: 'Draft',
    },
    actions: {
      download: 'View',
      generate: 'Generate',
      send: 'Send',
    },
    /** BACS / cheque rows have no settlement webhook — the admin reconciles them (GAP-027). */
    markPaid: {
      action: 'Mark as paid',
      confirm: 'Received {amount}?',
      yes: 'Yes, mark paid',
      saving: 'Saving…',
      cancel: 'Cancel',
      done: 'Payment of {amount} marked as paid',
    },
    emptyLabel: 'No payment records yet.',
    downloadToast: 'Invoice PDF downloaded',
  },
  generateInvoiceModal: {
    title: 'Generate Invoice',
    subtitle: '{customer} · {visitDate}',
    summary: {
      customer: 'Customer',
      property: 'Property',
      visitDate: 'Visit Date',
      amount: 'Amount',
      customerEmail: 'Customer Email',
    },
    fields: {
      invoiceNumber: 'Invoice Number',
      dueDate: 'Due date',
      notes: 'Notes (optional)',
      notesPlaceholder: 'Add any additional notes to the invoice...',
    },
    paymentMethod: {
      label: 'Payment Method: {method}',
      description: 'Payment collected via {method}',
      defaultMethod: 'GoCardless',
    },
    email: {
      label: 'Also send to customer via email',
    },
    actions: {
      cancel: 'Cancel',
      preview: 'Preview Invoice',
      generate: 'Generate & Send',
      draft: 'Save as draft',
      sendNow: 'Send now',
    },
    defaultInvoiceNumber: 'INV-2026-217',
    successToast: 'Invoice generated and sent',
    draftToast: 'Invoice saved as draft',
    emailFailedToast: 'Invoice saved as a draft. The email was not sent: {reason}',
    alreadyExists: 'This visit already has an invoice.',
    noEmailWarning: 'Add a customer email before sending this invoice.',
    previewToast: 'Invoice preview opened',
  },
  invoicePreviewModal: {
    title: 'Invoice Preview',
    subtitle: '{customer} · {visitDate}',
    invoiceHeading: 'INVOICE',
    billTo: 'Bill To',
    invoiceDetails: 'Invoice Details',
    fields: {
      invoiceDate: 'Invoice Date',
      visitDate: 'Visit Date',
      dueDate: 'Due Date',
      payment: 'Payment',
    },
    table: {
      description: 'Description',
      technician: 'Technician',
      amount: 'Amount',
    },
    serviceTitle: 'Window Cleaning Service',
    serviceSubtitle: '{round} · {visitDateFormatted}',
    totals: {
      subtotal: 'Subtotal',
      vat: 'VAT (0%)',
      vatLabel: 'VAT',
      totalDue: 'Total Due',
    },
    footer: 'Thank you for your business · RoundFlow · support@roundflow.co.uk',
    actions: {
      editDetails: 'Edit Details',
      print: 'Print',
      downloadPdf: 'Download PDF',
    },
    defaultInvoiceDate: '23/06/2026',
    defaultDueDate: '06/06/2026',
    printToast: 'Invoice sent to printer',
    downloadToast: 'Invoice PDF downloaded',
  },
  notesRisk: {
    title: 'Notes & Risk Information',
    addNote: 'Add Note',
    newNote: 'New Note',
    placeholder: 'Type your note here...',
    attribution: 'Note will be attributed to {author} - {date}',
    defaultAuthor: 'Admin',
    attributionDate: '25 Jun 2026',
    categories: [
      { id: 'internal', label: 'Internal' },
      { id: 'risk', label: 'Risk Warning' },
      { id: 'customer', label: 'Customer' },
      { id: 'technician', label: 'Technician' },
    ],
    categoryLabels: {
      internal: 'Internal Note',
      risk: 'Risk Warning',
      customer: 'Customer Note',
      technician: 'Technician Note',
    },
    actions: {
      cancel: 'Cancel',
      save: 'Save Note',
    },
    saveToast: 'Note saved',
    /** The property's access / risk notes, pinned above the note history (GAP-022). */
    pinned: {
      badge: 'Pinned',
      access: 'Access Notes',
      risk: 'Risk Notes',
      source: 'From the property record',
    },
  },
  placeholders: {
    payments: 'Payment history will appear here.',
    photos: 'Property photos will appear here.',
  },
  /** GAP-019: before / after photos from the technician app. */
  photos: {
    title: 'Photos',
    filterLabel: 'Show',
    filters: [
      { value: 'ALL', label: 'All' },
      { value: 'BEFORE', label: 'Before' },
      { value: 'AFTER', label: 'After' },
      { value: 'PROPERTY', label: 'Property' },
      { value: 'ACCESS_ISSUE', label: 'Access issue' },
    ],
  },
  /** GAP-022: flag a customer as bad debt (PATCH /customers/:id/bad-debt). */
  badDebt: {
    badge: 'Bad debt',
    flag: 'Flag bad debt',
    clear: 'Clear bad debt',
    flagTitle: 'Flag as bad debt',
    clearTitle: 'Clear bad-debt flag',
    flagDescription: 'The customer is moved to the Bad Debt tab of the debt board.',
    clearDescription: 'The customer goes back to the normal debt buckets.',
    reasonLabel: 'Reason (optional)',
    reasonPlaceholder: 'Recorded in the activity log',
    cancel: 'Cancel',
    confirmFlag: 'Flag bad debt',
    confirmClear: 'Clear flag',
    saving: 'Saving…',
    flaggedToast: '{customer} flagged as bad debt',
    clearedToast: 'Bad-debt flag cleared for {customer}',
  },
  /** GAP-034: send a saved invoice on a chosen channel. */
  sendInvoice: {
    alreadySent: 'This invoice was already sent.',
    sendAgain: 'Send again',
    sentToast: 'Invoice sent by {channel}',
  },
  notFound: {
    title: 'Property not found',
    description: 'This property could not be loaded. Return to the previous screen to try again.',
    action: 'Go back',
  },
} as const

export function paymentRecordToVisitRecord(record: PropertyPaymentRecord): PropertyVisitRecord {
  const [firstName] = record.technician.split(' ')

  return {
    id: record.visitId ?? record.id,
    visitDate: record.visitDateRaw,
    round: record.round,
    technician: firstName ?? record.technician,
    status: 'completed',
    payment: record.payment === 'paid' ? 'paid' : 'pending',
    price: record.amount,
    invoice:
      record.invoice === 'sent' ? 'sent' : record.invoice === 'draft' ? 'draft' : 'generate',
    invoiceId: record.invoiceId,
  }
}

