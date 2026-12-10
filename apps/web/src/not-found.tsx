/** Next.js's default 404 page, for routes that call notFound() or match nothing. */
export function NotFound() {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <h1
        style={{
          borderRight: '1px solid rgba(128,128,128,.4)',
          margin: '0 20px 0 0',
          padding: '0 23px 0 0',
          fontSize: 24,
          fontWeight: 500,
        }}
      >
        404
      </h1>
      <h2 style={{ fontSize: 14, fontWeight: 400, margin: 0 }}>This page could not be found.</h2>
    </div>
  )
}
