import { NextResponse } from 'next/server'

import { requireAuthAndRole } from '@/lib/api-helpers'
import { getStorage, keyBelongsToHospital, toStorageKey } from '@/lib/storage'
import { StorageNotFoundError } from '@/lib/storage/types'

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const auth = await requireAuthAndRole()
  if (auth.error) return auth.error
  if (!auth.hospitalId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { path } = await context.params
  const requestedKey = path.join('/')

  let key: string
  try {
    key = toStorageKey(requestedKey)
  } catch {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  if (!keyBelongsToHospital(key, auth.hospitalId)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  try {
    const stored = await getStorage().get(key)
    // A Buffer is a valid Response body at runtime; its TS type is just
    // narrower than BodyInit.
    return new Response(stored.body as unknown as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': stored.contentType,
        'Content-Length': String(stored.size),
        'Cache-Control': 'private, max-age=3600',
      },
    })
  } catch (error) {
    if (error instanceof StorageNotFoundError) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    return NextResponse.json({ error: 'Storage unavailable' }, { status: 500 })
  }
}
