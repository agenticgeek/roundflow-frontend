import { useEffect, type ReactNode } from 'react'
import { useBusinessProfile } from '@/features/settings/hooks/useSettings'
import { setTenantTimeZone } from '@/lib/timezone'
import type { AppNavItem, AppQuickActionId } from '@/content/app-shell'
import { appShellContent } from '@/content/app-shell'
import type { AppQuickActions } from '@/hooks/use-app-quick-actions'
import { AddOneOffJobModal } from '@/components/dashboard/AddOneOffJobModal'
import { BulkMessageModal } from '@/components/dashboard/BulkMessageModal'
import { CreateRoundModal } from '@/components/round-planner/CreateRoundModal'
import { AddPropertyModal } from '@/components/properties/AddPropertyModal'
import { AppMobileHeader, AppMobileNav, AppSidebar } from '@/components/app/AppSidebar'
import { OnboardingGuide } from '@/components/app/OnboardingGuide'
import { useAppSidebar } from '@/hooks/use-app-sidebar'
import { useAppBootstrap } from '@/providers/AppBootstrapProvider'
import { cn } from '@/lib/utils'

interface AppShellProps {
  children: ReactNode
  quickActions: AppQuickActions
  onSignOut?: () => void
  signingOut?: boolean
  /** Wider main column for data-dense modules (e.g. Round Planner). */
  mainMaxWidthClass?: string
  /** The page fits the window and manages its own scrolling (e.g. a chat): the main area itself never scrolls. */
  fillHeight?: boolean
  /** Pre-select a round in the Add One-off Job modal (e.g. the round open in the planner). */
  oneOffJobDefaultRoundId?: string | null
}

/** App shell — fixed sidebar, scrollable main, shared quick-action modals. */
export function AppShell({
  children,
  quickActions,
  onSignOut,
  signingOut,
  mainMaxWidthClass = 'max-w-6xl',
  fillHeight = false,
  oneOffJobDefaultRoundId = null,
}: AppShellProps) {
  const { sidebar } = appShellContent
  const sidebarState = useAppSidebar()
  const { isTechnician, role } = useAppBootstrap()
  const timezone = useBusinessProfile(!isTechnician).data?.timezone
  useEffect(() => setTenantTimeZone(timezone), [timezone])

  function handleQuickAction(actionId: AppQuickActionId) {
    quickActions.handleQuickAction(actionId)
  }

  // Dashboard and Emergencies endpoints are ADMIN/MANAGER only — hide their nav items for technicians.
  // Admin-only items (Flo AI) are hidden for everyone else.
  const visibleNav = (sidebar.nav as readonly AppNavItem[]).filter((item) => !item.adminOnly || role === 'ADMIN')
  const navItems = isTechnician
    ? visibleNav.filter((item) => item.id !== 'dashboard' && item.id !== 'emergencies')
    : visibleNav

  const sidebarNavProps = {
    navItems,
    quickActionsTitle: sidebar.quickActionsTitle,
    quickActions: sidebar.quickActions,
    onQuickAction: handleQuickAction,
    onSignOut,
    signingOut,
  }

  return (
    <div className="flex h-svh overflow-hidden bg-surface">
      <AppSidebar
        {...sidebarNavProps}
        collapsed={sidebarState.collapsed}
        onToggleCollapse={sidebarState.toggleCollapsed}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <AppMobileHeader onOpenMenu={sidebarState.openMobile} />

        <main className={cn('min-h-0 flex-1', fillHeight ? 'overflow-hidden' : 'overflow-y-auto')}>
          <div
            className={cn(
              'mx-auto animate-fade-in px-4 sm:px-6 lg:px-8',
              fillHeight ? 'h-full py-4' : 'py-6',
              mainMaxWidthClass,
            )}
          >
            {children}
          </div>
        </main>
      </div>

      <AppMobileNav
        {...sidebarNavProps}
        open={sidebarState.mobileOpen}
        onClose={sidebarState.closeMobile}
      />

      <BulkMessageModal
        open={quickActions.bulkMessageModalOpen}
        onClose={quickActions.closeBulkMessageModal}
      />

      <CreateRoundModal
        open={quickActions.addRoundModalOpen}
        onClose={quickActions.closeAddRoundModal}
      />

      <AddPropertyModal
        open={quickActions.addPropertyModalOpen}
        onClose={quickActions.closeAddPropertyModal}
      />

      <AddOneOffJobModal
        open={quickActions.addOneOffJobModalOpen}
        onClose={quickActions.closeAddOneOffJobModal}
        defaultRoundId={oneOffJobDefaultRoundId}
      />

      <OnboardingGuide />
    </div>
  )
}
