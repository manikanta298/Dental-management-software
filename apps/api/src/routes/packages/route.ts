import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { requireAuthAndRole } from '@/lib/api-helpers'
import { logger } from '@/lib/logger'
import { translateError } from '@/lib/i18n/api-messages'

const packageSchema = z.object({
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().max(1000).nullish(),
  price: z.number().min(0).max(99_999_999),
  sittings: z.number().int().min(1).max(100),
  taxable: z.boolean().optional(),
})

// GET - The clinic's treatment packages (active ones, or every one with ?all=true)
export async function GET(request: NextRequest) {
  const { error, hospitalId } = await requireAuthAndRole()
  if (error || !hospitalId) {
    return (
      error || NextResponse.json({ error: await translateError('Unauthorized') }, { status: 401 })
    )
  }

  try {
    const all = new URL(request.url).searchParams.get('all') === 'true'
    const packages = await prisma.treatmentPackage.findMany({
      where: { hospitalId, ...(all ? {} : { isActive: true }) },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    })
    return NextResponse.json({ packages })
  } catch (error) {
    logger.error({ err: error }, 'Error fetching packages:')
    return NextResponse.json(
      { error: await translateError('Failed to fetch packages') },
      { status: 500 }
    )
  }
}

// POST - Create a package (admins set the prices)
export async function POST(request: NextRequest) {
  const { error, hospitalId } = await requireAuthAndRole(['ADMIN'])
  if (error || !hospitalId) {
    return (
      error || NextResponse.json({ error: await translateError('Unauthorized') }, { status: 401 })
    )
  }

  try {
    const parsed = packageSchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json(
        { error: await translateError('Enter a package name, price and number of sittings') },
        { status: 400 }
      )
    }
    const created = await prisma.treatmentPackage.create({ data: { ...parsed.data, hospitalId } })
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    logger.error({ err: error }, 'Error creating package:')
    return NextResponse.json(
      { error: await translateError('Failed to save package') },
      { status: 500 }
    )
  }
}
