import { NextResponse } from 'next/server'

// Public clinic/account registration is disabled for this single-admin installation.
export async function POST() {
  return NextResponse.json(
    { error: 'Public registration is disabled. Contact the system administrator.' },
    { status: 403 }
  )
}
