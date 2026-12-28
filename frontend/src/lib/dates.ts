export const localTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/** The calendar date ("2027-01-04") at an instant in a time zone. */
export function dateIn(instant: Date | string, timeZone: string) {
  // Swedish formatting is ISO 8601.
  return new Intl.DateTimeFormat('sv-SE', { timeZone }).format(new Date(instant))
}

export function addDays(date: string, days: number) {
  const result = new Date(`${date}T00:00:00Z`)
  result.setUTCDate(result.getUTCDate() + days)
  return result.toISOString().slice(0, 10)
}

export function formatTime(instant: string, timeZone: string) {
  return new Intl.DateTimeFormat(undefined, { timeStyle: 'short', timeZone }).format(new Date(instant))
}

export function formatDay(instant: string, timeZone: string) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'long', day: 'numeric', month: 'long', timeZone,
  }).format(new Date(instant))
}

export function formatDateTime(instant: string, timeZone: string) {
  return `${formatDay(instant, timeZone)}, ${formatTime(instant, timeZone)}`
}

/** Compares clocks, not names, because one zone can have two (Asia/Kolkata and Asia/Calcutta). */
export function sameClock(instant: string, a: string, b: string) {
  const clock = (timeZone: string) =>
    new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeStyle: 'short', timeZone }).format(new Date(instant))
  return clock(a) === clock(b)
}
