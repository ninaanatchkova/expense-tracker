const pad = (n: number) => String(n).padStart(2, '0')

/** A Date as the value of an <input type="datetime-local">: "YYYY-MM-DDTHH:mm" in local time. */
export function toLocalDateTime(date: Date): string {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  )
}

/** Split "YYYY-MM-DDTHH:mm" into the date and time stored on an expense. */
export function splitLocalDateTime(value: string): { date: string; time: string } {
  const [date = '', time = ''] = value.split('T')
  return { date, time: time.slice(0, 5) }
}

/** Parse "YYYY-MM-DD" and optional "HH:mm" as a local-time Date. */
export function fromLocal(date: string, time = '00:00'): Date {
  const [y = 0, mo = 1, d = 1] = date.split('-').map(Number)
  const [h = 0, mi = 0] = time.split(':').map(Number)
  return new Date(y, mo - 1, d, h, mi)
}

/** "YYYY-MM-DD" of the day before `date`. */
function previousDay(date: Date): string {
  return toLocalDateTime(new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1)).slice(
    0,
    10,
  )
}

/** "Today", "Yesterday", or a long date such as "Friday, 18 December 2026". */
export function formatDayHeading(date: string, now = new Date(), locale?: string): string {
  if (date === toLocalDateTime(now).slice(0, 10)) return 'Today'
  if (date === previousDay(now)) return 'Yesterday'
  return fromLocal(date).toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

/** "14:05" (or "2:05 PM", depending on locale). */
export function formatTime(date: string, time: string, locale?: string): string {
  return fromLocal(date, time).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
}

/** "Sun, 20 Dec 2026, 14:05" (format depends on locale). */
export function formatDateTime(value: Date, locale?: string): string {
  return value.toLocaleString(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
