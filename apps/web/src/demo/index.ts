import { installDemoApi } from './mock-api'

/** Turns on demo mode: a pretend API and the bundled English messages. */
export async function installDemo() {
  installDemoApi()
  const messages = (await import('@/messages/en-IN.json')).default
  window.__BOOT__ = { locale: 'en-IN', timeZone: 'Asia/Kolkata', messages }
}
