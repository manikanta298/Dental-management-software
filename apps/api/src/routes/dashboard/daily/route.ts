import { NextRequest, NextResponse } from 'next/server'
import { requireAuthAndRole } from '@/lib/api-helpers'
import { clinicDay } from '@/lib/clinic-day'
import prisma from '@/lib/prisma'
import { logger } from '@/lib/logger'
import { translateError } from '@/lib/i18n/api-messages'

// GET /api/dashboard/daily?date=YYYY-MM-DD - One day's business (today by default)
export async function GET(req: NextRequest) {
  const { error, hospitalId } = await requireAuthAndRole()
  if (error || !hospitalId) {
    return (
      error || NextResponse.json({ error: await translateError('Unauthorized') }, { status: 401 })
    )
  }

  try {
    const hospital = await prisma.hospital.findUnique({
      where: { id: hospitalId },
      select: { timezone: true },
    })
    const day = clinicDay(
      hospital?.timezone || 'Asia/Kolkata',
      new URL(req.url).searchParams.get('date')
    )
    if (!day) {
      return NextResponse.json({ error: await translateError('Invalid date') }, { status: 400 })
    }
    const during = { gte: day.start, lt: day.end }

    const [methods, refunds, bills, newPatients, visits, visitsCompleted] = await Promise.all([
      // Money taken that day, including any refunded since; refunds are counted
      // on the day they were given back.
      prisma.payment.groupBy({
        by: ['paymentMethod'],
        where: { hospitalId, createdAt: during, status: { in: ['COMPLETED', 'REFUNDED'] } },
        _sum: { amount: true },
      }),
      prisma.payment.aggregate({
        where: { hospitalId, refundDate: during, status: 'REFUNDED' },
        _sum: { refundAmount: true },
      }),
      prisma.invoice.aggregate({
        where: { hospitalId, createdAt: during, status: { notIn: ['DRAFT', 'CANCELLED'] } },
        _count: true,
        _sum: { totalAmount: true },
      }),
      prisma.patient.count({ where: { hospitalId, isActive: true, createdAt: during } }),
      prisma.appointment.count({
        where: {
          hospitalId,
          scheduledDate: day.date,
          status: { notIn: ['CANCELLED', 'RESCHEDULED'] },
        },
      }),
      prisma.appointment.count({
        where: { hospitalId, scheduledDate: day.date, status: 'COMPLETED' },
      }),
    ])

    const byMethod = methods.map((m) => ({
      method: m.paymentMethod,
      amount: Number(m._sum.amount ?? 0),
    }))
    const received = byMethod.reduce((sum, m) => sum + m.amount, 0)
    const refunded = Number(refunds._sum.refundAmount ?? 0)

    return NextResponse.json({
      date: day.key,
      collected: received - refunded,
      refunded,
      byMethod,
      bills: bills._count,
      billed: Number(bills._sum.totalAmount ?? 0),
      newPatients,
      visits,
      visitsCompleted,
    })
  } catch (error) {
    logger.error({ err: error }, 'Error fetching daily business:')
    return NextResponse.json(
      { error: await translateError('Failed to fetch dashboard statistics') },
      { status: 500 }
    )
  }
}
