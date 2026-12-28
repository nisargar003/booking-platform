import { expect, test } from 'vitest'
import { addDays, dateIn, sameClock } from './dates'

test('finds the calendar date in a time zone', () => {
  expect(dateIn('2027-01-04T20:00:00Z', 'Asia/Kolkata')).toBe('2027-01-05')
  expect(dateIn('2027-01-04T02:00:00Z', 'America/New_York')).toBe('2027-01-03')
})

test('adds days across a year end', () => {
  expect(addDays('2026-12-28', 7)).toBe('2027-01-04')
})

test('compares clocks rather than zone names', () => {
  const instant = '2027-01-04T03:30:00Z'
  expect(sameClock(instant, 'Asia/Kolkata', 'Asia/Calcutta')).toBe(true)
  expect(sameClock(instant, 'Asia/Kolkata', 'UTC')).toBe(false)
})
