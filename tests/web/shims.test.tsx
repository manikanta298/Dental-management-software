import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react'
import { RouterProvider, createMemoryRouter, useLocation } from 'react-router'
import Link from '@/apps/web/src/shims/next-link'
import {
  useRouter,
  usePathname,
  useSearchParams,
  useParams,
} from '@/apps/web/src/shims/next-navigation'
import { Loaded } from '@/apps/web/src/loader'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname + l.search}</div>
}

function renderAt(path: string, element: React.ReactNode, route = '*') {
  const router = createMemoryRouter(
    [
      {
        path: route,
        element: (
          <>
            {element}
            <Where />
          </>
        ),
      },
    ],
    { initialEntries: [path] }
  )
  return render(<RouterProvider router={router} />)
}

describe('next/link and next/navigation stand-ins', () => {
  it('Link navigates in-app, and leaves external URLs to the browser', async () => {
    renderAt(
      '/a',
      <>
        <Link href="/patients?x=1">in-app</Link>
        <Link href="https://example.com/x">out</Link>
        <Link href={{ pathname: '/q', query: { a: 1, b: undefined } }}>obj</Link>
      </>
    )
    expect(screen.getByText('out').getAttribute('href')).toBe('https://example.com/x')
    expect(screen.getByText('obj').getAttribute('href')).toBe('/q?a=1')
    fireEvent.click(screen.getByText('in-app'))
    expect(screen.getByTestId('where').textContent).toBe('/patients?x=1')
  })

  it('useRouter push/replace/back and the read hooks behave like Next', async () => {
    function Probe() {
      const router = useRouter()
      const path = usePathname()
      const sp = useSearchParams()
      const params = useParams<{ id: string }>()
      return (
        <div>
          <span data-testid="info">{`${path}|${sp.get('tab')}|${params.id}`}</span>
          <button onClick={() => router.push('/p/9?tab=b')}>go</button>
          <button onClick={() => router.replace('/p/10')}>swap</button>
        </div>
      )
    }
    renderAt('/p/1?tab=a', <Probe />, '/p/:id')
    expect(screen.getByTestId('info').textContent).toBe('/p/1|a|1')
    fireEvent.click(screen.getByText('go'))
    await waitFor(() => expect(screen.getByTestId('info').textContent).toBe('/p/9|b|9'))
    fireEvent.click(screen.getByText('swap'))
    await waitFor(() => expect(screen.getByTestId('info').textContent).toBe('/p/10|null|10'))
  })
})

describe('<Loaded> (the client half of a server layout)', () => {
  const answer = (body: unknown, ok = true) =>
    vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue({ ok, status: ok ? 200 : 500, json: async () => body } as Response)

  it('renders nothing until the loader answers, then the data', async () => {
    answer({ data: { name: 'Asha' } })
    renderAt(
      '/x',
      <Loaded<{ name: string }> path="/api/loaders/x">{(d) => <p>hello {d.name}</p>}</Loaded>
    )
    expect(screen.queryByText(/hello/)).toBeNull()
    expect(await screen.findByText('hello Asha')).toBeTruthy()
    expect(fetch).toHaveBeenCalledWith(
      '/api/loaders/x',
      expect.objectContaining({ credentials: 'include' })
    )
  })

  it('performs the loader’s redirect without rendering children', async () => {
    answer({ redirect: '/login' })
    const child = vi.fn(() => <p>secret</p>)
    renderAt('/dashboard', <Loaded path="/api/loaders/d">{child}</Loaded>)
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/login'))
    expect(child).not.toHaveBeenCalled()
  })

  it('shows the 404 page for notFound, and an error message when the loader fails', async () => {
    answer({ notFound: true })
    renderAt('/pay/x', <Loaded path="/api/loaders/p">{() => null}</Loaded>)
    expect(await screen.findByText('This page could not be found.')).toBeTruthy()
    cleanup()
    answer({}, false)
    renderAt('/pay/x', <Loaded path="/api/loaders/p">{() => null}</Loaded>)
    expect(await screen.findByText(/Something went wrong/)).toBeTruthy()
  })
})
