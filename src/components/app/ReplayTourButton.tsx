import { onboardingGuideContent } from '@/content/onboarding-guide'
import { useAppBootstrap } from '@/providers/AppBootstrapProvider'
import { useUiStore } from '@/stores/ui.store'

/** Opens the app tour again (`OnboardingGuide`, in `AppShell`). Hidden from anyone who can't have the tour. */
export function ReplayTourButton() {
  const { canMutate, setupCompleted } = useAppBootstrap()
  const setTourOpen = useUiStore((state) => state.setTourOpen)
  if (!canMutate || !setupCompleted) return null

  return (
    <button
      type="button"
      onClick={() => setTourOpen(true)}
      className="mt-2 text-sm font-semibold text-primary hover:underline"
    >
      {onboardingGuideContent.replay}
    </button>
  )
}
