/** One stop of the first-run app tour. `navId` is the sidebar item it points at (`appShellContent.sidebar.nav`). */
export interface TourStep {
  navId: string
  title: string
  body: string
}

/** The first-run tour of the app, and the Settings button that replays it. */
export const onboardingGuideContent = {
  title: 'Quick tour',
  progress: 'Step {step} of {total}',
  /** Added when the sidebar is folded away (phones), instead of a highlight. */
  menuHint: 'Find it in the menu at the top right.',
  replay: 'Take the app tour',
  actions: { skip: 'Skip tour', back: 'Back', next: 'Next', done: 'Done' },
  steps: [
    {
      navId: 'dashboard',
      title: 'Dashboard',
      body: 'Today’s jobs, open complaints, unpaid cleans and this month’s revenue. It refreshes every minute.',
    },
    {
      navId: 'round-planner',
      title: 'Round Planner',
      body: 'See upcoming visits as a calendar, map or list. New visits start without a technician, so assign one before the round day.',
    },
    {
      navId: 'todays-work',
      title: 'Today’s Work',
      body: 'Follow today’s rounds job by job and reassign technicians. Use Close Day when the work is finished.',
    },
    {
      navId: 'customers',
      title: 'Customers',
      body: 'Every customer and their properties. Click a row to open the full property record.',
    },
    {
      navId: 'invoices',
      title: 'Invoices',
      body: 'Every invoice and payment. Send an invoice or mark it as paid here.',
    },
    {
      navId: 'settings',
      title: 'Settings',
      body: 'Change your business details, service areas, services and messages. You can replay this tour from here too.',
    },
  ] satisfies TourStep[],
}
