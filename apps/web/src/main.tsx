import './patch-react'
import '@fontsource-variable/inter'
import '@/apps/web/src/app/globals.css'
import './fonts.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { router } from './routes.generated'

// Demo mode (VITE_DEMO_MODE=true): no server, a pretend API in the browser.
if (import.meta.env.VITE_DEMO_MODE === 'true') {
  const { installDemo } = await import('./demo')
  await installDemo()
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>
)
