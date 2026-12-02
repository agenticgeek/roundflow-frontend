import { useEffect, useId, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { Modal, ModalButton } from '@/components/ui/modal'
import { ROUTES } from '@/config/routes'
import { onboardingGuideContent } from '@/content/onboarding-guide'
import { usePreferences, useUpdatePreferences } from '@/features/auth/hooks/usePreferences'
import { isTourSeenLocally, markTourSeenLocally, TOUR_SEEN_PREFERENCE } from '@/lib/onboarding-tour'
import { fillCopy } from '@/lib/utils'
import { useAppBootstrap } from '@/providers/AppBootstrapProvider'
import { useUiStore } from '@/stores/ui.store'

/**
 * First-run tour for admins and managers, once setup is finished. It opens by itself on the
 * Dashboard only, and only when the API says this user hasn't seen it: if the preferences can't be
 * loaded it stays closed and tries again next time. Settings can replay it (`ReplayTourButton`).
 */
export function OnboardingGuide() {
  const { me, canMutate, ready, setupCompleted } = useAppBootstrap()
  const open = useUiStore((state) => state.tourOpen)
  const setTourOpen = useUiStore((state) => state.setTourOpen)
  const updatePreferences = useUpdatePreferences()
  const onDashboard = useLocation().pathname === ROUTES.dashboard

  const allowed = ready && canMutate && setupCompleted
  const mayStart = allowed && onDashboard && !isTourSeenLocally(me?.id)
  const preferences = usePreferences(mayStart)
  const due = mayStart && preferences.isSuccess && preferences.data.preferences[TOUR_SEEN_PREFERENCE] !== true

  useEffect(() => {
    // Never on top of another dialog: it waits for the next visit to the Dashboard.
    if (due && !document.querySelector('[role="dialog"], [role="alertdialog"]')) setTourOpen(true)
  }, [due, setTourOpen])

  // Leaving the page (e.g. the browser's Back button) closes it.
  useEffect(() => () => setTourOpen(false), [setTourOpen])

  function close() {
    markTourSeenLocally(me?.id)
    updatePreferences.mutate({ [TOUR_SEEN_PREFERENCE]: true })
    setTourOpen(false)
  }

  return open && allowed ? <TourDialog onClose={close} /> : null
}

/** The step's sidebar item: its box, `hidden` when the sidebar is folded away, or null when there is no such item. */
function useNavItemBox(navId: string): DOMRect | 'hidden' | null {
  const [box, setBox] = useState<DOMRect | 'hidden' | null>(null)

  useLayoutEffect(() => {
    function measure() {
      const item = document.querySelector(`[data-nav-id="${navId}"]`)
      item?.scrollIntoView({ block: 'nearest' })
      const rect = item?.getBoundingClientRect()
      setBox(rect && rect.width === 0 ? 'hidden' : (rect ?? null))
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [navId])

  return box
}

function TourDialog({ onClose }: { onClose: () => void }) {
  const { title, progress, menuHint, actions, steps } = onboardingGuideContent
  const [index, setIndex] = useState(0)
  const nextId = useId()
  const step = steps[index]
  const isLast = index === steps.length - 1
  const box = useNavItemBox(step.navId)

  function goBack() {
    setIndex(index - 1)
    // Back disappears on the first step: keep the keyboard focus in the dialog.
    if (index === 1) document.getElementById(nextId)?.focus()
  }

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={title}
        size="compact"
        maxWidthClass="max-w-md"
        footer={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {isLast ? null : (
              <ModalButton compact className="mr-auto" onClick={onClose}>
                {actions.skip}
              </ModalButton>
            )}
            {index > 0 ? (
              <ModalButton compact onClick={goBack}>
                {actions.back}
              </ModalButton>
            ) : null}
            <ModalButton
              id={nextId}
              data-autofocus
              compact
              variant="primary"
              onClick={isLast ? onClose : () => setIndex(index + 1)}
            >
              {isLast ? actions.done : actions.next}
            </ModalButton>
          </div>
        }
      >
        {/* Focus stays on Next, so each new step is announced from here. */}
        <div aria-live="polite" aria-atomic="true">
          <p className="text-xs text-muted">{fillCopy(progress, { step: index + 1, total: steps.length })}</p>
          <h3 className="mt-1 text-base font-semibold text-foreground">{step.title}</h3>
          <p className="mt-1 text-sm text-foreground">
            {box === 'hidden' ? `${step.body} ${menuHint}` : step.body}
          </p>
        </div>
      </Modal>
      {box && box !== 'hidden'
        ? createPortal(
            // Brightens the sidebar item back up through the modal's dark overlay.
            <div
              aria-hidden="true"
              data-testid="tour-highlight"
              style={{ top: box.top, left: box.left, width: box.width, height: box.height }}
              className="pointer-events-none fixed z-[60] rounded-lg ring-2 ring-primary backdrop-brightness-200"
            />,
            document.body,
          )
        : null}
    </>
  )
}
