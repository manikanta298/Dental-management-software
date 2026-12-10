'use client'

import { Loaded } from '@/apps/web/src/loader'
import { ClinicLocaleProvider } from '@/components/i18n/clinic-locale-provider'

/**
 * The setup wizard for a newly signed-up clinic, on its own page.
 *
 * It sits outside the (dashboard) group on purpose. That layout sends a clinic
 * that hasn't finished setup to /onboarding, so a wizard rendered through it
 * redirected to itself and showed a blank page (#117).
 *
 * The checks run in apps/api/src/routes/loaders/onboarding-layout.
 */
export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <Loaded<{ currency: string }> path="/api/loaders/onboarding-layout">
      {({ currency }) => (
        <ClinicLocaleProvider currency={currency}>{children}</ClinicLocaleProvider>
      )}
    </Loaded>
  )
}
