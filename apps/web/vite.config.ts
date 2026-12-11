import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const repo = resolve(here, '../..')
const shim = (name: string) => resolve(here, 'src/shims', name)

// Next.js compiled `<style jsx>` through its built-in styled-jsx. Three
// components use it (chat page, chat widget, voice orb) and every block is
// either `global` or only declares @keyframes, which styled-jsx does not scope
// either, so a plain <style> element renders the same CSS.
const styledJsxCompat = {
  name: 'styled-jsx-compat',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    if (!/\.tsx$/.test(id) || !code.includes('<style jsx')) return null
    return code.replace(/<style jsx(?: global)?>/g, '<style>')
  },
}

// The pages and components were written against Next.js. These aliases point
// the handful of next/* imports at stand-ins backed by React Router and
// use-intl, so none of those files needed editing.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, repo, '')
  // Demo build (npm run build:demo): no server and no Prisma client, so the enum
  // values the pages import come from a file generated from schema.prisma.
  const demo = (process.env.VITE_DEMO_MODE ?? env.VITE_DEMO_MODE) === 'true'
  return {
    root: here,
    publicDir: resolve(repo, 'public'),
    plugins: [styledJsxCompat, react()],
    css: { postcss: repo },
    resolve: {
      alias: [
        { find: /^next\/link$/, replacement: shim('next-link.tsx') },
        { find: /^next\/navigation$/, replacement: shim('next-navigation.ts') },
        { find: /^next\/dynamic$/, replacement: shim('next-dynamic.tsx') },
        { find: /^next-intl$/, replacement: shim('next-intl.ts') },
        ...(demo
          ? [
              {
                find: /^.*generated\/prisma\/(enums|client)$/,
                replacement: resolve(here, 'src/demo/prisma-enums.ts'),
              },
            ]
          : []),
        { find: /^@\//, replacement: `${repo}/` },
      ],
    },
    // What Next.js inlined at build time for NEXT_PUBLIC_* variables.
    define: {
      'process.env.NEXT_PUBLIC_APP_URL': JSON.stringify(env.NEXT_PUBLIC_APP_URL ?? ''),
      'process.env.NEXT_PUBLIC_OIDC_ENABLED': JSON.stringify(env.NEXT_PUBLIC_OIDC_ENABLED ?? ''),
    },
    build: { outDir: resolve(here, 'dist'), emptyOutDir: true, sourcemap: false },
    server: {
      port: 3000,
      proxy: { '/api': process.env.API_URL || 'http://localhost:4000' },
    },
  }
})
