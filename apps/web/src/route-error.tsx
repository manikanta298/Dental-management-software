import { useNavigate, useRouteError } from 'react-router'

/**
 * Shown in place of a page that threw, inside the app shell (sidebar and header
 * stay). Plain markup on purpose: it must work even if the page's providers did not.
 */
export function RouteError() {
  const error = useRouteError() as Error | undefined
  const navigate = useNavigate()
  const demo = import.meta.env.VITE_DEMO_MODE === 'true'
  return (
    <div
      style={{
        margin: '4rem auto',
        maxWidth: 480,
        textAlign: 'center',
        fontFamily: 'system-ui, sans-serif',
        padding: '0 1rem',
      }}
    >
      <h2 style={{ fontSize: 20, fontWeight: 600 }}>
        {demo ? 'This screen has no sample data yet' : 'Something went wrong on this page'}
      </h2>
      <p style={{ opacity: 0.7, marginTop: 8, fontSize: 14 }}>
        {demo
          ? 'The demo only includes sample data for the main screens. The rest of the app is unaffected.'
          : 'The rest of the app is unaffected. You can go back or reload.'}
      </p>
      {!demo && error?.message ? (
        <pre style={{ marginTop: 12, fontSize: 12, opacity: 0.6, whiteSpace: 'pre-wrap' }}>
          {error.message}
        </pre>
      ) : null}
      <div style={{ marginTop: 16, display: 'flex', gap: 8, justifyContent: 'center' }}>
        <button
          onClick={() => navigate(-1)}
          style={{
            padding: '6px 14px',
            borderRadius: 6,
            border: '1px solid #8884',
            background: 'none',
            cursor: 'pointer',
          }}
        >
          Go back
        </button>
        <button
          onClick={() => navigate('/dashboard')}
          style={{
            padding: '6px 14px',
            borderRadius: 6,
            border: 0,
            background: '#0891B2',
            color: '#fff',
            cursor: 'pointer',
          }}
        >
          Dashboard
        </button>
      </div>
    </div>
  )
}
