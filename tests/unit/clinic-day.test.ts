import { describe, expect, it } from 'vitest'
import { clinicDay } from '@/lib/clinic-day'

describe('clinicDay', () => {
  it("is India's day, whatever the server's clock says", () => {
    // 1:00 AM on the 28th in India, still the 27th in UTC.
    const day = clinicDay('Asia/Kolkata', null, new Date('2026-12-27T19:30:00Z'))!
    expect(day.key).toBe('2026-12-28')
    expect(day.date.toISOString()).toBe('2026-12-28T00:00:00.000Z')
    expect(day.start.toISOString()).toBe('2026-12-27T18:30:00.000Z')
    expect(day.end.toISOString()).toBe('2026-12-28T18:30:00.000Z')
  })

  it('handles a day with a clock change', () => {
    const day = clinicDay('America/New_York', '2026-03-08')!
    expect(day.end.getTime() - day.start.getTime()).toBe(23 * 3_600_000)
  })

  it('refuses a date that does not exist', () => {
    expect(clinicDay('Asia/Kolkata', '2026-02-31')).toBeNull()
    expect(clinicDay('Asia/Kolkata', 'today')).toBeNull()
  })
})
