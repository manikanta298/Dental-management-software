// Bundles the Express API into apps/api/dist/server.mjs.
//
// Everything in node_modules stays external (resolved at runtime), except the
// packages that import Next.js internals - they are bundled so the
// 'next/headers' and 'next/server' imports inside them reach the shims in
// src/shims instead of the real Next.js. The same aliasing applies to the
// app's own code (lib/*, src/routes/**), which is why no handler needs editing.
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const shim = (name) => join(here, 'src', 'shims', name)

const ALIASES = {
  'next/headers': shim('next-headers.ts'),
  'next/server': shim('next-server.ts'),
  'next-intl/server': shim('next-intl-server.ts'),
}
// Packages that reach for Next.js and therefore have to be bundled.
const BUNDLED_PACKAGES = ['better-auth', '@better-auth']

const nextShims = {
  name: 'next-shims',
  setup(b) {
    b.onResolve({ filter: /^(next\/headers|next\/server|next-intl\/server)$/ }, (args) => ({
      path: ALIASES[args.path],
    }))
    // Externalise bare package imports, except the ones listed above.
    b.onResolve({ filter: /^[^./@]|^@[^/]+\/[^/]+/ }, (args) => {
      if (args.path.startsWith('@/')) return // the repo's own path alias
      if (args.kind === 'entry-point') return
      if (BUNDLED_PACKAGES.some((p) => args.path === p || args.path.startsWith(p + '/'))) return
      // Anything imported from inside a bundled package that is not itself bundled stays external.
      return { path: args.path, external: true }
    })
  },
}

await build({
  entryPoints: [join(here, 'src', 'server.ts')],
  outfile: join(here, 'dist', 'server.mjs'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: true,
  tsconfig: join(here, 'tsconfig.json'),
  banner: {
    js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
  },
  logLevel: 'info',
  plugins: [nextShims],
})
