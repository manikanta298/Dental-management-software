/**
 * The locale and messages the root layout used to resolve per request
 * (getLocale / getMessages through lib/i18n/request.ts: the staff, patient and
 * clinic cascade). Injected into index.html on page load and served again by
 * /api/loaders/boot for router.refresh().
 */
export async function getBootConfig() {
  const { default: requestConfig } = await import('@/lib/i18n/request')
  const config = (await (
    requestConfig as unknown as () => Promise<{
      locale: string
      timeZone: string
      messages: Record<string, unknown>
    }>
  )()) as { locale: string; timeZone: string; messages: Record<string, unknown> }
  return { locale: config.locale, timeZone: config.timeZone, messages: config.messages }
}
