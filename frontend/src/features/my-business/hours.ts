import type { components } from '../../api/schema'

export type Rule = components['schemas']['AvailabilityRule']

/** Monday first; 0 is Sunday, as in the API. */
export const weekDays = [
  { day: 1, name: 'Monday' },
  { day: 2, name: 'Tuesday' },
  { day: 3, name: 'Wednesday' },
  { day: 4, name: 'Thursday' },
  { day: 5, name: 'Friday' },
  { day: 6, name: 'Saturday' },
  { day: 0, name: 'Sunday' },
]

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

/** Explains what is wrong with one day's hours, if anything. "HH:mm" sorts correctly as text. */
export function dayError(rules: Rule[], slotMinutes: number): string | undefined {
  if (rules.some((r) => !r.startTime || !r.endTime)) return 'Fill in every start and end time.'
  if (rules.some((r) => r.endTime <= r.startTime)) return 'Each end time must be after its start time.'
  if (rules.some((r) => minutes(r.endTime) - minutes(r.startTime) < slotMinutes)) {
    return `Each period must fit at least one ${slotMinutes} minute appointment.`
  }
  const sorted = rules.toSorted((a, b) => a.startTime.localeCompare(b.startTime))
  if (sorted.some((r, i) => i > 0 && r.startTime < sorted[i - 1]!.endTime)) return 'These periods overlap.'
}
