'use client'

import { useTranslations } from 'next-intl'

import { LanguagePreferenceCard } from '@/components/i18n/language-preference-card'
import { locales } from '@/lib/i18n/config'
import { Loaded, useDocumentTitle } from '@/apps/web/src/loader'

interface PortalProfileData {
  locale: string | null
  hospitalLocale: string | null
  currency: string
}

// The patient-session and database reads run in apps/api/src/routes/loaders/portal-profile.
export default function PortalProfilePage() {
  const t = useTranslations('portal.profile')
  useDocumentTitle(t('title'))

  return (
    <Loaded<PortalProfileData> path="/api/loaders/portal-profile">
      {(patient) => (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold">{t('title')}</h1>
            <p className="text-muted-foreground">{t('subtitle')}</p>
          </div>

          <LanguagePreferenceCard
            locale={patient.locale}
            hospitalLocale={patient.hospitalLocale}
            currency={patient.currency}
            supportedLocales={locales}
            endpoint="/api/patient-portal/profile"
            description={t('description')}
          />
        </div>
      )}
    </Loaded>
  )
}
