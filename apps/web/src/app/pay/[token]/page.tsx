'use client'

import { NextIntlClientProvider } from 'next-intl'
import { useLocation, useParams } from 'react-router'
import enIN from '@/messages/en-IN.json'
import enUS from '@/messages/en-US.json'
import deDE from '@/messages/de-DE.json'
import { Loaded } from '@/apps/web/src/loader'
import { PayPage } from './pay-page'

// Static catalogues for the public pay page. It resolves its own locale from
// the clinic + `?lang=` (anonymous visitor, no account to store a preference
// on), so it carries its own NextIntlClientProvider rather than inheriting the
// request locale. Add new locales here as their catalogues land.
const CATALOGUES: Record<string, Record<string, unknown>> = {
  'en-IN': enIN as Record<string, unknown>,
  'en-US': enUS as Record<string, unknown>,
  'de-DE': deDE as Record<string, unknown>,
}

type PayProps = Parameters<typeof PayPage>[0]

// The payment-link lookup and locale resolution run in
// apps/api/src/routes/loaders/pay/[token].
export default function PublicPayPage() {
  const { token } = useParams() as { token: string }
  const { search } = useLocation()

  return (
    <Loaded<PayProps & { locale: string }>
      path={`/api/loaders/pay/${encodeURIComponent(token)}${search}`}
    >
      {(props) => {
        const messages = CATALOGUES[props.locale] ?? enIN
        return (
          <NextIntlClientProvider locale={props.locale} messages={messages as never}>
            <PayPage {...props} />
          </NextIntlClientProvider>
        )
      }}
    </Loaded>
  )
}
