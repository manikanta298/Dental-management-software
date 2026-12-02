import { NextResponse } from 'next/server'
import { getServerSession } from '@/lib/auth'

export async function GET() {
  const session = await getServerSession()
  if (!session?.user) return NextResponse.json({ user: null }, { status: 401 })
  return NextResponse.json({ user: session.user })
}
