import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { requireAuthAndRole } from '@/lib/api-helpers'
import { logger } from '@/lib/logger'
import { translateError } from '@/lib/i18n/api-messages'

const updateSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  description: z.string().trim().max(1000).nullish(),
  price: z.number().min(0).max(99_999_999).optional(),
  sittings: z.number().int().min(1).max(100).optional(),
  taxable: z.boolean().optional(),
  isActive: z.boolean().optional(),
})

// PUT - Change a package, or hide it from billing with isActive: false.
// Packages already sold keep the price and sittings they were sold with.
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { error, hospitalId } = await requireAuthAndRole(['ADMIN'])
  if (error || !hospitalId) {
    return (
      error || NextResponse.json({ error: await translateError('Unauthorized') }, { status: 401 })
    )
  }

  try {
    const { id } = await params
    const parsed = updateSchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json(
        { error: await translateError('Enter a package name, price and number of sittings') },
        { status: 400 }
      )
    }
    const existing = await prisma.treatmentPackage.findFirst({ where: { id, hospitalId } })
    if (!existing) {
      return NextResponse.json(
        { error: await translateError('Package not found') },
        { status: 404 }
      )
    }
    const updated = await prisma.treatmentPackage.update({ where: { id }, data: parsed.data })
    return NextResponse.json(updated)
  } catch (error) {
    logger.error({ err: error }, 'Error updating package:')
    return NextResponse.json(
      { error: await translateError('Failed to save package') },
      { status: 500 }
    )
  }
}
