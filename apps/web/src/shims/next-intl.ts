// Stand-in for `next-intl` in the browser: next-intl is use-intl plus Next.js
// glue, and the client half is a re-export (aliased in by vite.config.ts).
export * from 'use-intl'
export { IntlProvider as NextIntlClientProvider } from 'use-intl'
