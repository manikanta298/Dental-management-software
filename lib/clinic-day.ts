const DAY_MS = 86_400_000

export interface ClinicDay {
  /** YYYY-MM-DD in the clinic's timezone. */
  key: string
  /** The value a DATE column (Appointment.scheduledDate) holds for this day. */
  date: Date
  /** The instants the day starts and the next one starts, for timestamps. */
  start: Date
  end: Date
}

function wallClockOffset(at: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(at)
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  const wall = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'))
  return wall - Math.floor(at / 1000) * 1000
}

function startOfWallDay(utcMidnight: number, timeZone: string): Date {
  // Twice, because the first guess can sit on the other side of a clock change.
  const guess = utcMidnight - wallClockOffset(utcMidnight, timeZone)
  return new Date(utcMidnight - wallClockOffset(guess, timeZone))
}

/**
 * A day as the clinic lives it. The server's own clock is usually UTC, so its
 * "today" starts at 5:30 in the morning in India.
 *
 * @param key YYYY-MM-DD; today when left out. Null when it isn't a real date.
 */
export function clinicDay(timeZone: string, key?: string | null, now = new Date()) {
  let zone = timeZone
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone })
  } catch {
    zone = 'Asia/Kolkata'
  }
  const day =
    key || new Date(now.getTime() + wallClockOffset(now.getTime(), zone)).toISOString().slice(0, 10)
  const date = /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T00:00:00.000Z`) : new Date(NaN)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day) return null
  const result: ClinicDay = {
    key: day,
    date,
    start: startOfWallDay(date.getTime(), zone),
    end: startOfWallDay(date.getTime() + DAY_MS, zone),
  }
  return result
}

/** What the clinic's own clock shows: the day, and minutes since midnight. */
export function clinicClock(timeZone: string | null | undefined, now = new Date()) {
  let offset: number
  try {
    offset = wallClockOffset(now.getTime(), timeZone || 'Asia/Kolkata')
  } catch {
    offset = wallClockOffset(now.getTime(), 'Asia/Kolkata')
  }
  const wall = new Date(now.getTime() + offset)
  return {
    key: wall.toISOString().slice(0, 10),
    minutes: wall.getUTCHours() * 60 + wall.getUTCMinutes(),
  }
}
