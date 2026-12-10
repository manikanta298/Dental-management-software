'use client'

import { Loaded } from '@/apps/web/src/loader'
import { DashboardShell } from '@/components/layout/dashboard-shell'
import { ClinicLocaleProvider } from '@/components/i18n/clinic-locale-provider'

interface DashboardLayoutData {
  currency: string
  user: { name: string; email: string; role: string }
  hospital: { name: string; plan: string; logo: string | null } | null
}

// The session, password-change and onboarding checks run in
// apps/api/src/routes/loaders/dashboard-layout (the former server code).
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Loaded<DashboardLayoutData> path="/api/loaders/dashboard-layout">
      {({ currency, user, hospital }) => (
        <ClinicLocaleProvider currency={currency}>
          <DashboardShell user={user} hospital={hospital ?? undefined}>
            {children}
          </DashboardShell>
        </ClinicLocaleProvider>
      )}
    </Loaded>
  )
}
