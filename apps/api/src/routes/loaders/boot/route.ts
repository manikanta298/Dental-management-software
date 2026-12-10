import { NextResponse } from 'next/server'
import { getBootConfig } from '../../../boot'

export async function GET() {
  return NextResponse.json(await getBootConfig(), {
    headers: { 'Cache-Control': 'private, no-cache, no-store, max-age=0, must-revalidate' },
  })
}
