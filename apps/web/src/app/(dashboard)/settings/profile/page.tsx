'use client'

import { useTranslations } from 'next-intl'

import { PasswordCard } from '@/components/auth/password-card'
import { LanguagePreferenceCard } from '@/components/i18n/language-preference-card'
import { locales } from '@/lib/i18n/config'
import type { PasswordPolicy } from '@/lib/password-policy'
import { Loaded, useDocumentTitle } from '@/apps/web/src/loader'

interface ProfileData {
  name: string
  email: string
  locale: string | null
  hospitalLocale: string | null
  currency: string
  policy: PasswordPolicy
}

// The session and database reads run in apps/api/src/routes/loaders/settings-profile.
export default function ProfileSettingsPage() {
  const t = useTranslations('settings.profile')
  useDocumentTitle(t('title'))

  return (
    <Loaded<ProfileData> path="/api/loaders/settings-profile">
      {(user) => (
        <div className="space-y-6 p-6">
          <div>
            <h1 className="text-2xl font-bold">{t('title')}</h1>
            <p className="text-muted-foreground">
              {t('subtitle', { name: user.name, email: user.email })}
            </p>
          </div>

          <LanguagePreferenceCard
            locale={user.locale}
            hospitalLocale={user.hospitalLocale}
            currency={user.currency}
            supportedLocales={locales}
            endpoint="/api/settings/profile"
          />

          <PasswordCard policy={user.policy} />
        </div>
      )}
    </Loaded>
  )
}
