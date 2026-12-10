// Was the server logic of app/pay/[token]/page.tsx. The message catalogues stay
// with the page (apps/web), which picks one by the `locale` returned here.
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { resolvePublicLocale } from '@/lib/i18n/config'
import { loaderResponse } from '../../../../loader-result'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params
  // `?lang=` as Next.js's searchParams gave it: a string, or an array if repeated.
  const langs = request.nextUrl.searchParams.getAll('lang')
  const lang: string | string[] | undefined =
    langs.length === 0 ? undefined : langs.length === 1 ? langs[0] : langs

  // Look up the payment link
  const link = await prisma.paymentLink.findUnique({
    where: { token },
    include: {
      invoice: {
        select: {
          id: true,
          invoiceNo: true,
          totalAmount: true,
          paidAmount: true,
          balanceAmount: true,
          status: true,
          patient: {
            select: {
              firstName: true,
              lastName: true,
              phone: true,
              email: true,
            },
          },
        },
      },
      hospital: {
        select: {
          name: true,
          logo: true,
          phone: true,
          email: true,
          address: true,
          city: true,
          state: true,
          locale: true,
          currency: true,
        },
      },
    },
  })

  if (!link) {
    return loaderResponse({ notFound: true })
  }

  // Check if expired
  const isExpired = new Date() > new Date(link.expiresAt)
  // Check if already used
  const isUsed = !!link.usedAt
  // Check if invoice is already paid
  const isPaid = Number(link.invoice.balanceAmount) <= 0

  const amount = Number(link.amount)
  const currentBalance = Number(link.invoice.balanceAmount)
  // Use the lesser of link amount and current balance (in case partial payments were made)
  const payableAmount = Math.min(amount, currentBalance)

  // Anonymous visitor: there is no account to hang a preference on, so the
  // clinic's locale is the baseline and `?lang=` applies to this render only.
  // It is never written anywhere — see resolvePublicLocale.
  const locale = resolvePublicLocale(link.hospital.locale, lang)

  return loaderResponse({
    data: {
      token,
      locale,
      currency: link.hospital.currency,
      hospital: {
        name: link.hospital.name,
        logo: link.hospital.logo,
        phone: link.hospital.phone,
        email: link.hospital.email,
        address: link.hospital.address,
        city: link.hospital.city,
        state: link.hospital.state,
      },
      invoice: {
        id: link.invoice.id,
        invoiceNo: link.invoice.invoiceNo,
        totalAmount: Number(link.invoice.totalAmount),
        paidAmount: Number(link.invoice.paidAmount),
        balanceAmount: currentBalance,
      },
      patient: {
        name: `${link.invoice.patient.firstName} ${link.invoice.patient.lastName}`,
        phone: link.invoice.patient.phone,
      },
      amount: payableAmount,
      isExpired,
      isUsed,
      isPaid,
    },
  })
}
