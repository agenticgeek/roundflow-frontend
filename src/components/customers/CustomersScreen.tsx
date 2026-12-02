import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { CustomerPaymentStatus, CustomerPropertyRecord, CustomerStatus } from '@/content/customers'
import { customersContent } from '@/content/customers'
import { propertyDetailPath } from '@/config/routes'
import { DashboardIcon } from '@/components/dashboard/DashboardIcon'
import { PanelCard } from '@/components/dashboard/DashboardControls'
import { dashboardCtaClass, dashboardHoverCardClass } from '@/components/dashboard/dashboard-styles'
import { Input, MultiSelect, Select } from '@/components/ui'
import { AddPropertyToCustomerModal } from '@/components/property-detail/AddPropertyToCustomerModal'
import { AddCustomerModal } from '@/components/customers/AddCustomerModal'
import { recordModalsContent } from '@/content/record-modals'
import { AssignToRoundModal } from '@/components/customers/AssignToRoundModal'
import { CustomersScreenSkeleton } from '@/components/customers/CustomersSkeletons'
import { ImportPropertiesPanel } from '@/components/setup-wizard/ImportPropertiesPanel'
import { setupWizardContent } from '@/content/setup-wizard'
import type { PropertyDraft } from '@/types/setup-wizard'
import type { CustomerListParams, PropertyCreateInput, PropertyGroup } from '@/api/types'
import { LoadingOverlay } from '@/components/ui/loading-overlay'
import { Pager } from '@/components/ui/pager'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { CUSTOMERS_PAGE_SIZE, useCustomers } from '@/features/customers/hooks/useCustomers'
import { customerListRowToRecord, formatMoney } from '@/features/customers/lib/mappers'
import { useCreateProperty } from '@/features/properties/hooks/useProperties'
import { useRounds } from '@/features/rounds/hooks/useRounds'
import { useServiceAreas, useServices } from '@/features/settings/hooks/useSettings'
import { settingsServiceAreasToRows } from '@/features/settings/lib/mappers'
import { useAppBootstrap } from '@/providers/AppBootstrapProvider'
import { roundFrequencyMap } from '@/lib/round-frequency'
import { cn } from '@/lib/utils'

const statusClass: Record<CustomerStatus, string> = {
  active: 'bg-success/10 text-success',
  hold: 'bg-danger/10 text-danger',
  cancelled: 'bg-muted/20 text-muted',
}

const paymentStatusClass: Record<CustomerPaymentStatus, string> = {
  paid: 'bg-success/10 text-success',
  hold: 'bg-danger/10 text-danger',
  unpaid: 'bg-warning-surface text-warning',
  overdue: 'bg-danger/10 text-danger',
  failed: 'bg-danger/10 text-danger',
  pending: 'bg-warning-surface text-warning',
  none: 'bg-muted/15 text-muted',
}

const metricClass: Record<'default' | 'success' | 'danger' | 'warning', string> = {
  default: 'border-border bg-card text-foreground',
  success: 'border-success/20 bg-success/10 text-success',
  danger: 'border-danger/20 bg-danger/10 text-danger',
  warning: 'border-warning-border bg-warning-surface text-warning-foreground',
}

const defaultStatusFilters = customersContent.filters.status.options.map((option) => option.value)

/** Status filters the API can apply itself (GET /customers?status=). */
const SERVER_STATUS: Partial<Record<string, CustomerListParams['status']>> = {
  active: 'ACTIVE',
  hold: 'HOLD',
  cancelled: 'CANCELLED',
}

/**
 * The single status to send to the server, when exactly one server-supported status is
 * picked. Anything else (several statuses, "Payment Overdue") is filtered on the page.
 */
function serverStatusFor(selectedStatuses: string[]): CustomerListParams['status'] {
  if (selectedStatuses.length !== 1) return undefined
  return SERVER_STATUS[selectedStatuses[0]!]
}

function matchesStatusFilter(record: CustomerPropertyRecord, selectedStatuses: string[]) {
  if (selectedStatuses.length === 0 || selectedStatuses.length === defaultStatusFilters.length) {
    return true
  }

  return selectedStatuses.some((statusId) => {
    switch (statusId) {
      case 'active':
        return record.status === 'active' && !record.amountDue
      case 'hold':
        return record.status === 'hold'
      case 'payment-overdue':
        return Boolean(record.amountDue)
      case 'cancelled':
        return record.status === 'cancelled'
      default:
        return false
    }
  })
}

/** Customers & Properties module — searchable property records and assignment prompts. */
export function CustomersScreen() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [roundId, setRoundId] = useState('all')
  const [propertyGroup, setPropertyGroup] = useState<PropertyGroup | 'all'>('all')
  const [statusIds, setStatusIds] = useState<string[]>(() => [...defaultStatusFilters])
  const [assignRecordId, setAssignRecordId] = useState<string | null>(null)
  const [showImport, setShowImport] = useState(false)
  const [addCustomerOpen, setAddCustomerOpen] = useState(false)
  const [addPropertyFor, setAddPropertyFor] = useState<{ id: string; name: string } | null>(null)

  const { canMutate } = useAppBootstrap()
  const createProperty = useCreateProperty()
  const roundsQuery = useRounds('ACTIVE')
  const serviceAreasQuery = useServiceAreas(showImport)
  // Only the Import panel needs services — don't load them alongside the list.
  const servicesQuery = useServices(showImport)
  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const serverStatus = serverStatusFor(statusIds)
  const apiRoundId = roundId !== 'all' && roundId !== 'not-assigned' ? roundId : undefined

  // Paging restarts at 1 whenever the search or a filter changes.
  const filterKey = `${debouncedSearch}|${roundId}|${propertyGroup}|${statusIds.join(',')}`
  const [pageState, setPageState] = useState({ key: filterKey, page: 1 })
  const page = pageState.key === filterKey ? pageState.page : 1

  const listParams = useMemo<CustomerListParams>(
    () => ({
      search: debouncedSearch || undefined,
      roundId: apiRoundId,
      status: serverStatus,
      propertyGroup: propertyGroup === 'all' ? undefined : propertyGroup,
      page,
      pageSize: CUSTOMERS_PAGE_SIZE,
    }),
    [apiRoundId, debouncedSearch, page, propertyGroup, serverStatus],
  )
  const customersQuery = useCustomers(listParams)
  const pagination = customersQuery.data?.pagination

  const records = useMemo(
    () => (customersQuery.data?.customers ?? []).map(customerListRowToRecord),
    [customersQuery.data?.customers],
  )

  const assignRecord = useMemo(
    () => records.find((record) => record.id === assignRecordId) ?? null,
    [assignRecordId, records],
  )

  const filteredRecords = useMemo(() => {
    return records.filter((record) => {
      if (roundId === 'not-assigned' && !record.needsAssignment) return false
      return matchesStatusFilter(record, statusIds)
    })
  }, [records, roundId, statusIds])

  const summary = customersQuery.data?.summary
  const metrics = [
    {
      id: 'total',
      label: 'Total Customers',
      value: String(summary?.totalCustomers ?? '—'),
      tone: 'default' as const,
    },
    {
      id: 'active',
      label: 'Active',
      value: String(summary?.active ?? '—'),
      tone: 'success' as const,
    },
    {
      id: 'payment-holds',
      label: 'Payment Holds',
      value: String(summary?.paymentHolds ?? '—'),
      tone: 'danger' as const,
    },
    {
      id: 'amount-due',
      label: 'Amount Due',
      value:
        summary?.amountDue === undefined ? '—' : (formatMoney(summary.amountDue) ?? '£0'),
      tone: 'warning' as const,
    },
  ]

  const roundOptions = useMemo(() => {
    const rounds = (roundsQuery.data ?? []).map((round) => ({
      value: round.id,
      label: round.name,
    }))
    return [
      { value: 'all', label: 'All' },
      ...rounds,
      { value: 'not-assigned', label: 'Not Assigned' },
    ]
  }, [roundsQuery.data])

  // Import reuses the setup wizard's CSV/Excel panel. It collects a round, a
  // service area, and a default price per batch; serviceAreaId (required on
  // create) comes from the chosen service area dropdown.
  const importRoundOptions = useMemo(
    () => (roundsQuery.data ?? []).map((round) => ({ value: round.id, label: round.name })),
    [roundsQuery.data],
  )
  const importServiceAreaOptions = useMemo(
    () =>
      settingsServiceAreasToRows(serviceAreasQuery.data).map((area) => ({
        value: area.id,
        label: area.name,
      })),
    [serviceAreasQuery.data],
  )
  const importServiceOptions = useMemo(
    () =>
      (servicesQuery.data ?? [])
        .filter((service): service is typeof service & { id: string; name: string } =>
          Boolean(service.id && service.name && service.active !== false),
        )
        .map((service) => ({ value: service.id, label: service.name })),
    [servicesQuery.data],
  )
  const importServicePrices = useMemo(
    () =>
      Object.fromEntries(
        (servicesQuery.data ?? [])
          .filter((service) => service.id && service.defaultPrice != null)
          .map((service) => [service.id as string, Number.parseFloat(String(service.defaultPrice))])
          .filter(([, price]) => Number.isFinite(price as number)),
      ) as Record<string, number>,
    [servicesQuery.data],
  )

  async function handleImportSave(draft: PropertyDraft) {
    const round = (roundsQuery.data ?? []).find((item) => item.id === draft.round)
    if (!round) {
      throw new Error('Pick a round to import into.')
    }
    if (!draft.serviceArea) {
      throw new Error('Pick a service area to import into.')
    }
    const price = Number(String(draft.pricePerVisit).replace(/[^0-9.]/g, '')) || 0
    const input: PropertyCreateInput = {
      customerName: draft.customerName.trim(),
      addressLine: draft.fullAddress.trim(),
      postcode: draft.postcode.trim(),
      price,
      phone: draft.phone.trim() || undefined,
      landline: draft.landline.trim() || undefined,
      email: draft.email.trim() || undefined,
      serviceAreaId: draft.serviceArea,
      serviceId: draft.serviceIds[0] ?? (draft.serviceId || undefined),
      serviceIds: draft.serviceIds.length > 0 ? draft.serviceIds : undefined,
      roundId: round.id,
    }
    await createProperty.mutateAsync(input)
  }

  if (customersQuery.isPending) {
    return <CustomersScreenSkeleton />
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {customersContent.header.title}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {customersQuery.isError
              ? 'Could not load customers.'
              : pagination
                ? `${pagination.total} customer${pagination.total === 1 ? '' : 's'}`
                : `Showing ${filteredRecords.length} customer${filteredRecords.length === 1 ? '' : 's'}`}
          </p>
        </div>
        {canMutate ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setAddCustomerOpen(true)}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
            >
              <span aria-hidden="true">+</span>
              {recordModalsContent.addCustomer.button}
            </button>
            {!showImport ? (
              <button
                type="button"
                onClick={() => setShowImport(true)}
                className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-surface"
              >
                <DashboardIcon name="upload" className="h-4 w-4" />
                {setupWizardContent.addProperty.importCsv.openButton}
              </button>
            ) : null}
          </div>
        ) : null}
      </header>

      {showImport ? (
        <ImportPropertiesPanel
          roundOptions={importRoundOptions}
          serviceAreaOptions={importServiceAreaOptions}
          serviceOptions={importServiceOptions}
          servicePrices={importServicePrices}
          draftDefaults={setupWizardContent.addProperty.draftDefaults}
          roundFrequencies={roundFrequencyMap(roundsQuery.data)}
          onSaveProperty={handleImportSave}
          onClose={() => setShowImport(false)}
        />
      ) : null}

      <PanelCard interactive={false} className="border-primary/15 bg-accent-surface/50 px-5 py-4">
        <p className="text-sm text-foreground">
          <span className="font-semibold text-primary">How to use:</span>{' '}
          {customersContent.howToUse.replace('How to use: ', '')}
        </p>
      </PanelCard>

      <div className="relative">
        <DashboardIcon
          name="search"
          className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted"
        />
        <Input
          aria-label={customersContent.search.label}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={customersContent.search.placeholder}
          className="bg-card pl-11"
        />
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {metrics.map((metric) => (
            <PanelCard
              key={metric.id}
              interactive={false}
              className={cn('min-w-[8rem] px-4 py-3', metricClass[metric.tone])}
            >
              <p className="text-sm text-muted">{metric.label}</p>
              <p className="mt-2 text-2xl font-semibold">{metric.value}</p>
            </PanelCard>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Select
            inputSize="sm"
            aria-label={customersContent.filters.round.label}
            value={roundId}
            onChange={(event) => setRoundId(event.target.value)}
            options={roundOptions}
            className="min-w-36 border-accent/25 bg-accent-surface shadow-none"
          />
          <Select
            inputSize="sm"
            aria-label={customersContent.filters.propertyGroup.label}
            value={propertyGroup}
            onChange={(event) => setPropertyGroup(event.target.value as PropertyGroup | 'all')}
            options={[...customersContent.filters.propertyGroup.options]}
            className="min-w-36 border-accent/25 bg-accent-surface shadow-none"
          />
          <MultiSelect
            inputSize="sm"
            aria-label={customersContent.filters.status.label}
            label={customersContent.filters.status.label}
            allLabel={customersContent.filters.status.allLabel}
            value={statusIds}
            onChange={setStatusIds}
            options={[...customersContent.filters.status.options]}
            className="min-w-36 border-accent/25 bg-accent-surface shadow-none"
          />
        </div>
      </div>

      {/* First load shows the skeleton; paging and filtering keep the old page faded under a loader. */}
      <LoadingOverlay
        loading={customersQuery.isFetching && !customersQuery.isPending}
        label="Loading customers…"
      >
        <section className="space-y-3">
          {customersQuery.isError ? (
            <PanelCard interactive={false} className="py-10 text-center text-sm text-muted">
              <p>Could not load customers.</p>
              <button
                type="button"
                className={cn(dashboardCtaClass, 'mt-3')}
                onClick={() => void customersQuery.refetch()}
              >
                Retry
              </button>
            </PanelCard>
          ) : filteredRecords.length === 0 ? (
            <PanelCard interactive={false} className="py-10 text-center text-sm text-muted">
              {customersContent.emptyLabel}
            </PanelCard>
          ) : (
            filteredRecords.map((record) => (
              <CustomerRecordCard
                key={record.id}
                record={record}
                onOpen={() =>
                  navigate(propertyDetailPath(record.propertyId), {
                    state: { from: 'customers', customerId: record.id },
                  })
                }
                onAssign={() => setAssignRecordId(record.id)}
                onAddProperty={() => setAddPropertyFor({ id: record.id, name: record.customer })}
              />
            ))
          )}
          {!customersQuery.isError && pagination && pagination.totalPages > 1 ? (
            <Pager
              pagination={pagination}
              loading={customersQuery.isFetching}
              onPage={(next) => {
                setPageState({ key: filterKey, page: next })
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            />
          ) : null}
        </section>
      </LoadingOverlay>

      <AddPropertyToCustomerModal
        open={addPropertyFor !== null}
        customerId={addPropertyFor?.id ?? ''}
        customerName={addPropertyFor?.name ?? ''}
        onClose={() => setAddPropertyFor(null)}
      />
      <AddCustomerModal open={addCustomerOpen} onClose={() => setAddCustomerOpen(false)} />
      <AssignToRoundModal
        open={assignRecord !== null}
        record={assignRecord}
        onClose={() => setAssignRecordId(null)}
      />
    </div>
  )
}

function CustomerRecordCard({
  record,
  onOpen,
  onAssign,
  onAddProperty,
}: {
  record: CustomerPropertyRecord
  onOpen: () => void
  onAssign: () => void
  onAddProperty: () => void
}) {
  const { recordLabels, statusLabels, assignment } = customersContent

  return (
    <PanelCard
      interactive={false}
      className={cn('bg-card px-4 py-4 sm:px-5', dashboardHoverCardClass)}
    >
      <button
        type="button"
        onClick={record.hasNoProperty ? onAddProperty : onOpen}
        className="flex w-full items-start justify-between gap-4 text-left transition-transform active:scale-[0.99]"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-foreground">{record.customer}</h2>
            <span
              className={cn(
                'rounded-md px-2 py-0.5 text-[11px] font-semibold',
                statusClass[record.status],
              )}
            >
              {statusLabels[record.status]}
            </span>
            {record.amountDue ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-danger">
                <DashboardIcon name="alert" className="h-3.5 w-3.5" />
                {record.amountDue}
              </span>
            ) : null}
          </div>
          <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-muted">
            <DashboardIcon name="map-pin" className="h-4 w-4" />
            {record.hasNoProperty ? customersContent.noProperty.title : record.address}
          </p>
        </div>

        <DashboardIcon name="chevron-right" className="mt-1 h-5 w-5 shrink-0 text-muted" />
      </button>

      {record.hasNoProperty ? (
        <div className="mt-4 flex flex-col gap-3 rounded-xl border border-primary/30 bg-accent-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-foreground">{customersContent.noProperty.description}</p>
          <button type="button" className={cn(dashboardCtaClass, 'shrink-0')} onClick={onAddProperty}>
            {customersContent.noProperty.action}
          </button>
        </div>
      ) : null}

      <dl className={cn('mt-3 flex-wrap gap-x-5 gap-y-2 text-xs', record.hasNoProperty ? 'hidden' : 'flex')}>
        <MetaItem label={recordLabels.round} value={record.round} />
        <MetaItem label={recordLabels.frequency} value={record.frequency} />
        <MetaItem label={recordLabels.price} value={record.price} />
        <MetaItem label={recordLabels.technician} value={record.technician} />
        <MetaItem label={recordLabels.nextDue} value={record.nextDue} />
        <div className="flex items-center gap-1.5">
          <dt className="font-semibold text-foreground">{recordLabels.paymentStatus}:</dt>
          <dd>
            <span
              className={cn(
                'rounded px-1.5 py-0.5 text-[11px] font-semibold',
                paymentStatusClass[record.paymentStatus],
              )}
            >
              {customersContent.paymentStatusLabels[record.paymentStatus]}
            </span>
          </dd>
        </div>
      </dl>

      {record.needsAssignment ? (
        <div className="mt-4 flex flex-col gap-3 rounded-xl border border-primary/30 bg-accent-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-3">
            <DashboardIcon name="info" className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div>
              <p className="text-sm font-semibold text-foreground">{assignment.title}</p>
              <p className="mt-0.5 text-xs text-muted">{assignment.description}</p>
            </div>
          </div>
          <button
            type="button"
            className={cn(dashboardCtaClass, 'shrink-0')}
            onClick={(event) => {
              event.stopPropagation()
              onAssign()
            }}
          >
            {assignment.action}
          </button>
        </div>
      ) : null}
    </PanelCard>
  )
}

function MetaItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <dt className="font-semibold text-foreground">{label}:</dt>
      <dd className="text-muted">{value}</dd>
    </div>
  )
}
