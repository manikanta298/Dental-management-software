import { NextRequest, NextResponse } from 'next/server'
import { requireAuthAndRole } from '@/lib/api-helpers'
import { getPatientPackages } from '@/lib/packages'
import { logger } from '@/lib/logger'
import { translateError } from '@/lib/i18n/api-messages'

// GET - Packages the patient has bought, with the sittings left on each
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { error, hospitalId } = await requireAuthAndRole()
  if (error || !hospitalId) {
    return (
      error || NextResponse.json({ error: await translateError('Unauthorized') }, { status: 401 })
    )
  }

  try {
    const { id } = await params
    return NextResponse.json({ packages: await getPatientPackages(hospitalId, id) })
  } catch (error) {
    logger.error({ err: error }, 'Error fetching patient packages:')
    return NextResponse.json(
      { error: await translateError('Failed to fetch packages') },
      { status: 500 }
    )
  }
}
