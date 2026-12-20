import { describe, it, expect } from 'vitest'
import { formatDayHeading, splitLocalDateTime, toLocalDateTime } from '../datetime'

describe('datetime helpers', () => {
  it('round-trips a local date-time', () => {
    const value = toLocalDateTime(new Date(2026, 0, 5, 7, 3, 59))
    expect(value).toBe('2026-01-05T07:03')
    expect(splitLocalDateTime(value)).toEqual({ date: '2026-01-05', time: '07:03' })
  })

  it('labels today and yesterday', () => {
    const now = new Date(2026, 2, 1, 10, 0) // 1 March
    expect(formatDayHeading('2026-03-01', now)).toBe('Today')
    expect(formatDayHeading('2026-02-28', now)).toBe('Yesterday')
    expect(formatDayHeading('2026-02-27', now, 'en-GB')).toMatch(/Friday.*27 February 2026/)
  })
})
