import { describe, it, expect } from 'vitest'
import { insensitive } from '@/lib/case-insensitive-search'

describe('insensitive', () => {
  it('adds mode to contains/startsWith/endsWith, including nested filters', () => {
    const where = {
      OR: [{ firstName: { contains: 'an' } }, { lastName: { startsWith: 'S' } }],
      patient: { is: { email: { endsWith: '@x.com' } } },
    }
    expect(insensitive(where)).toEqual({
      OR: [
        { firstName: { contains: 'an', mode: 'insensitive' } },
        { lastName: { startsWith: 'S', mode: 'insensitive' } },
      ],
      patient: { is: { email: { endsWith: '@x.com', mode: 'insensitive' } } },
    })
  })

  it('leaves other filters, dates and explicit modes alone', () => {
    const d = new Date()
    const where = { status: 'A', createdAt: { gte: d }, name: { contains: 'x', mode: 'default' } }
    expect(insensitive(where)).toEqual(where)
  })
})
