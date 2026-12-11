import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './apps/web/vite.config'

// Renders the real pages against the demo-mode mock API (tests/web-demo).
// Uses the web app's own Vite aliases, so next/* resolve to the shims.
process.env.VITE_DEMO_MODE = 'true'

export default defineConfig((env) =>
  mergeConfig(
    (viteConfig as (e: typeof env) => Record<string, unknown>)(env),
    defineConfig({
      root: process.cwd(),
      test: {
        environment: 'jsdom',
        globals: true,
        include: ['tests/web-demo/**/*.test.tsx'],
        setupFiles: ['tests/web-demo/setup.ts'],
        css: false,
        testTimeout: 60_000,
        pool: 'forks',
      },
    })
  )
)
