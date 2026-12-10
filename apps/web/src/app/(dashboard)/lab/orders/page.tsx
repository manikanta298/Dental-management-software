'use client'

import { Navigate } from 'react-router'

// Lab orders are listed on /lab; this path exists for the breadcrumb on
// /lab/orders/new and /lab/orders/[id].
export default function LabOrdersPage() {
  return <Navigate to="/lab" replace />
}
