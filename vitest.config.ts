import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Files created by the Phase 1 audit remediation are held to 100% line/branch/function/
// statement coverage, per file (docs/2026-10-30-phase1-audit-remediation-plan.md §1). Legacy
// files that only gained a few lines (screens, mappers) are not gated whole — their changed
// lines are checked by `npm run test:diff-coverage` instead, which is why coverage is collected
// for all of src/.
const AUDIT_REMEDIATION_FILES = [
  // Stripe Connect (done before this plan)
  'src/lib/stripe-connect.ts',
  'src/pages/StripeCallback.tsx',
  // GAP-024 route error boundary
  'src/components/RouteError.tsx',
  'src/lib/route-error.ts',
  'src/content/app-errors.ts',
  // GAP-011 pending invites + assignment
  'src/features/invites/hooks/useResendTechnicianInvite.ts',
  'src/components/round-planner/PendingInviteResend.tsx',
  'src/features/rounds/lib/assign.ts',
  'src/features/rounds/lib/create-round.ts',
  // GAP-027 mark BACS / cheque paid
  'src/api/payments.api.ts',
  'src/features/payments/hooks/usePayments.ts',
  'src/features/payments/lib/mark-paid.ts',
  'src/components/property-detail/MarkPaymentPaidButton.tsx',
  // GAP-017 GoHighLevel connection
  'src/features/settings/hooks/useGhl.ts',
  'src/features/settings/components/GhlConnectionCard.tsx',
  // GAP-009 CSV import
  'src/lib/round-frequency.ts',
  // GAP-023 map date / week controls
  'src/features/maps/lib/stops.ts',
  'src/components/round-planner/RoundPlannerMapSection.tsx',
  // GAP-035 "Updated HH:mm"
  'src/features/today/lib/updated-at.ts',
  // GAP-022 pinned access / risk notes
  'src/components/property-detail/PinnedPropertyNotes.tsx',
  // GAP-029 complaints
  'src/features/complaints/lib/format.ts',
  // GAP-005 network failures
  'src/lib/network-error.ts',
  'src/lib/query-client.ts',
  'src/hooks/use-timeout-elapsed.ts',
  'src/components/FullScreenLoader.tsx',
  // Phase 2: VisitStatus.CANCELLED, paymentStatus NONE / UNPAID
  'src/lib/visit-status.ts',
  'src/features/customers/lib/payment-status.ts',
  // Phase 3: setup / settings
  'src/features/settings/hooks/useIntegrationReturn.ts',
  'src/features/settings/hooks/useKpiThresholds.ts',
  'src/features/settings/lib/business-rules.ts',
  'src/features/setup/lib/bulk-errors.ts',
  'src/components/settings/KpiThresholdsPanel.tsx',
  // Phase 3: shared billing / messaging / photo building blocks
  'src/content/shared-actions.ts',
  'src/components/messaging/ChannelPicker.tsx',
  'src/features/messaging/lib/messaging-errors.ts',
  'src/api/photos.api.ts',
  'src/features/photos/hooks/usePhotos.ts',
  'src/features/photos/lib/group.ts',
  'src/components/photos/PhotoGallery.tsx',
  // Phase 3: GAP-028 Invoices page, GAP-027 part 2 invoice mark-paid, GAP-014 bulk invoices
  'src/pages/Invoices.tsx',
  'src/content/invoices.ts',
  'src/components/invoices/InvoicesScreen.tsx',
  'src/components/invoices/MarkInvoicePaidModal.tsx',
  'src/components/invoices/SendInvoiceModal.tsx',
  'src/features/invoices/hooks/useInvoiceActions.ts',
  'src/features/invoices/hooks/useInvoiceLists.ts',
  'src/features/invoices/lib/list.ts',
  'src/features/invoices/lib/manual-method.ts',
  'src/components/todays-work/BulkInvoicesModal.tsx',
  'src/features/today/hooks/useBulkInvoices.ts',
  'src/features/today/lib/bulk-invoices.ts',
  // Phase 3: property detail (GAP-018/019/020/022/026/032)
  'src/api/customer-records.api.ts',
  'src/features/customer-records/hooks/useCustomerRecords.ts',
  'src/features/customer-records/lib/visits.ts',
  'src/features/properties/lib/frequency-move.ts',
  'src/features/properties/lib/notes.ts',
  'src/features/properties/lib/pause-outcome.ts',
  'src/components/property-detail/BadDebtControl.tsx',
  'src/components/property-detail/InvoiceSendPanel.tsx',
  'src/components/property-detail/PropertyPhotosTab.tsx',
  // Phase 3: round planner (GAP-012 split, on-hold)
  'src/features/rounds/hooks/useRoundSplit.ts',
  'src/features/rounds/lib/split.ts',
  'src/components/round-planner/RoundSplitCard.tsx',
  'src/components/round-planner/OnHoldChip.tsx',
  // Phase 3: technicians (GAP-025 incidents, GAP-030 availability / replace, GAP-019 photos)
  'src/api/technician-records.api.ts',
  'src/content/technician-records.ts',
  'src/features/technicians/hooks/useTechnicianRecords.ts',
  'src/features/technicians/lib/records.ts',
  'src/components/technicians/RecordIncidentModal.tsx',
  'src/components/technicians/ReplaceTechnicianModal.tsx',
  'src/components/technicians/TechnicianAvailabilityPanel.tsx',
  'src/components/technicians/TechnicianIncidentsPanel.tsx',
  'src/components/technicians/TechnicianPerformanceCard.tsx',
  'src/components/technicians/TechnicianPhotoGallery.tsx',
  // Phase 3: dashboard KPIs / alerts, complaints
  'src/features/dashboard/lib/kpi-alerts.ts',
  'src/features/dashboard/lib/technician-kpis.ts',
  'src/components/dashboard/KpiAlertsPanel.tsx',
  'src/components/complaints/RevisitBookedNotice.tsx',
  // Wave 1 (docs/GAP_ANALYSIS_AND_REMEDIATION_PLAN_2026-11-06.md, Phase 0 + 1C web items)
  // WEB-01 / WEB-04: 401 refresh-and-retry, session expiry, deep link after sign-in
  'src/api/client.ts',
  'src/lib/session-expiry.ts',
  // WEB-02 / WEB-13: ConfirmDialog and the shared dialog behaviour
  'src/components/ui/confirm-dialog.tsx',
  'src/components/ui/modal.tsx',
  'src/components/ui/side-panel.tsx',
  'src/hooks/use-dialog-a11y.ts',
  'src/components/technicians/TechnicianIncidentsPanel.tsx',
  // CHAT-01: start a conversation
  'src/components/chat/TechnicianChat.tsx',
  'src/features/chat/hooks/useTechnicianRounds.ts',
  // FLOW-02: result of assigning technicians
  'src/features/rounds/lib/assignment-result.ts',
  'src/components/round-planner/AssignmentResultSummary.tsx',
  // NOTIF-02 / NOTIF-06: admin notification centre
  'src/api/notifications.api.ts',
  'src/features/notifications/hooks/useNotifications.ts',
  'src/features/notifications/lib/notification-link.ts',
  'src/features/notifications/lib/format-time.ts',
  'src/components/app/NotificationCentre.tsx',
  // Wave 2A (docs/GAP_ANALYSIS_AND_REMEDIATION_PLAN_2026-11-06.md, web items)
  // ACT-01: send all draft invoices
  'src/api/invoice-bulk-send.api.ts',
  'src/components/invoices/BulkSendInvoicesModal.tsx',
  'src/features/invoices/hooks/useBulkSend.ts',
  'src/features/invoices/lib/bulk-send.ts',
  // ACT-02..04: carryover choice, dry-run preview and result
  'src/api/carryover.api.ts',
  'src/content/carryover.ts',
  'src/components/todays-work/CarryoverChoice.tsx',
  'src/components/todays-work/CarryoverPreview.tsx',
  'src/features/today/hooks/useCarryover.ts',
  'src/features/today/lib/carryover.ts',
  // ACT-10 / WEB-10 / WEB-19: map pins, grouping, accessible names, approximate-location notices
  'src/content/maps.ts',
  'src/components/maps/StopsMapCanvas.tsx',
  'src/components/maps/LocationNote.tsx',
  'src/components/round-planner/RoundPlannerMapView.tsx',
  'src/features/maps/lib/markers.ts',
  'src/features/maps/lib/gmaps.ts',
  'src/features/maps/hooks/useLocationWarning.ts',
  'src/lib/google-maps.ts',
  // GHL-10: invoice footer and payment terms
  'src/features/settings/lib/invoice-details.ts',
  // Deep links (?visitId= ?round= ?date=)
  // Reconcile with backend Waves 1, 2A, 2B-1 (docs/2026-11-06-reconcile-web.md)
  // ADMIN_ONLY, RATE_LIMITED / PAYLOAD_TOO_LARGE copy, support reference, Idempotency-Key
  'src/lib/api-error.ts',
  'src/lib/api-error-copy.ts',
  'src/lib/idempotency.ts',
  'src/content/api-errors.ts',
  'src/hooks/use-is-admin.ts',
  'src/components/settings/AdminOnlyNote.tsx',
  'src/features/settings/lib/admin-only.ts',
  // Wave 2B-2: email and branding, channel-aware messaging (docs/2026-11-06-wave2b2-web.md)
  'src/api/email-settings.api.ts',
  'src/content/email-settings.ts',
  'src/features/email/hooks/useEmailSettings.ts',
  'src/features/email/lib/colour.ts',
  'src/features/email/lib/errors.ts',
  'src/features/email/components/CopyButton.tsx',
  'src/features/email/components/DomainVerificationPanel.tsx',
  'src/features/email/components/BrandColourField.tsx',
  'src/features/email/components/LogoField.tsx',
  'src/features/email/components/EmailBrandingPanel.tsx',
  'src/features/messaging/lib/channels.ts',
  'src/features/messaging/hooks/useChannels.ts',
  'src/features/messages/lib/delivery-status.ts',
  'src/components/messages/DeliveryStatusChip.tsx',
  'src/lib/tel.ts',
  // Failed integration messages (outbox dead letters)
  'src/api/integrations.api.ts',
  'src/content/integrations.ts',
  'src/features/integrations/hooks/useOutbox.ts',
  'src/features/integrations/lib/format.ts',
  'src/features/integrations/components/FailedMessagesPanel.tsx',
  'src/content/deep-link.ts',
  'src/lib/deep-link.ts',
  'src/hooks/use-deep-link.ts',
  // Flo AI (docs/FLO_AI_PLAN_2026-11-10.md section 5.2): admin-only question screen with SSE streaming
  'src/api/flo.api.ts',
  'src/api/stream.ts',
  'src/content/flo.ts',
  'src/pages/FloAi.tsx',
  'src/lib/safe-storage.ts',
  'src/lib/nav-badge.ts',
  'src/features/flo/lib/sse.ts',
  'src/features/flo/lib/stream-reducer.ts',
  'src/features/flo/lib/blocks.ts',
  'src/features/flo/lib/format.ts',
  'src/features/flo/lib/links.ts',
  'src/features/flo/lib/errors.ts',
  'src/features/flo/lib/csv.ts',
  'src/features/flo/hooks/useFloChat.ts',
  'src/features/flo/hooks/useFloMode.ts',
  'src/features/flo/hooks/useFloStatus.ts',
  'src/features/flo/hooks/useFloConversations.ts',
  'src/components/flo/FloScreen.tsx',
  'src/components/flo/ModeSwitch.tsx',
  'src/components/flo/Composer.tsx',
  'src/components/flo/MessageList.tsx',
  'src/components/flo/UserBubble.tsx',
  'src/components/flo/AssistantMessage.tsx',
  'src/components/flo/CardsBlock.tsx',
  'src/components/flo/ChartBlock.tsx',
  'src/components/flo/BlockLink.tsx',
  'src/components/flo/MessageFeedback.tsx',
  'src/components/flo/TableBlock.tsx',
  'src/components/flo/InsightsBlock.tsx',
  'src/components/flo/Sentence.tsx',
  'src/components/flo/SourcesPill.tsx',
  'src/components/flo/FollowUps.tsx',
  'src/components/flo/SuggestionGrid.tsx',
  'src/components/flo/ConversationDrawer.tsx',
  'src/components/flo/UnverifiedNotice.tsx',
  'src/components/flo/DeclinedNotice.tsx',
  'src/components/flo/WorkingIndicator.tsx',
  // Business closures (2026-11-16): new whole files gated at 100% per file. Plan: roundflow-backend/docs/handoff/frontend/2026-11-16-business-closures-frontend-contract.md
  'src/api/closures.api.ts',
  'src/features/closures/hooks/useClosures.ts',
  'src/features/closures/lib/closure-days.ts',
  'src/features/closures/components/ClosuresPanel.tsx',
  'src/features/closures/components/ClosureForm.tsx',
  'src/features/closures/components/ApplyPreviewDialog.tsx',
  'src/features/closures/components/ClosureWarning.tsx',
  'src/content/closures.ts',
  // Onboarding guide: first-run app tour
  'src/content/onboarding-guide.ts',
  'src/lib/onboarding-tour.ts',
  'src/components/app/OnboardingGuide.tsx',
  'src/components/app/ReplayTourButton.tsx',
  // Owner email transfer (2026-12-03): new whole files gated at 100% per file.
  'src/api/owner-transfer.api.ts',
  'src/lib/pending-transfer.ts',
  'src/content/owner-transfer.ts',
  'src/features/settings/hooks/useOwnerTransfer.ts',
  'src/components/settings/AccountTransferPanel.tsx',
  'src/pages/AcceptTransfer.tsx',
]

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    // Long user-event flows (typing whole forms) exceed 5 s when every worker runs at once.
    testTimeout: 15_000,
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'html', 'lcov'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/api/types.gen.ts', 'src/**/*.d.ts', 'src/main.tsx'],
      thresholds: Object.fromEntries(
        AUDIT_REMEDIATION_FILES.map((file) => [file, { 100: true, perFile: true }]),
      ),
    },
  },
})
