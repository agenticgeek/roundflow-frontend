import { useMemo, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { ROUTES } from '@/config/routes'
import { technicianRoleLabel } from '@/lib/technician-roles'
import type { SettingsSectionId } from '@/content/settings'
import { settingsContent } from '@/content/settings'
import { settingsApi } from '@/api/settings.api'
import { setupWizardContent } from '@/content/setup-wizard'
import type { CatalogueService } from '@/types/setup-wizard'
import { BankDetailsFields } from '@/components/setup-wizard/BankDetailsFields'
import { validateBankDetails } from '@/lib/bank-details'
import { timezoneOptions } from '@/lib/timezones'
import {
  useBusinessProfile,
  useDisconnectPayment,
  useCreateService,
  useCreateServiceArea,
  useCreateTechnician,
  useDeleteService,
  useDeleteServiceArea,
  useDeleteTechnician,
  useCreateMessageTemplate,
  useDeleteMessageTemplate,
  useMessageTemplates,
  useUpdateMessageTemplate,
  usePaymentSettings,
  useRoundSettings,
  useServiceAreas,
  useServices,
  useTechnicians,
  useUpdateBusinessProfile,
  useUpdatePaymentSettings,
  useUpdateRoundSettings,
  useUpdateService,
  useUpdateServiceArea,
  useUpdateTechnician,
} from '@/features/settings/hooks/useSettings'
import {
  catalogueServiceToInput,
  settingsBusinessFromForm,
  settingsBusinessToForm,
  settingsPaymentFromForm,
  settingsPaymentToForm,
  settingsRoundFromForm,
  settingsRoundToForm,
  settingsServiceAreasToRows,
  settingsServicesToCatalogue,
  settingsTechniciansToRows,
  type SettingsBusinessForm,
  type SettingsPaymentForm,
  type SettingsRoundForm,
  type SettingsServiceAreaRow,
  type SettingsTechnicianRow,
} from '@/features/settings/lib/mappers'
import { ReplayTourButton } from '@/components/app/ReplayTourButton'
import { useAppBootstrap } from '@/providers/AppBootstrapProvider'
import { EmailBrandingPanel } from '@/features/email/components/EmailBrandingPanel'
import { FailedMessagesPanel } from '@/features/integrations/components/FailedMessagesPanel'
import { AdminOnlyNote } from '@/components/settings/AdminOnlyNote'
import { apiErrorsContent } from '@/content/api-errors'
import { useIsAdmin } from '@/hooks/use-is-admin'
import { profilePatchForRole } from '@/features/settings/lib/admin-only'
import { ApiError, errorMessage } from '@/lib/errors'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { confirmDialogContent } from '@/content/confirm-dialog'
import { GoCardlessTokenForm, GoCardlessWebhookSetup } from '@/components/payments/GoCardlessConnect'
import { MandateImportModal } from '@/components/payments/MandateImportModal'
import { directDebitContent } from '@/content/direct-debit'
import { GhlConnectionCard } from '@/features/settings/components/GhlConnectionCard'
import { useGhlStatus } from '@/features/settings/hooks/useGhl'
import { readIntegrationReturn, useIntegrationReturn } from '@/features/settings/hooks/useIntegrationReturn'
import { parseInvoiceDueDays } from '@/features/settings/lib/business-rules'
import { KpiThresholdsPanel } from '@/components/settings/KpiThresholdsPanel'
import { AccountTransferPanel } from '@/components/settings/AccountTransferPanel'
import { ClosuresPanel } from '@/features/closures/components/ClosuresPanel' // business closures
import { isValidPostcodeSector } from '@/lib/postcode'
import { DashboardIcon } from '@/components/dashboard/DashboardIcon'
import { dashboardCtaClass } from '@/components/dashboard/dashboard-styles'
import { Modal, ModalButton } from '@/components/ui/modal'
import { PaymentMethodsField } from '@/components/setup-wizard/PaymentMethodsField'
import { ReminderChecklist } from '@/components/setup-wizard/ReminderChecklist'
import { Field, FieldError, Input, PhoneInput, Select, Textarea, Toggle } from '@/components/ui'
import { validateInvoiceDetails, type InvoiceDetailsForm } from '@/features/settings/lib/invoice-details'
import { DaySelector } from '@/components/setup-wizard/DaySelector'
import { AddServiceModal } from '@/components/setup-wizard/AddServiceModal'
import { useToast } from '@/components/ui/toast'
import {
  SettingsFormSkeleton,
  SettingsPaymentSkeleton,
  SettingsServiceAreasSkeleton,
  SettingsServicesSkeleton,
  SettingsSmsSkeleton,
  SettingsTechniciansSkeleton,
} from '@/components/settings/SettingsSkeletons'
import { cn, fillCopy, formatCurrency } from '@/lib/utils'

const cardClass = 'rounded-lg border border-border bg-card shadow-sm'
const noop = () => {}
const ADMIN_PROFILE_NOTE_ID = 'profile-admin-only'
const ADMIN_TECHNICIAN_NOTE_ID = 'technician-admin-only'
const settingsSelectClass = 'rounded-lg border-accent/25 bg-accent-surface'

function SectionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className={cn(cardClass, 'p-6 text-sm')}>
      <p className="text-foreground">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 font-semibold text-primary underline underline-offset-2"
      >
        Retry
      </button>
    </div>
  )
}

function MutationGate({
  canMutate,
  children,
  className,
}: {
  canMutate: boolean
  children: ReactNode
  className?: string
}) {
  if (canMutate) return <>{children}</>
  return (
    <div className={className} title="You don't have permission to edit settings">
      <div inert className="pointer-events-none opacity-60">
        {children}
      </div>
    </div>
  )
}

/** Settings module — sidebar navigation and section panels backed by the API. */
export function SettingsScreen() {
  const location = useLocation()
  // OAuth returns land on /settings/integrations: `?ghl=` opens Integrations (the GHL card),
  // Stripe's `?stripe=` (and the bare path) opens Payment Setup.
  const isAdmin = useIsAdmin()
  const [activeSection, setActiveSection] = useState<SettingsSectionId>(() => {
    if (location.pathname === ROUTES.settingsFailedMessages && isAdmin) return 'failed-messages'
    if (location.pathname === ROUTES.settingsAccountTransfer && isAdmin) return 'account-transfer'
    if (location.pathname === ROUTES.settingsEmail) return 'email'
    const returned = readIntegrationReturn(location.search)
    if (returned?.provider === 'ghl') return 'integrations'
    return returned || location.pathname === ROUTES.settingsIntegrations ? 'payment-setup' : 'business-profile'
  })
  const { canMutate } = useAppBootstrap()
  const adminNotes = apiErrorsContent.adminOnlyNotes
  // Toasts the ?stripe= / ?ghl= result, refreshes the connection status and cleans the URL.
  useIntegrationReturn()

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {settingsContent.title}
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-muted">{settingsContent.subtitle}</p>
        <ReplayTourButton />
        {!canMutate ? (
          <p className="mt-2 text-sm text-muted">
            You can view settings, but only admins and managers can make changes.
          </p>
        ) : null}
      </header>

      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <SettingsSidebar
          activeSection={activeSection}
          onSelect={setActiveSection}
          isAdmin={isAdmin}
        />

        <div key={activeSection} className="animate-wizard-step">
          {activeSection === 'business-profile' ? (
            <BusinessProfilePanel canMutate={canMutate} />
          ) : activeSection === 'payment-setup' ? (
            <div className="space-y-4">
              {canMutate && !isAdmin ? <AdminOnlyNote id="payment-admin-only">{adminNotes.paymentSetup}</AdminOnlyNote> : null}
              <PaymentSetupPanel canMutate={canMutate && isAdmin} />
            </div>
          ) : activeSection === 'round-settings' ? (
            <RoundSettingsPanel canMutate={canMutate} />
          ) : activeSection === 'sms-templates' ? (
            <SmsTemplatesPanel canMutate={canMutate} onConnectMessaging={() => setActiveSection('integrations')} />
          ) : activeSection === 'technician-management' ? (
            <TechnicianManagementPanel canMutate={canMutate} />
          ) : activeSection === 'service-area' ? (
            <ServiceAreasPanel canMutate={canMutate} />
          ) : activeSection === 'email' ? (
            <EmailBrandingPanel />
          ) : activeSection === 'integrations' ? (
            <article className={cn(cardClass, 'space-y-5 p-6')}>
              <PanelHeader
                icon="message"
                heading={settingsContent.integrations.heading}
                subheading={settingsContent.integrations.subheading}
                editing={false}
                canMutate={false}
                onEdit={noop}
              />
              {canMutate && !isAdmin ? <AdminOnlyNote id="integrations-admin-only">{adminNotes.integrations}</AdminOnlyNote> : null}
              <GhlConnectionCard canMutate={canMutate && isAdmin} />
            </article>
          ) : activeSection === 'kpi-thresholds' ? (
            <KpiThresholdsPanel canMutate={canMutate} />
          ) : activeSection === 'closures' ? (
            <ClosuresPanel />
          ) : activeSection === 'failed-messages' && isAdmin ? (
            <FailedMessagesPanel />
          ) : activeSection === 'account-transfer' && isAdmin ? (
            <AccountTransferPanel />
          ) : (
            <ServiceCataloguePanel canMutate={canMutate} />
          )}
        </div>
      </div>
    </div>
  )
}

function SettingsSidebar({
  activeSection,
  onSelect,
  isAdmin,
}: {
  activeSection: SettingsSectionId
  onSelect: (section: SettingsSectionId) => void
  isAdmin: boolean
}) {
  return (
    <nav className={cn(cardClass, 'h-fit p-4')}>
      <p className="px-2 text-sm font-semibold text-foreground">
        {settingsContent.sidebarTitle}
      </p>
      <ul className="mt-3 space-y-1">
        {settingsContent.sections.filter((section) => isAdmin || !('adminOnly' in section)).map((section) => {
          const active = activeSection === section.id
          return (
            <li key={section.id}>
              <button
                type="button"
                onClick={() => onSelect(section.id)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-semibold transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'text-foreground hover:bg-surface',
                )}
              >
                <DashboardIcon name={section.icon} className="h-4 w-4 shrink-0" />
                {section.label}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

function PanelHeader({
  icon,
  heading,
  subheading,
  editing,
  canMutate,
  onEdit,
}: {
  icon: string
  heading: string
  subheading: string
  editing: boolean
  canMutate: boolean
  onEdit: () => void
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border pb-5">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-surface text-accent">
          <DashboardIcon name={icon} className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-base font-semibold text-foreground">{heading}</h2>
          <p className="mt-0.5 text-sm text-muted">{subheading}</p>
        </div>
      </div>
      {!editing && canMutate ? (
        <button
          type="button"
          onClick={onEdit}
          className={cn(dashboardCtaClass, 'px-4 py-2 text-sm')}
        >
          {settingsContent.actions.edit}
        </button>
      ) : null}
    </div>
  )
}

function SaveBar({
  onSave,
  onCancel,
  pending,
  disabled,
}: {
  onSave: () => void
  onCancel: () => void
  pending: boolean
  disabled?: boolean
}) {
  return (
    <div className="mt-6 flex justify-end gap-2">
      <button
        type="button"
        onClick={onCancel}
        disabled={pending}
        className="rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-surface disabled:opacity-60"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={pending || disabled}
        className={cn(dashboardCtaClass, 'disabled:cursor-not-allowed disabled:opacity-60')}
      >
        {pending ? 'Saving…' : settingsContent.actions.save}
      </button>
    </div>
  )
}

function BusinessProfilePanel({ canMutate }: { canMutate: boolean }) {
  const isAdmin = useIsAdmin()
  const query = useBusinessProfile()
  const update = useUpdateBusinessProfile()
  const { showToast } = useToast()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<SettingsBusinessForm | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  if (query.isPending) return <SettingsFormSkeleton />
  if (query.isError) {
    return (
      <SectionError
        message="Could not load business profile."
        onRetry={() => query.refetch()}
      />
    )
  }

  const values = draft ?? settingsBusinessToForm(query.data)

  function updateField<K extends keyof SettingsBusinessForm>(
    key: K,
    value: SettingsBusinessForm[K],
  ) {
    setDraft({ ...values, [key]: value })
  }

  function startEdit() {
    setDraft(settingsBusinessToForm(query.data))
    setEditing(true)
    setFormError(null)
  }

  function cancelEdit() {
    setDraft(null)
    setEditing(false)
    setFormError(null)
  }

  async function save() {
    if (!canMutate) return
    setFormError(null)
    const bankError = validateBankDetails(values.bankDetails)
    if (bankError) {
      setFormError(bankError)
      return
    }
    try {
      await update.mutateAsync(profilePatchForRole(settingsBusinessFromForm(values), isAdmin))
      setDraft(null)
      setEditing(false)
      showToast(settingsContent.toasts.saved)
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) {
        setFormError(error.message)
        return
      }
      throw error
    }
  }

  const { fields, currencies, timezoneSearch, vatRates } = setupWizardContent.businessProfile
  const addressCopy = settingsContent.businessProfile.address
  const timezones = timezoneOptions(values.timezone)
  const addressFields = [
    ['addressLine1', addressCopy.line1, fields.businessAddress.placeholder],
    ['addressLine2', addressCopy.line2, fields.addressLine2.placeholder],
    ['town', addressCopy.town, fields.town.placeholder],
    ['postcode', addressCopy.postcode, fields.postcode.placeholder],
  ] as const

  return (
    <article className={cn(cardClass, 'p-6')}>
      <PanelHeader
        icon="file"
        heading={settingsContent.businessProfile.heading}
        subheading={settingsContent.businessProfile.subheading}
        editing={editing}
        canMutate={canMutate}
        onEdit={startEdit}
      />

      <div className="mt-6 space-y-5">
        {canMutate && !isAdmin ? (
          <AdminOnlyNote id={ADMIN_PROFILE_NOTE_ID}>{apiErrorsContent.adminOnlyNotes.businessProfile}</AdminOnlyNote>
        ) : null}
        <Field label={fields.businessName.label} required labelWeight="medium">
          <Input
            value={values.businessName}
            onChange={(e) => updateField('businessName', e.target.value)}
            placeholder={fields.businessName.placeholder}
            readOnly={!editing}
            className={cn(!editing && 'bg-surface')}
          />
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={fields.businessPhone.label} required labelWeight="medium">
            <PhoneInput
              value={values.businessPhone}
              onValueChange={(value) => updateField('businessPhone', value)}
              placeholder={fields.businessPhone.placeholder}
              readOnly={!editing}
              className={cn(!editing && 'bg-surface')}
            />
          </Field>
          <Field label={fields.businessEmail.label} required labelWeight="medium">
            <Input
              type="email"
              value={values.businessEmail}
              onChange={(e) => updateField('businessEmail', e.target.value)}
              placeholder={fields.businessEmail.placeholder}
              readOnly={!editing}
              className={cn(!editing && 'bg-surface')}
            />
          </Field>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={fields.companyNumber.label} labelWeight="medium">
            <Input
              value={values.companyNumber}
              onChange={(e) => updateField('companyNumber', e.target.value)}
              placeholder={fields.companyNumber.placeholder}
              readOnly={!editing}
              className={cn(!editing && 'bg-surface')}
            />
          </Field>
          <Field label={fields.vatNumber.label} labelWeight="medium">
            <Input
              value={values.vatNumber}
              onChange={(e) => updateField('vatNumber', e.target.value)}
              placeholder={fields.vatNumber.placeholder}
              readOnly={!editing || !isAdmin}
              aria-describedby={isAdmin ? undefined : ADMIN_PROFILE_NOTE_ID}
              className={cn(!editing && 'bg-surface')}
            />
          </Field>
        </div>

        {/* GAP-001: the business address and VAT rate are stored (and printed on invoices). */}
        <div className="grid gap-5 sm:grid-cols-2">
          {addressFields.map(([key, label, placeholder]) => (
            <Field key={key} label={label} labelWeight="medium">
              <Input
                aria-label={label}
                value={values[key]}
                onChange={(e) => updateField(key, e.target.value)}
                placeholder={placeholder}
                readOnly={!editing}
                className={cn(!editing && 'bg-surface')}
              />
            </Field>
          ))}
          <Field label={settingsContent.businessProfile.vatRate} labelWeight="medium">
            <Select
              aria-label={settingsContent.businessProfile.vatRate}
              value={values.vatRate}
              onChange={(e) => updateField('vatRate', e.target.value)}
              options={vatRates}
              disabled={!editing || !isAdmin}
              aria-describedby={isAdmin ? undefined : ADMIN_PROFILE_NOTE_ID}
              className={settingsSelectClass}
            />
          </Field>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={fields.timezone.label} labelWeight="medium">
            <Select
              value={values.timezone}
              onChange={(e) => updateField('timezone', e.target.value)}
              options={timezones}
              searchable
              searchPlaceholder={timezoneSearch}
              disabled={!editing}
              className={settingsSelectClass}
            />
          </Field>
          <Field label={fields.currency.label} labelWeight="medium">
            <Select
              value={values.currency}
              onChange={(e) => updateField('currency', e.target.value)}
              options={currencies}
              disabled={!editing}
              className={settingsSelectClass}
            />
          </Field>
        </div>

        <div className="border-t border-border pt-5">
          <BankDetailsFields
            values={values.bankDetails}
            onChange={(bankDetails) => {
              updateField('bankDetails', bankDetails)
              if (formError) setFormError(null)
            }}
            disabled={!editing || !isAdmin}
            labelWeight="semibold"
          />
        </div>

        {formError ? <FieldError message={formError} /> : null}
      </div>

      {editing ? (
        <SaveBar
          onSave={save}
          onCancel={cancelEdit}
          pending={update.isPending}
        />
      ) : null}
    </article>
  )
}

function PaymentSetupPanel({ canMutate }: { canMutate: boolean }) {
  const query = usePaymentSettings()
  const update = useUpdatePaymentSettings()
  const disconnect = useDisconnectPayment()
  const { showToast } = useToast()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<SettingsPaymentForm | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [detailErrors, setDetailErrors] = useState<Partial<Record<keyof InvoiceDetailsForm, string>>>({})
  // GoCardless is token-based, so Connect opens an inline token form.
  const [gcFormOpen, setGcFormOpen] = useState(false)
  const [disconnectError, setDisconnectError] = useState<{ provider: string; message: string } | null>(null)
  /**
   * GoCardless webhook step — open after connecting (with the URL from the connect response),
   * or reopened later without it. `secretSaved` is this session only: the API doesn't report it.
   */
  const [gcWebhook, setGcWebhook] = useState<{ url: string | null } | null>(null)
  const [gcSecretSaved, setGcSecretSaved] = useState(false)
  const [mandateImportOpen, setMandateImportOpen] = useState(false)

  if (query.isPending) return <SettingsPaymentSkeleton />
  if (query.isError) {
    return (
      <SectionError
        message="Could not load payment settings."
        onRetry={() => query.refetch()}
      />
    )
  }

  const values = draft ?? settingsPaymentToForm(query.data)
  const { providers, settings, status } = setupWizardContent.paymentSetup

  function updateField<K extends keyof SettingsPaymentForm>(
    key: K,
    value: SettingsPaymentForm[K],
  ) {
    setDraft({ ...values, [key]: value })
  }

  function startEdit() {
    setDraft(settingsPaymentToForm(query.data))
    setEditing(true)
    setFormError(null)
  }

  function cancelEdit() {
    setDraft(null)
    setEditing(false)
    setFormError(null)
    setDetailErrors({})
  }

  async function save() {
    if (!canMutate) return
    setFormError(null)
    if (parseInvoiceDueDays(values.invoiceDueDays) === null) {
      setFormError(settingsContent.paymentSetup.defaults.dueDaysInvalid)
      return
    }
    const problems = validateInvoiceDetails(values)
    setDetailErrors(problems)
    if (Object.keys(problems).length > 0) return
    try {
      await update.mutateAsync(settingsPaymentFromForm(values))
      setDraft(null)
      setEditing(false)
      showToast(settingsContent.toasts.saved)
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) {
        setFormError(error.message)
        return
      }
      throw error
    }
  }

  function handleConnect(providerId: 'gocardless' | 'stripe') {
    if (!canMutate) return
    if (providerId === 'stripe') {
      // Full-page redirect into Stripe's OAuth; it returns via ROUTES.stripeCallback.
      try {
        window.location.assign(settingsApi.stripeAuthorizeUrl())
      } catch (error) {
        setDisconnectError({ provider: providerId, message: errorMessage(error) })
      }
      return
    }
    setGcFormOpen(true)
  }

  async function handleDisconnect(providerId: 'gocardless' | 'stripe', name: string) {
    if (!canMutate || disconnect.isPending) return
    setDisconnectError(null)
    try {
      await disconnect.mutateAsync(providerId)
      if (providerId === 'gocardless') {
        // The server clears the webhook secret too — reconnecting needs it again.
        setGcWebhook(null)
        setGcSecretSaved(false)
      }
      showToast(settingsContent.paymentSetup.disconnected.replace('{provider}', name))
    } catch (error) {
      setDisconnectError({ provider: providerId, message: errorMessage(error) })
    }
  }

  const connectionMap = {
    gocardless: values.goCardlessConnected,
    stripe: values.stripeConnected,
  } as const
  const defaultsCopy = settingsContent.paymentSetup.defaults
  const wizardPayments = setupWizardContent.payments
  const noDirectDebitOptions = wizardPayments.noDirectDebitActions.map((action) => ({
    value: action.value,
    label: action.label,
    disabled: action.requiresStripe ? !values.stripeConnected : false,
  }))

  return (
    <article className={cn(cardClass, 'p-6')}>
      {mandateImportOpen ? <MandateImportModal onClose={() => setMandateImportOpen(false)} /> : null}
      <PanelHeader
        icon="card"
        heading={settingsContent.paymentSetup.heading}
        subheading={settingsContent.paymentSetup.subheading}
        editing={editing}
        canMutate={canMutate}
        onEdit={startEdit}
      />

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {providers.map((provider) => {
          const connected = connectionMap[provider.id]
          return (
            <div key={provider.id} className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-foreground">{provider.name}</h3>
                  <p className="mt-1 text-sm text-muted">{provider.description}</p>
                </div>
                <span
                  className={cn(
                    'inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold',
                    connected ? 'bg-success/10 text-success' : 'bg-surface text-muted',
                  )}
                >
                  {connected ? status.connected : status.notConnected}
                </span>
              </div>
              <MutationGate canMutate={canMutate}>
                {provider.id === 'gocardless' && gcFormOpen && !connected ? (
                  <GoCardlessTokenForm
                    onConnected={({ webhookUrl }) => {
                      setGcFormOpen(false)
                      // Connected, but not finished: the admin still has to add our webhook in GoCardless.
                      setGcSecretSaved(false)
                      setGcWebhook({ url: webhookUrl })
                    }}
                    onCancel={() => setGcFormOpen(false)}
                  />
                ) : provider.id === 'gocardless' && connected && gcWebhook ? (
                  <GoCardlessWebhookSetup
                    webhookUrl={gcWebhook.url}
                    onSaved={() => {
                      setGcSecretSaved(true)
                      setGcWebhook(null)
                    }}
                    onLater={() => setGcWebhook(null)}
                  />
                ) : connected ? (
                  <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
                    <button
                      type="button"
                      onClick={() => void handleDisconnect(provider.id, provider.name)}
                      disabled={disconnect.isPending}
                      className="rounded-xl border border-danger/30 px-3.5 py-2 font-semibold text-danger transition-colors hover:bg-danger/5 disabled:opacity-60"
                    >
                      {disconnect.isPending && disconnect.variables === provider.id
                        ? settingsContent.paymentSetup.disconnecting
                        : settingsContent.paymentSetup.disconnect}
                    </button>
                    {provider.id === 'gocardless' ? (
                      <>
                        {gcSecretSaved ? (
                          <span className="text-success">{settingsContent.paymentSetup.goCardlessWebhook.savedNote}</span>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setGcWebhook({ url: null })}
                          className="font-semibold text-primary hover:underline"
                        >
                          {settingsContent.paymentSetup.goCardlessWebhook.reopen}
                        </button>
                        <div className="basis-full">
                          <button
                            type="button"
                            onClick={() => setMandateImportOpen(true)}
                            className="font-semibold text-primary hover:underline"
                          >
                            {directDebitContent.import.open}
                          </button>
                          <p className="mt-1 text-xs text-muted">{directDebitContent.import.openHint}</p>
                        </div>
                      </>
                    ) : null}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleConnect(provider.id)}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl border border-primary/30 px-3.5 py-2 text-sm font-semibold text-primary transition-colors hover:bg-accent-surface"
                  >
                    {provider.connectLabel}
                  </button>
                )}
                {disconnectError?.provider === provider.id ? (
                  <FieldError message={disconnectError.message} size="sm" />
                ) : null}
              </MutationGate>
            </div>
          )
        })}
      </div>

      <div className={cn('mt-6 space-y-5', !editing && 'pointer-events-none')}>
        <Field label={settings.defaultPaymentRule.label} labelWeight="medium">
          <Select
            value={values.defaultPaymentRule}
            onChange={(e) => updateField('defaultPaymentRule', e.target.value)}
            options={[...setupWizardContent.paymentSetup.paymentRules]}
            disabled={!editing}
            className={settingsSelectClass}
          />
        </Field>

        <PaymentMethodsField
          values={values}
          connections={connectionMap}
          onChange={(patch) => setDraft({ ...values, ...patch })}
          disabled={!editing}
          selectClassName={settingsSelectClass}
        />

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={defaultsCopy.dueDays} labelWeight="medium">
            <Input
              aria-label={defaultsCopy.dueDays}
              inputMode="numeric"
              value={values.invoiceDueDays}
              onChange={(e) => updateField('invoiceDueDays', e.target.value.replace(/\D/g, '').slice(0, 2))}
              readOnly={!editing}
              className={cn(!editing && 'bg-surface')}
            />
          </Field>
          <Field label={defaultsCopy.noDirectDebit} labelWeight="medium">
            <Select
              aria-label={defaultsCopy.noDirectDebit}
              value={values.noDirectDebitAction}
              onChange={(e) => updateField('noDirectDebitAction', e.target.value as SettingsPaymentForm['noDirectDebitAction'])}
              options={noDirectDebitOptions}
              disabled={!editing}
              className={settingsSelectClass}
            />
          </Field>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-foreground">{settings.vatApplicable.label}</p>
            <p className="mt-0.5 text-sm text-muted">{settings.vatApplicable.description}</p>
          </div>
          <Toggle
            checked={values.vatApplicable}
            onChange={(vatApplicable) => updateField('vatApplicable', vatApplicable)}
            ariaLabel={settings.vatApplicable.label}
          />
        </div>

        <InvoiceDetailsFields
          values={values}
          errors={detailErrors}
          editing={editing}
          onChange={(field, value) => updateField(field, value)}
        />

        {formError ? <FieldError message={formError} /> : null}
      </div>

      {editing ? (
        <SaveBar onSave={save} onCancel={cancelEdit} pending={update.isPending} />
      ) : null}
    </article>
  )
}

/** GHL-10: optional invoice footer and payment terms, with help text and length errors tied to the field. */
function InvoiceDetailsFields({
  values,
  errors,
  editing,
  onChange,
}: {
  values: InvoiceDetailsForm
  errors: Partial<Record<keyof InvoiceDetailsForm, string>>
  editing: boolean
  onChange: (field: keyof InvoiceDetailsForm, value: string) => void
}) {
  const copy = settingsContent.paymentSetup.invoiceDetails
  const fields = [
    { key: 'invoiceFooter', label: copy.footerLabel, help: copy.footerHelp },
    { key: 'paymentTerms', label: copy.termsLabel, help: copy.termsHelp },
  ] as const
  return (
    <>
      {fields.map(({ key, label, help }) => (
        <div key={key}>
          <label htmlFor={`invoice-details-${key}`} className="mb-2 block text-sm font-medium text-foreground">
            {label}
          </label>
          <Textarea
            id={`invoice-details-${key}`}
            value={values[key]}
            onChange={(event) => onChange(key, event.target.value)}
            readOnly={!editing}
            aria-invalid={errors[key] ? true : undefined}
            aria-describedby={`invoice-details-${key}-help${errors[key] ? ` invoice-details-${key}-error` : ''}`}
            className={cn('min-h-[4.5rem]', !editing && 'bg-surface')}
          />
          <p id={`invoice-details-${key}-help`} className="mt-1 text-xs text-muted">
            {help}
          </p>
          {errors[key] ? (
            <p id={`invoice-details-${key}-error`} role="alert" className="mt-1 text-sm text-danger">
              {errors[key]}
            </p>
          ) : null}
        </div>
      ))}
    </>
  )
}

function RoundSettingsPanel({ canMutate }: { canMutate: boolean }) {
  const query = useRoundSettings()
  const update = useUpdateRoundSettings()
  const { showToast } = useToast()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<SettingsRoundForm | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  if (query.isPending) return <SettingsFormSkeleton fields={2} />
  if (query.isError) {
    return (
      <SectionError
        message="Could not load round settings."
        onRetry={() => query.refetch()}
      />
    )
  }

  const values = draft ?? settingsRoundToForm(query.data)
  const wizardRounds = setupWizardContent.roundSettings
  const { fields, recurringCycles } = wizardRounds
  const days = setupWizardContent.businessProfile.days
  const roundCopy = settingsContent.roundSettings

  function startEdit() {
    setDraft(settingsRoundToForm(query.data))
    setEditing(true)
    setFormError(null)
  }

  function cancelEdit() {
    setDraft(null)
    setEditing(false)
    setFormError(null)
  }

  async function save() {
    if (!canMutate) return
    setFormError(null)
    try {
      await update.mutateAsync(settingsRoundFromForm(values))
      setDraft(null)
      setEditing(false)
      showToast(settingsContent.toasts.saved)
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) {
        setFormError(error.message)
        return
      }
      throw error
    }
  }

  return (
    <article className={cn(cardClass, 'p-6')}>
      <PanelHeader
        icon="refresh"
        heading={settingsContent.roundSettings.heading}
        subheading={settingsContent.roundSettings.subheading}
        editing={editing}
        canMutate={canMutate}
        onEdit={startEdit}
      />

      <div className={cn('mt-6 space-y-6', !editing && 'pointer-events-none')}>
        <div>
          <p className="mb-2.5 text-sm font-medium text-muted">{fields.recurringCycle.label}</p>
          <div
            role="radiogroup"
            aria-label={fields.recurringCycle.label}
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            {recurringCycles.map((option) => {
              const active = values.recurringCycle === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setDraft({ ...values, recurringCycle: option.id })}
                  className={cn(
                    'rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors duration-150',
                    active
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-primary/30 bg-accent-surface text-primary hover:border-primary/50',
                  )}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
        </div>

        <Field label={setupWizardContent.businessProfile.fields.workingDays.label} labelWeight="medium">
          <DaySelector
            days={days}
            selected={values.workingDays}
            onChange={(workingDays) => setDraft({ ...values, workingDays })}
          />
        </Field>

        <Field label={roundCopy.cleanMethod} labelWeight="medium">
          <Select
            aria-label={roundCopy.cleanMethod}
            value={values.cleanMethod}
            onChange={(e) => setDraft({ ...values, cleanMethod: e.target.value as SettingsRoundForm['cleanMethod'] })}
            options={wizardRounds.cleanMethods.map((method) => ({ value: method.id, label: method.label }))}
            disabled={!editing}
            className={settingsSelectClass}
          />
        </Field>

        <div>
          <p className="text-sm font-medium text-foreground">{roundCopy.reminder}</p>
          <p className="mt-0.5 text-sm text-muted">{roundCopy.reminderDescription}</p>
          <div className="mt-3">
            <ReminderChecklist
              ariaLabel={roundCopy.reminder}
              values={values}
              onChange={(patch) => setDraft({ ...values, ...patch })}
              disabled={!editing}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-foreground">{fields.autoGenerateVisits.label}</p>
            <p className="mt-0.5 text-sm text-muted">{fields.autoGenerateVisits.description}</p>
          </div>
          <Toggle
            checked={values.autoGenerateVisits}
            onChange={(autoGenerateVisits) => setDraft({ ...values, autoGenerateVisits })}
            ariaLabel={fields.autoGenerateVisits.label}
          />
        </div>

        {formError ? <FieldError message={formError} /> : null}
      </div>

      {editing ? (
        <SaveBar onSave={save} onCancel={cancelEdit} pending={update.isPending} />
      ) : null}
    </article>
  )
}

/** Settings → Templates — the tenant's real templates (GET/PATCH /settings/message-templates). */
function SmsTemplatesPanel({
  canMutate,
  onConnectMessaging,
}: {
  canMutate: boolean
  onConnectMessaging: () => void
}) {
  const query = useMessageTemplates()
  const ghlStatus = useGhlStatus()
  const update = useUpdateMessageTemplate()
  const create = useCreateMessageTemplate()
  const remove = useDeleteMessageTemplate()
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newChannel, setNewChannel] = useState<'SMS' | 'WHATSAPP' | 'EMAIL'>('SMS')
  const [newSubject, setNewSubject] = useState('')
  const [newBody, setNewBody] = useState('')
  const [createError, setCreateError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const { showToast } = useToast()
  const copy = settingsContent.smsTemplates
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftBody, setDraftBody] = useState('')
  const [editError, setEditError] = useState<string | null>(null)

  if (query.isPending) return <SettingsSmsSkeleton />
  if (query.isError) {
    return <SectionError message={copy.loadError} onRetry={() => query.refetch()} />
  }

  const templates = query.data ?? []

  async function save(id: string) {
    if (!draftBody.trim()) {
      setEditError(copy.bodyRequired)
      return
    }
    try {
      await update.mutateAsync({ id, body: draftBody.trim() })
      setEditingId(null)
      showToast(copy.saved)
    } catch (error) {
      setEditError(errorMessage(error))
    }
  }

  async function createTemplate() {
    if (!newName.trim()) return setCreateError(copy.nameRequired)
    if (!newBody.trim()) return setCreateError(copy.bodyRequired)
    if (newChannel === 'EMAIL' && !newSubject.trim()) return setCreateError(copy.subjectRequired)
    try {
      await create.mutateAsync({
        name: newName.trim(),
        channel: newChannel,
        body: newBody.trim(),
        ...(newChannel === 'EMAIL' ? { subject: newSubject.trim() } : {}),
      })
      setCreating(false)
      setNewName('')
      setNewBody('')
      setNewSubject('')
      setCreateError(null)
      showToast(copy.created)
    } catch (error) {
      setCreateError(errorMessage(error))
    }
  }

  async function deleteTemplate(id: string) {
    try {
      await remove.mutateAsync(id)
      setDeletingId(null)
      showToast(copy.deleted)
    } catch (error) {
      setDeletingId(null)
      showToast(errorMessage(error))
    }
  }

  return (
    <article className={cn(cardClass, 'p-6')}>
      <div className="flex items-start gap-3 border-b border-border pb-5">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-surface text-accent">
          <DashboardIcon name="message" className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-base font-semibold text-foreground">{copy.heading}</h2>
          <p className="mt-0.5 text-sm text-muted">{copy.subheading}</p>
        </div>
        {canMutate && !creating ? (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="ml-auto shrink-0 rounded-xl bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            {copy.new}
          </button>
        ) : null}
      </div>

      {creating ? (
        <div className="mt-5 space-y-3 rounded-xl border border-border bg-card px-4 py-4">
          <Field label={copy.nameLabel} size="sm" labelWeight="medium">
            <Input inputSize="sm" value={newName} onChange={(event) => setNewName(event.target.value)} />
          </Field>
          <Field label={copy.channelLabel} size="sm" labelWeight="medium">
            <Select
              inputSize="sm"
              value={newChannel}
              onChange={(event) => setNewChannel(event.target.value as 'SMS' | 'WHATSAPP' | 'EMAIL')}
              options={Object.entries(copy.channels).map(([value, label]) => ({ value, label }))}
            />
          </Field>
          {newChannel === 'EMAIL' ? (
            <Field label={copy.subjectLabel} size="sm" labelWeight="medium">
              <Input inputSize="sm" value={newSubject} onChange={(event) => setNewSubject(event.target.value)} />
            </Field>
          ) : null}
          <Field label={copy.bodyLabel} size="sm" labelWeight="medium">
            <Textarea inputSize="sm" value={newBody} onChange={(event) => setNewBody(event.target.value)} />
          </Field>
          {createError ? <FieldError message={createError} size="sm" /> : null}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void createTemplate()}
              disabled={create.isPending}
              className="rounded-xl bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {create.isPending ? copy.creating : copy.create}
            </button>
            <button
              type="button"
              onClick={() => {
                setCreating(false)
                setCreateError(null)
              }}
              disabled={create.isPending}
              className="rounded-xl border border-border px-3.5 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-surface disabled:opacity-60"
            >
              {copy.cancel}
            </button>
          </div>
        </div>
      ) : null}

      <div className="mt-6 rounded-xl border border-primary/20 bg-accent-surface px-4 py-3 text-sm text-foreground">
        {copy.sendingNote}
        {/* GAP-017: until GoHighLevel is connected, point straight at the Integrations card. */}
        {ghlStatus.data && !ghlStatus.data.connected ? (
          <p className="mt-2">
            {copy.notConnectedNote}{' '}
            <button
              type="button"
              onClick={onConnectMessaging}
              className="font-semibold text-primary underline underline-offset-2"
            >
              {copy.connectMessaging}
            </button>
          </p>
        ) : null}
      </div>

      {templates.length === 0 ? (
        <p className="mt-5 text-sm text-muted">{copy.empty}</p>
      ) : (
        <ul className="mt-5 space-y-2">
          {templates.map((template) => {
            const editing = editingId === template.id
            return (
              <li key={template.id} className="rounded-xl border border-border bg-card px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <p className="truncate text-sm font-semibold text-foreground">{template.name}</p>
                    {template.channel ? (
                      <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[11px] font-semibold text-muted">
                        {copy.channels[template.channel] ?? template.channel}
                      </span>
                    ) : null}
                  </div>
                  {canMutate && !editing ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(template.id)
                        setDraftBody(template.body)
                        setEditError(null)
                      }}
                      className="shrink-0 text-sm font-semibold text-primary hover:underline"
                    >
                      {copy.edit}
                    </button>
                  ) : null}
                  {canMutate && !editing ? (
                    <button
                      type="button"
                      onClick={() => setDeletingId(template.id)}
                      className="shrink-0 text-sm font-semibold text-danger hover:underline"
                    >
                      {copy.delete}
                    </button>
                  ) : null}
                </div>
                {deletingId === template.id ? (
                  <div role="alert" className="mt-3 flex flex-wrap items-center gap-2 text-sm text-foreground">
                    <span>{copy.confirmDelete.replace('{name}', template.name)}</span>
                    <button
                      type="button"
                      onClick={() => void deleteTemplate(template.id)}
                      disabled={remove.isPending}
                      className="rounded-xl bg-danger px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
                    >
                      {remove.isPending ? copy.deleting : copy.confirmDeleteYes}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingId(null)}
                      disabled={remove.isPending}
                      className="rounded-xl border border-border px-3 py-1.5 text-sm font-semibold text-foreground"
                    >
                      {copy.cancel}
                    </button>
                  </div>
                ) : null}
                {editing ? (
                  <div className="mt-3 space-y-2">
                    <Textarea
                      inputSize="sm"
                      value={draftBody}
                      onChange={(event) => {
                        setDraftBody(event.target.value)
                        setEditError(null)
                      }}
                    />
                    {editError ? <FieldError message={editError} size="sm" /> : null}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void save(template.id)}
                        disabled={update.isPending}
                        className="rounded-xl bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
                      >
                        {update.isPending ? copy.saving : copy.save}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        disabled={update.isPending}
                        className="rounded-xl border border-border px-3.5 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-surface disabled:opacity-60"
                      >
                        {copy.cancel}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-1 line-clamp-2 text-sm text-muted">{template.body}</p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </article>
  )
}

function TechnicianManagementPanel({ canMutate }: { canMutate: boolean }) {
  const isAdmin = useIsAdmin()
  const query = useTechnicians()
  const create = useCreateTechnician()
  const update = useUpdateTechnician()
  const remove = useDeleteTechnician()
  const { showToast } = useToast()
  const { addForm, columns, appStatusLabels, roleOptions, actions, addTechnician: addTechnicianLabel } =
    setupWizardContent.technicianManagement

  const [showAddForm, setShowAddForm] = useState(false)
  const [form, setForm] = useState({ fullName: '', mobile: '', role: '' })
  const [formError, setFormError] = useState<string | null>(null)
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  /** WEB-02: deactivate / delete asks first. */
  const [pendingRemoval, setPendingRemoval] = useState<SettingsTechnicianRow | null>(null)
  const [removalError, setRemovalError] = useState<string | null>(null)

  const technicians = useMemo(
    () => settingsTechniciansToRows(query.data),
    [query.data],
  )

  if (query.isPending) return <SettingsTechniciansSkeleton />
  if (query.isError) {
    return (
      <SectionError
        message="Could not load technicians."
        onRetry={() => query.refetch()}
      />
    )
  }

  async function addTechnicianSubmit() {
    if (!canMutate) return
    const fullName = form.fullName.trim()
    const mobile = form.mobile.trim()
    if (!fullName) {
      setFormError(addForm.validation.nameRequired)
      return
    }
    if (!mobile) {
      setFormError(addForm.validation.mobileRequired)
      return
    }
    setFormError(null)
    await create.mutateAsync({
      name: fullName,
      phone: mobile,
      role: form.role || undefined,
      active: true,
    })
    setForm({ fullName: '', mobile: '', role: '' })
    setShowAddForm(false)
    showToast(settingsContent.toasts.technicianAdded)
  }

  async function confirmRemoveOrDeactivate() {
    const technician = pendingRemoval
    if (!canMutate || !technician) return
    const copy = technician.profileId ? confirmDialogContent.technicianDeactivate : confirmDialogContent.technicianDelete
    setRemovalError(null)
    try {
      if (technician.profileId) {
        await update.mutateAsync({ id: technician.id, input: { active: false } })
      } else {
        await remove.mutateAsync(technician.id)
      }
      setPendingRemoval(null)
      showToast(copy.done)
    } catch (error) {
      setRemovalError(error instanceof ApiError ? error.message : copy.failed)
    }
  }

  function closeRemoval() {
    setPendingRemoval(null)
    setRemovalError(null)
  }

  const removalCopy = pendingRemoval?.profileId
    ? confirmDialogContent.technicianDeactivate
    : confirmDialogContent.technicianDelete
  const pending =
    create.isPending || update.isPending || remove.isPending

  return (
    <article className={cn(cardClass, 'p-6')}>
      <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-surface text-accent">
            <DashboardIcon name="technicians" className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-foreground">
              {settingsContent.technicianManagement.heading}
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              {settingsContent.technicianManagement.subheading}
            </p>
          </div>
        </div>
        <MutationGate canMutate={canMutate}>
          <button
            type="button"
            onClick={() => setShowAddForm(true)}
            disabled={pending}
            className={cn(dashboardCtaClass, 'shrink-0 px-4 py-2 text-sm')}
          >
            <DashboardIcon name="plus" className="h-4 w-4" />
            {addTechnicianLabel}
          </button>
        </MutationGate>
      </div>

      <div className="mt-6 space-y-5">
        {canMutate && !isAdmin ? (
          <AdminOnlyNote id={ADMIN_TECHNICIAN_NOTE_ID}>{apiErrorsContent.adminOnlyNotes.technicians}</AdminOnlyNote>
        ) : null}
        {showAddForm && canMutate ? (
          <div className="rounded-xl border border-primary/20 bg-accent-surface p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-foreground">{addForm.title}</h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label={addForm.fields.fullName.label} required labelWeight="medium" size="sm">
                <Input
                  inputSize="sm"
                  value={form.fullName}
                  onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                  placeholder={addForm.fields.fullName.placeholder}
                  className="rounded-lg bg-card"
                />
              </Field>
              <Field label={addForm.fields.mobile.label} required labelWeight="medium" size="sm">
                <PhoneInput
                  inputSize="sm"
                  value={form.mobile}
                  onValueChange={(mobile) => setForm((p) => ({ ...p, mobile }))}
                  placeholder={addForm.fields.mobile.placeholder}
                  className="rounded-lg bg-card"
                />
              </Field>
              <Field
                label={addForm.fields.role.label}
                labelWeight="medium"
                size="sm"
                className="sm:col-span-2"
              >
                <Select
                  inputSize="sm"
                  value={form.role}
                  onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                  options={[...roleOptions]}
                  className={cn(settingsSelectClass, 'bg-card')}
                />
              </Field>
            </div>
            {formError ? <FieldError message={formError} size="sm" /> : null}
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={addTechnicianSubmit}
                disabled={create.isPending}
                className={cn(dashboardCtaClass, 'px-4 py-2 text-sm disabled:opacity-60')}
              >
                {create.isPending ? 'Adding…' : addForm.actions.confirm}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAddForm(false)
                  setFormError(null)
                }}
                className="rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold"
              >
                {addForm.actions.cancel}
              </button>
            </div>
          </div>
        ) : null}

        <div className="overflow-hidden rounded-xl border border-border">
          <div className="hidden grid-cols-[1.4fr_1fr_1fr_0.9fr_3rem] gap-4 border-b border-border bg-surface/80 px-4 py-2.5 text-xs font-medium tracking-wide text-muted uppercase sm:grid">
            <span>{columns.name}</span>
            <span>{columns.phone}</span>
            <span>{columns.role}</span>
            <span>{columns.appStatus}</span>
            <span />
          </div>
          <ul className="divide-y divide-border">
            {technicians.map((technician) => (
              <li
                key={technician.id}
                className="grid gap-3 px-4 py-3 sm:grid-cols-[1.4fr_1fr_1fr_0.9fr_3rem] sm:items-center"
              >
                <span className="font-semibold text-foreground">{technician.displayName}</span>
                <span className="text-sm text-muted">{technician.phone || '—'}</span>
                <span className="text-sm text-muted">{technician.role ? technicianRoleLabel(technician.role) : '—'}</span>
                <span className="text-sm text-muted">
                  {appStatusLabels[technician.appStatus]}
                </span>
                <div className="relative justify-self-end">
                  {canMutate && technician.appStatus !== 'inactive' ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenMenuId((id) =>
                            id === technician.id ? null : technician.id,
                          )
                        }
                        className="rounded-md p-1 text-muted hover:bg-surface"
                        aria-label={actions.moreOptions}
                        disabled={pending}
                      >
                        ···
                      </button>
                      {openMenuId === technician.id ? (
                        <div className="absolute right-0 z-10 mt-1 min-w-[9rem] rounded-lg border border-border bg-card p-1 shadow-md">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null)
                              setPendingRemoval(technician)
                            }}
                            disabled={!technician.profileId && !isAdmin}
                            aria-describedby={!technician.profileId && !isAdmin ? ADMIN_TECHNICIAN_NOTE_ID : undefined}
                            className="w-full rounded-md px-3 py-2 text-left text-sm text-danger hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {technician.profileId ? 'Deactivate' : actions.delete}
                          </button>
                        </div>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <ConfirmDialog
        open={pendingRemoval !== null}
        title={removalCopy.title}
        description={fillCopy(removalCopy.description, { name: pendingRemoval?.displayName ?? '' })}
        confirmLabel={removalCopy.confirm}
        pending={update.isPending || remove.isPending}
        error={removalError}
        onConfirm={() => void confirmRemoveOrDeactivate()}
        onClose={closeRemoval}
      />
    </article>
  )
}

function parsePostcodeSectors(value: string): string[] {
  return value
    .split(/[,;]/)
    .map((sector) => sector.trim().toUpperCase())
    .filter(Boolean)
}

type ServiceAreaForm = { name: string; postcodeSectors: string }

/** Shared by add and edit: a trimmed name plus upper-cased, comma-joined sectors, or the first problem. */
function validateServiceAreaForm(
  form: ServiceAreaForm,
): { error: string } | { name: string; postcodeSector: string } {
  const { validation } = settingsContent.serviceArea.addForm
  const name = form.name.trim()
  const postcodeSectors = parsePostcodeSectors(form.postcodeSectors)
  if (!name) return { error: validation.nameRequired }
  if (postcodeSectors.length === 0) return { error: validation.postcodeRequired }
  if (postcodeSectors.some((sector) => !isValidPostcodeSector(sector))) {
    return { error: validation.postcodeInvalid }
  }
  return { name, postcodeSector: postcodeSectors.join(',') }
}

function ServiceAreasPanel({ canMutate }: { canMutate: boolean }) {
  const query = useServiceAreas()
  const create = useCreateServiceArea()
  const update = useUpdateServiceArea()
  const remove = useDeleteServiceArea()
  const { showToast } = useToast()
  const { addForm, editForm, actions } = settingsContent.serviceArea

  const [showAddForm, setShowAddForm] = useState(false)
  const [form, setForm] = useState<ServiceAreaForm>({ name: '', postcodeSectors: '' })
  const [formError, setFormError] = useState<string | null>(null)
  /** One area is edited at a time; the draft holds its values until Save or Cancel. */
  const [editing, setEditing] = useState<(ServiceAreaForm & { id: string }) | null>(null)
  const [editError, setEditError] = useState<string | null>(null)
  /** WEB-02: deleting an area asks first. */
  const [pendingDelete, setPendingDelete] = useState<SettingsServiceAreaRow | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const areas = useMemo(() => settingsServiceAreasToRows(query.data), [query.data])

  if (query.isPending) return <SettingsServiceAreasSkeleton />
  if (query.isError) {
    return (
      <SectionError
        message="Could not load service areas."
        onRetry={() => query.refetch()}
      />
    )
  }

  async function addArea() {
    if (!canMutate) return
    const parsed = validateServiceAreaForm(form)
    if ('error' in parsed) {
      setFormError(parsed.error)
      return
    }
    setFormError(null)
    await create.mutateAsync({ ...parsed, isDefault: areas.length === 0 })
    setForm({ name: '', postcodeSectors: '' })
    setShowAddForm(false)
    showToast(settingsContent.toasts.areaAdded)
  }

  function startEditArea(area: SettingsServiceAreaRow) {
    setEditing({ id: area.id, name: area.name, postcodeSectors: area.postcodeSectors.join(', ') })
    setEditError(null)
  }

  function cancelEditArea() {
    setEditing(null)
    setEditError(null)
  }

  async function saveEditArea(draft: ServiceAreaForm & { id: string }) {
    const parsed = validateServiceAreaForm(draft)
    if ('error' in parsed) {
      setEditError(parsed.error)
      return
    }
    setEditError(null)
    try {
      await update.mutateAsync({ id: draft.id, input: parsed })
      cancelEditArea()
      showToast(settingsContent.toasts.areaUpdated)
    } catch (error) {
      // The area was removed elsewhere: close the editor, say so, and refresh the list.
      if (error instanceof ApiError && error.status === 404) {
        cancelEditArea()
        showToast(confirmDialogContent.serviceArea.gone)
        void query.refetch()
        return
      }
      setEditError(errorMessage(error))
    }
  }

  async function confirmDeleteArea() {
    const area = pendingDelete
    if (!canMutate || !area || (area.linkedRounds.count ?? 0) > 0) return
    const copy = confirmDialogContent.serviceArea
    setDeleteError(null)
    try {
      await remove.mutateAsync(area.id)
      setPendingDelete(null)
      showToast(copy.deleted)
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setPendingDelete(null)
        showToast(copy.gone)
        void query.refetch()
        return
      }
      setDeleteError(errorMessage(error))
    }
  }

  function closeDeleteArea() {
    setPendingDelete(null)
    setDeleteError(null)
  }

  return (
    <article className={cn(cardClass, 'p-6')}>
      <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-surface text-accent">
            <DashboardIcon name="map-pin" className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-foreground">
              {settingsContent.serviceArea.heading}
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              {settingsContent.serviceArea.subheading}
            </p>
          </div>
        </div>
        <MutationGate canMutate={canMutate}>
          <button
            type="button"
            onClick={() => setShowAddForm(true)}
            disabled={create.isPending}
            className={cn(dashboardCtaClass, 'shrink-0 px-4 py-2 text-sm')}
          >
            <DashboardIcon name="plus" className="h-4 w-4" />
            {settingsContent.serviceArea.addArea}
          </button>
        </MutationGate>
      </div>

      <div className="mt-6 space-y-5">
        {showAddForm && canMutate ? (
          <div className="rounded-xl border border-primary/20 bg-accent-surface p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-foreground">{addForm.title}</h3>
            <div className="mt-4 space-y-3">
              <Input
                inputSize="sm"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder={addForm.fields.areaName.placeholder}
                className="rounded-lg bg-card"
              />
              <Input
                inputSize="sm"
                value={form.postcodeSectors}
                onChange={(e) =>
                  setForm((p) => ({ ...p, postcodeSectors: e.target.value }))
                }
                placeholder={addForm.fields.postcodeSectors.placeholder}
                className="rounded-lg bg-card"
              />
              {formError ? <FieldError message={formError} size="sm" /> : null}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={addArea}
                  disabled={create.isPending}
                  className={cn(dashboardCtaClass, 'px-4 py-2 text-sm disabled:opacity-60')}
                >
                  {create.isPending ? 'Adding…' : addForm.actions.confirm}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold"
                >
                  {addForm.actions.cancel}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {areas.map((area) => {
            const linked = area.linkedRounds.count > 0
            if (canMutate && editing?.id === area.id) {
              return (
                <li
                  key={area.id}
                  className="rounded-xl border border-primary/20 bg-accent-surface p-4 shadow-sm"
                >
                  <form
                    className="space-y-3"
                    onSubmit={(e) => {
                      e.preventDefault()
                      void saveEditArea(editing)
                    }}
                  >
                    <Input
                      inputSize="sm"
                      aria-label={addForm.fields.areaName.label}
                      value={editing.name}
                      onChange={(e) => {
                        setEditing({ ...editing, name: e.target.value })
                      }}
                      placeholder={addForm.fields.areaName.placeholder}
                      className="rounded-lg bg-card"
                    />
                    <Input
                      inputSize="sm"
                      aria-label={addForm.fields.postcodeSectors.label}
                      value={editing.postcodeSectors}
                      onChange={(e) => {
                        setEditing({ ...editing, postcodeSectors: e.target.value })
                      }}
                      placeholder={addForm.fields.postcodeSectors.placeholder}
                      className="rounded-lg bg-card"
                    />
                    {editError ? <FieldError message={editError} size="sm" /> : null}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        disabled={update.isPending}
                        className={cn(dashboardCtaClass, 'px-4 py-2 text-sm disabled:opacity-60')}
                      >
                        {update.isPending ? editForm.actions.saving : editForm.actions.save}
                      </button>
                      <button
                        type="button"
                        onClick={cancelEditArea}
                        className="rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold"
                      >
                        {editForm.actions.cancel}
                      </button>
                    </div>
                  </form>
                </li>
              )
            }
            return (
              <li
                key={area.id}
                className="rounded-xl border border-border bg-card p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-foreground">{area.name}</h3>
                  {canMutate ? (
                    <div className="-mt-0.5 -mr-0.5 flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => startEditArea(area)}
                        title={actions.edit}
                        aria-label={actions.edit}
                        className="shrink-0 rounded-md p-1 text-muted transition-colors hover:bg-surface hover:text-foreground"
                      >
                        <DashboardIcon name="edit" className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(area)}
                        disabled={linked || remove.isPending}
                        title={
                          linked
                            ? 'Cannot delete: linked to one or more rounds'
                            : actions.delete
                        }
                        aria-label={actions.delete}
                        className={cn(
                          'shrink-0 rounded-md p-1 transition-colors',
                          linked
                            ? 'cursor-not-allowed text-muted/40'
                            : 'text-muted hover:bg-surface hover:text-danger',
                        )}
                      >
                        <DashboardIcon name="trash" className="h-4 w-4" />
                      </button>
                    </div>
                  ) : null}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {area.postcodeSectors.map((sector) => (
                    <span
                      key={sector}
                      className="rounded-md bg-sidebar px-2 py-0.5 text-[11px] font-semibold tracking-wide text-sidebar-foreground uppercase"
                    >
                      {sector}
                    </span>
                  ))}
                </div>
                <p className="mt-3 text-xs text-muted">
                  {settingsContent.serviceArea.linkedRounds}{' '}
                  {linked ? area.linkedRounds.names.join(', ') : 'None'}
                </p>
              </li>
            )
          })}
        </ul>
      </div>
      <ConfirmDialog
        open={pendingDelete !== null}
        title={confirmDialogContent.serviceArea.title}
        description={fillCopy(confirmDialogContent.serviceArea.description, { name: pendingDelete?.name ?? '' })}
        confirmLabel={confirmDialogContent.serviceArea.confirm}
        pending={remove.isPending}
        error={deleteError}
        onConfirm={() => void confirmDeleteArea()}
        onClose={closeDeleteArea}
      />
    </article>
  )
}

const categoryTagClass: Record<string, string> = {
  'window-cleaning': 'bg-primary/10 text-primary',
  'exterior-cleaning': 'bg-accent-surface text-accent',
  'gutter-fascia': 'bg-warning-surface text-warning-foreground',
  specialist: 'bg-success/10 text-success',
}

function ServiceCataloguePanel({ canMutate }: { canMutate: boolean }) {
  const query = useServices()
  const create = useCreateService()
  const update = useUpdateService()
  const remove = useDeleteService()
  const [deletingService, setDeletingService] = useState<CatalogueService | null>(null)
  const { showToast } = useToast()
  const { categories, columns, tags, actions, addService } =
    setupWizardContent.serviceCatalogue

  const [modalOpen, setModalOpen] = useState(false)
  const [editingService, setEditingService] = useState<CatalogueService | null>(null)

  const services = useMemo(
    () => settingsServicesToCatalogue(query.data),
    [query.data],
  )

  const categoryOptions = useMemo(
    () =>
      categories
        .filter((category) => category.id !== 'all')
        .map((category) => ({ value: category.id, label: category.label })),
    [categories],
  )

  const categoryLabels = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c.label])),
    [categories],
  )

  if (query.isPending) return <SettingsServicesSkeleton />
  if (query.isError) {
    return (
      <SectionError
        message="Could not load services."
        onRetry={() => query.refetch()}
      />
    )
  }

  async function saveService(service: CatalogueService) {
    if (!canMutate) return
    const isEdit = services.some((item) => item.id === service.id)
    const input = catalogueServiceToInput(service)
    if (isEdit) {
      await update.mutateAsync({ id: service.id, input })
      showToast(settingsContent.toasts.serviceUpdated)
    } else {
      await create.mutateAsync(input)
      showToast(settingsContent.toasts.serviceAdded)
    }
  }

  async function toggleActive(service: CatalogueService) {
    if (!canMutate) return
    await update.mutateAsync({
      id: service.id,
      input: { active: !service.active },
    })
  }

  async function deleteService(id: string) {
    if (!canMutate) return
    try {
      await remove.mutateAsync(id)
      setDeletingService(null)
    } catch (error) {
      setDeletingService(null)
      if (error instanceof ApiError && error.status === 404) {
        showToast('This service no longer exists.')
        query.refetch()
        return
      }
      throw error
    }
  }

  const pending = create.isPending || update.isPending || remove.isPending

  return (
    <>
      <Modal
        open={deletingService !== null}
        onClose={remove.isPending ? () => undefined : () => setDeletingService(null)}
        title={settingsContent.serviceDelete.title}
        size="compact"
        maxWidthClass="max-w-md"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <ModalButton compact variant="secondary" className="w-full" disabled={remove.isPending} onClick={() => setDeletingService(null)}>
              {settingsContent.serviceDelete.keep}
            </ModalButton>
            <ModalButton
              compact
              variant="danger"
              className="w-full"
              disabled={remove.isPending}
              onClick={() => deletingService && void deleteService(deletingService.id)}
            >
              {remove.isPending ? settingsContent.serviceDelete.deleting : settingsContent.serviceDelete.confirm}
            </ModalButton>
          </div>
        }
      >
        <p className="text-sm text-foreground">
          {settingsContent.serviceDelete.body.replace('{name}', deletingService?.name ?? '')}
        </p>
      </Modal>
      <article className={cn(cardClass, 'p-6')}>
        <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-surface text-accent">
              <DashboardIcon name="briefcase" className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-foreground">
                {settingsContent.serviceCatalogue.heading}
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                {settingsContent.serviceCatalogue.subheading}
              </p>
            </div>
          </div>
          <MutationGate canMutate={canMutate}>
            <button
              type="button"
              onClick={() => {
                setEditingService(null)
                setModalOpen(true)
              }}
              disabled={pending}
              className={cn(dashboardCtaClass, 'shrink-0 px-4 py-2 text-sm')}
            >
              <DashboardIcon name="plus" className="h-4 w-4" />
              {addService}
            </button>
          </MutationGate>
        </div>

        <div className="mt-6 overflow-hidden rounded-xl border border-border">
          <div className="hidden grid-cols-[1fr_7rem_6rem_8.5rem] gap-4 border-b border-border bg-surface/80 px-5 py-3 text-xs font-medium tracking-wide text-muted uppercase sm:grid">
            <span>{columns.service}</span>
            <span className="text-right">{columns.defaultPrice}</span>
            <span className="text-center">{columns.active}</span>
            <span />
          </div>
          <ul className="divide-y divide-border">
            {services.map((service) => (
              <li
                key={service.id}
                className="grid gap-4 px-5 py-4 sm:grid-cols-[1fr_7rem_6rem_8.5rem] sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-foreground">{service.name}</span>
                    {service.isDefault ? (
                      <span className="rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success">
                        {tags.default}
                      </span>
                    ) : null}
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-xs font-medium',
                        categoryTagClass[service.categoryId] ?? 'bg-primary/10 text-primary',
                      )}
                    >
                      {categoryLabels[service.categoryId]}
                    </span>
                  </div>
                  {service.description ? (
                    <p className="mt-1 text-sm text-muted">{service.description}</p>
                  ) : null}
                </div>
                <p className="font-semibold text-foreground sm:text-right">
                  {formatCurrency(service.price)}
                </p>
                <div className="flex sm:justify-center">
                  <MutationGate canMutate={canMutate}>
                    <Toggle
                      checked={service.active}
                      onChange={() => toggleActive(service)}
                      ariaLabel={`${service.name} active`}
                    />
                  </MutationGate>
                </div>
                <div className="flex items-center gap-2">
                  {canMutate ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingService(service)
                          setModalOpen(true)
                        }}
                        disabled={pending}
                        className="rounded-lg border border-primary/30 px-3 py-1.5 text-sm font-medium text-primary transition-colors hover:bg-accent-surface disabled:opacity-60"
                      >
                        {actions.edit}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingService(service)}
                        disabled={pending}
                        className="rounded-lg bg-danger/10 px-3 py-1.5 text-sm font-medium text-danger transition-colors hover:bg-danger/15 disabled:opacity-60"
                      >
                        {actions.delete}
                      </button>
                    </>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </article>

      <AddServiceModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditingService(null)
        }}
        onSave={saveService}
        editingService={editingService}
        categoryOptions={categoryOptions}
      />
    </>
  )
}
