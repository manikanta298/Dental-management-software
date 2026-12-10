import { createApp } from './app'
import { resolve } from 'node:path'
import { routes } from './routes.generated'
import { hasWebBuild } from './spa'

const port = Number(process.env.API_PORT ?? process.env.PORT ?? 3000)
const host = process.env.HOSTNAME ?? '0.0.0.0'

// The built web app (npm run web:build). Without it this is API-only.
const distDir = resolve(process.env.WEB_DIST ?? 'apps/web/dist')

async function createServerApp() {
  if (!hasWebBuild(distDir)) return createApp(routes)
  const { default: guard } = await import('./page-guard')
  const { getBootConfig } = await import('./boot')
  return createApp(routes, { distDir, guard, boot: getBootConfig })
}

const app = await createServerApp()
const server = app.listen(port, host, async () => {
  console.log(
    `DentalERP API listening on http://${host}:${port} (${routes.length} routes${hasWebBuild(distDir) ? ', web app' : ''})`
  )
  // What instrumentation.ts did when the Next.js server started.
  const { startOutboxScheduler } = await import('@/lib/services/outbox-scheduler')
  startOutboxScheduler()
})

let closing = false
async function shutdown(signal: string) {
  if (closing) return
  closing = true
  console.log(`${signal} received, shutting down`)
  server.close(async () => {
    try {
      const { prisma } = await import('@/lib/prisma')
      await prisma.$disconnect()
    } finally {
      process.exit(0)
    }
  })
  setTimeout(() => process.exit(1), 15_000).unref()
}
process.on('SIGTERM', () => void shutdown('SIGTERM'))
process.on('SIGINT', () => void shutdown('SIGINT'))
