// Sittings left on a treatment package are worked out from its appointments.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import prisma from '@/tests/__mocks__/prisma'

vi.mock('@/lib/prisma', () => ({ prisma, default: prisma }))

const { getPatientPackages, packageFieldsForItems } = await import('@/lib/packages')

beforeEach(() => vi.clearAllMocks())

describe('getPatientPackages', () => {
  it('counts completed and booked visits against the sittings sold', async () => {
    ;(prisma.invoiceItem.findMany as any).mockResolvedValue([
      {
        id: 'line-1',
        description: 'Root canal package',
        quantity: 1,
        packageSittings: 4,
        package: { name: 'Root canal' },
        invoice: { id: 'inv-1', invoiceNo: 'INV1' },
        appointments: [{ status: 'COMPLETED' }, { status: 'SCHEDULED' }],
      },
    ])
    const [bought] = await getPatientPackages('h1', 'p1')
    expect(bought).toMatchObject({ total: 4, completed: 1, booked: 1, remaining: 3, available: 2 })
    const { where } = (prisma.invoiceItem.findMany as any).mock.calls[0][0]
    expect(where.invoice).toMatchObject({ hospitalId: 'h1', patientId: 'p1' })
    expect(where.invoice.status.in).not.toContain('DRAFT')
  })
})

describe('packageFieldsForItems', () => {
  it('takes the sittings from the package, not the request', async () => {
    ;(prisma.treatmentPackage.findMany as any).mockResolvedValue([{ id: 'pk1', sittings: 6 }])
    const items = [{ packageId: 'pk1', packageSittings: 99 }, {}]
    expect(await packageFieldsForItems('h1', items)).toEqual([
      { packageId: 'pk1', packageSittings: 6 },
      {},
    ])
  })

  it("refuses another clinic's package", async () => {
    ;(prisma.treatmentPackage.findMany as any).mockResolvedValue([])
    expect(await packageFieldsForItems('h1', [{ packageId: 'other' }])).toBeNull()
  })
})
