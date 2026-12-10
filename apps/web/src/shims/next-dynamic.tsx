import { Suspense, lazy, type ComponentType, type ReactNode } from 'react'

type Loader<P> = () => Promise<ComponentType<P> | { default: ComponentType<P> }>

/** Stand-in for `next/dynamic` (aliased in by vite.config.ts). */
export default function dynamic<P extends object>(
  loader: Loader<P>,
  options: { ssr?: boolean; loading?: () => ReactNode } = {}
): ComponentType<P> {
  const Lazy = lazy(async () => {
    const mod = await loader()
    return 'default' in (mod as object)
      ? (mod as { default: ComponentType<P> })
      : { default: mod as ComponentType<P> }
  })
  return function Dynamic(props: P) {
    return (
      <Suspense fallback={options.loading ? options.loading() : null}>
        <Lazy {...(props as P & object)} />
      </Suspense>
    )
  }
}
