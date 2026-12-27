import { prisma } from './prisma'

/**
 * Treatment packages: a fixed price for a number of sittings.
 *
 * A package is sold as an invoice line. Nothing is counted down in the
 * database: the sittings left are always worked out from the appointments
 * booked against that line, so cancelling a visit gives its sitting back.
 */

export interface PatientPackage {
  /** The invoice line that sold it; what an appointment links to. */
  id: string
  name: string
  invoiceId: string
  invoiceNo: string
  total: number
  completed: number
  /** Visits booked but not finished yet. */
  booked: number
  /** Sittings not done yet, booked or not. */
  remaining: number
  /** Sittings that can still be booked. */
  available: number
}

const SOLD = ['PENDING', 'PARTIALLY_PAID', 'PAID', 'OVERDUE'] as const
const NOT_USED = ['CANCELLED', 'NO_SHOW', 'RESCHEDULED'] as const

export async function getPatientPackages(
  hospitalId: string,
  patientId: string
): Promise<PatientPackage[]> {
  const items = await prisma.invoiceItem.findMany({
    where: {
      packageSittings: { not: null },
      invoice: { hospitalId, patientId, status: { in: [...SOLD] } },
    },
    select: {
      id: true,
      description: true,
      quantity: true,
      packageSittings: true,
      package: { select: { name: true } },
      invoice: { select: { id: true, invoiceNo: true } },
      appointments: {
        where: { status: { notIn: [...NOT_USED] } },
        select: { status: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  })

  return items.map((item) => {
    const total = item.quantity * (item.packageSittings ?? 0)
    const completed = item.appointments.filter((a) => a.status === 'COMPLETED').length
    const booked = item.appointments.length - completed
    return {
      id: item.id,
      name: item.package?.name ?? item.description,
      invoiceId: item.invoice.id,
      invoiceNo: item.invoice.invoiceNo,
      total,
      completed,
      booked,
      remaining: Math.max(0, total - completed),
      available: Math.max(0, total - completed - booked),
    }
  })
}

/**
 * The package fields for each invoice line, in order, or null when a line names
 * a package this clinic doesn't have. Sittings come from the package itself,
 * never from the request.
 */
export async function packageFieldsForItems(
  hospitalId: string,
  items: Array<{ packageId?: string | null }>
): Promise<Array<{ packageId?: string; packageSittings?: number }> | null> {
  const ids = [...new Set(items.flatMap((item) => (item.packageId ? [item.packageId] : [])))]
  if (ids.length === 0) return items.map(() => ({}))

  const packages = await prisma.treatmentPackage.findMany({
    where: { id: { in: ids }, hospitalId },
    select: { id: true, sittings: true },
  })
  if (packages.length !== ids.length) return null
  const sittings = new Map(packages.map((p) => [p.id, p.sittings]))
  return items.map((item) =>
    item.packageId
      ? { packageId: item.packageId, packageSittings: sittings.get(item.packageId) }
      : {}
  )
}
