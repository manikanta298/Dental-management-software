// Runs a built web bundle (apps/web/dist) in jsdom as native ES modules and prints what rendered
// and any errors. Catches production-only crashes that dev-mode tests miss.
//   node --experimental-vm-modules --no-warnings apps/web/scripts/smoke-bundle.mjs [dist] [url]
// Limits: no real network, and some lazy pages with circular chunks fail to link here.
import { JSDOM } from 'jsdom'
import vm from 'node:vm'
import { readFileSync, existsSync } from 'node:fs'
import { dirname, resolve, join } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'

const dist = resolve(process.argv[2] ?? 'apps/web/dist')
const url = process.argv[3] ?? 'http://localhost/login'
let html = readFileSync(join(dist, 'index.html'), 'utf8')
  .replace(/<script type="module"[^>]*><\/script>/, '')
  .replace(/<link rel="modulepreload"[^>]*>/g, '')
const dom = new JSDOM(html, { url, pretendToBeVisual: true, runScripts: 'outside-only' })
const w = dom.window
for (const k of [
  'Request',
  'Response',
  'Headers',
  'FormData',
  'AbortController',
  'AbortSignal',
  'TextEncoder',
  'TextDecoder',
  'ReadableStream',
  'Blob',
  'File',
  'structuredClone',
  'queueMicrotask',
])
  if (!(k in w) || ['Request', 'Response', 'Headers', 'FormData'].includes(k)) w[k] = globalThis[k]
w.fetch = () => Promise.resolve(new Response('', { status: 404 }))
w.matchMedia = (q) => ({
  matches: /dark/.test(q) && !!process.env.DARK,
  media: q,
  addListener() {},
  removeListener() {},
  addEventListener() {},
  removeEventListener() {},
})
w.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
w.IntersectionObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// Vite waits for <link rel=modulepreload> load events; jsdom never fires them.
new w.MutationObserver((records) => {
  for (const r of records)
    for (const n of r.addedNodes)
      if (n.tagName === 'LINK') setTimeout(() => n.dispatchEvent(new w.Event('load')), 0)
}).observe(w.document.head, { childList: true })
const errors = []
process.on('unhandledRejection', (e) => errors.push('unhandledRejection: ' + (e?.stack ?? e)))
w.addEventListener('error', (e) => errors.push('window.error: ' + (e.error?.stack ?? e.message)))
const origErr = w.console.error
w.console.error = (...a) => {
  errors.push('console.error: ' + a.map(String).join(' ').slice(0, 500))
}
const ctx = dom.getInternalVMContext()
const cache = new Map()
async function load(file) {
  if (cache.has(file)) return cache.get(file)
  const code = readFileSync(file, 'utf8')
  const mod = new vm.SourceTextModule(code, {
    context: ctx,
    identifier: pathToFileURL(file).href,
    importModuleDynamically: async (spec) => {
      try {
        const m = await load(resolve(dirname(file), spec))
        if (m.status !== 'evaluated' && m.status !== 'evaluating') await m.evaluate()
        return m.namespace
      } catch (e) {
        errors.push('dyn import ' + spec + ' failed: ' + (e?.stack ?? e))
        throw e
      }
    },
    initializeImportMeta: (meta) => {
      meta.url = pathToFileURL(file).href
    },
  })
  cache.set(file, mod)
  await mod.link(async (spec) => load(resolve(dirname(file), spec)))
  return mod
}
const entry = (readFileSync(join(dist, 'index.html'), 'utf8').match(
  /src="\/(assets\/index-[^"]+\.js)"/
) ?? [])[1]
const css = (readFileSync(join(dist, 'index.html'), 'utf8').match(
  /href="\/(assets\/index-[^"]+\.css)"/
) ?? [])[1]
void css
try {
  const m = await load(join(dist, entry))
  await m.evaluate()
} catch (e) {
  errors.push('entry threw: ' + (e.stack ?? e))
}
await new Promise((r) => setTimeout(r, 6000))
w.document.querySelectorAll('script').forEach((x) => x.remove())
console.log(
  'ROOTHTML:',
  (w.document.getElementById('root')?.innerHTML ?? '').slice(0, 400),
  '| modules loaded:',
  cache.size
)
console.log('URL   :', w.location.pathname)
w.document.querySelectorAll('script').forEach((x) => x.remove())
console.log(
  'BODY  :',
  (w.document.getElementById('root')?.textContent ?? '').replace(/\s+/g, ' ').slice(0, 300)
)
console.log('ERRORS:', errors.length)
errors.slice(0, 6).forEach((e) => console.log(' -', e.slice(0, 700)))
process.exit(0)
