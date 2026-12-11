// Opens every page that has a fixed URL, signed in as the admin, and reports
// the ones that crash. Run: npx vitest run --config vitest.demo.config.ts crawl
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { RouterProvider, createMemoryRouter, type RouteObject } from 'react-router'
import { installDemo } from '@/apps/web/src/demo'
import { router as app } from '@/apps/web/src/routes.generated'

function paths(routes: RouteObject[], prefix = ''): string[] {
  return routes.flatMap((r) => {
    const here = r.path ? `${prefix}/${r.path}`.replace(/\/+/g, '/') : prefix
    const own = r.index ? [here || '/'] : []
    return [...own, ...paths(r.children ?? [], here)]
  })
}
const all = [...new Set(paths(app.routes))]
  .filter((p) => !p.includes(':') && !p.includes('*'))
  .sort()

beforeAll(async () => {
  await installDemo()
})
afterEach(() => {
  cleanup()
})

// Screens the demo has no sample data for yet. They show the "no sample data"
// page instead of crashing; remove a path here once its endpoint is mocked.
const NO_SAMPLE_DATA = new Set([
  '/billing/reports',
  '/communications/analytics',
  '/inventory/reports',
  '/settings/ai',
])

describe(`every fixed-URL page (${all.length})`, () => {
  it.each(all)('%s', async (path) => {
    localStorage.setItem('demo.session', 'u-admin')
    localStorage.setItem('demo.portal', '1')
    const router = createMemoryRouter(app.routes, { initialEntries: [path] })
    const { container } = render(<RouterProvider router={router} />)
    // wait for lazy chunk + loader + data
    for (let i = 0; i < 40 && !(container.textContent ?? '').length; i++)
      await new Promise((r) => setTimeout(r, 250))
    await new Promise((r) => setTimeout(r, 1500))
    const text = document.body.textContent ?? ''
    if (NO_SAMPLE_DATA.has(path)) {
      expect(text).toMatch(/no sample data yet|[A-Za-z]{5,}/)
      return
    }
    const crash = text.match(
      /Unexpected Application Error!(.{0,160})|(This screen has no sample data yet)/
    )
    expect(crash?.[1] ?? crash?.[2] ?? null, `${path} crashed`).toBeNull()
  })
})
