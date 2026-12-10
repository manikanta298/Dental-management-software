'use client'

import { Loaded, useDocumentTitle } from '@/apps/web/src/loader'
import { PortalShell } from '@/components/portal/portal-shell'
import { ClinicLocaleProvider } from '@/components/i18n/clinic-locale-provider'

interface PortalLayoutData {
  currency: string
  patient: { name: string; patientId: string; phone: string }
  hospital: { name: string; logo: string | null; slug: string }
}

// The patient-session checks run in apps/api/src/routes/loaders/portal-layout.
export default function PortalLayout({ children }: { children: React.ReactNode }) {
  useDocumentTitle('Patient Portal')
  return (
    <Loaded<PortalLayoutData> path="/api/loaders/portal-layout">
      {({ currency, patient, hospital }) => (
        <ClinicLocaleProvider currency={currency}>
          <PortalShell patient={patient} hospital={hospital}>
            {children}
          </PortalShell>
        </ClinicLocaleProvider>
      )}
    </Loaded>
  )
}
