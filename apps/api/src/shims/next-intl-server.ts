/**
 * Stand-in for `next-intl/server`. lib/i18n/request.ts only uses
 * getRequestConfig() to declare a function next-intl would call while
 * rendering pages; the API reads locales through getLocaleForApiRequest().
 */
export function getRequestConfig<T>(config: T): T {
  return config
}
