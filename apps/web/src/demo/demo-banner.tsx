import { useState } from 'react'
import { useLocation } from 'react-router'
import { DEMO_USERS, PORTAL_LOGIN } from './data'

/** Shown only in demo mode: which accounts to sign in with, and that nothing is saved. */
export function DemoBanner() {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(true)
  const onPortal = pathname.startsWith('/portal')
  const showLogins = pathname === '/login' || pathname === '/portal/login'

  return (
    <div
      style={{
        position: 'fixed',
        left: 12,
        bottom: 12,
        zIndex: 9999,
        fontFamily: 'system-ui, sans-serif',
        fontSize: 12,
        maxWidth: 300,
      }}
    >
      {showLogins && open ? (
        <div
          style={{
            background: '#0f172a',
            color: '#e2e8f0',
            borderRadius: 10,
            padding: 12,
            boxShadow: '0 8px 24px rgba(0,0,0,.35)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <strong>Demo logins</strong>
            <button
              onClick={() => setOpen(false)}
              style={{ background: 'none', border: 0, color: 'inherit', cursor: 'pointer' }}
              aria-label="Hide"
            >
              ×
            </button>
          </div>
          {onPortal ? (
            <div>
              Patient portal: phone <code>{PORTAL_LOGIN.phone}</code>, OTP{' '}
              <code>{PORTAL_LOGIN.otp}</code>
            </div>
          ) : (
            DEMO_USERS.map((u) => (
              <div key={u.id} style={{ marginBottom: 4 }}>
                <span style={{ opacity: 0.7 }}>{u.role}</span> <code>{u.email}</code> /{' '}
                <code>{u.password}</code>
              </div>
            ))
          )}
          <div style={{ marginTop: 6, opacity: 0.7 }}>Sample data only. Changes are not saved.</div>
        </div>
      ) : (
        <button
          onClick={() => setOpen(true)}
          style={{
            background: '#0f172a',
            color: '#e2e8f0',
            border: 0,
            borderRadius: 999,
            padding: '4px 10px',
            cursor: 'pointer',
            opacity: 0.85,
          }}
        >
          Demo mode{showLogins ? ' · logins' : ''}
        </button>
      )}
    </div>
  )
}
