import { expect, test } from 'vitest'
import { dayError } from './hours'

const day = (...periods: [string, string][]) =>
  periods.map(([startTime, endTime]) => ({ dayOfWeek: 1, startTime, endTime }))

test('accepts closed days and separate or touching periods in any order', () => {
  expect(dayError([], 30)).toBeUndefined()
  expect(dayError(day(['13:00', '17:00'], ['09:00', '12:00'], ['12:00', '13:00']), 30)).toBeUndefined()
})

test.each([
  [day(['09:00', '']), 'Fill in'],
  [day(['10:00', '10:00']), 'after its start'],
  [day(['09:00', '09:20']), 'at least one 30 minute'],
  [day(['12:00', '14:00'], ['09:00', '12:30']), 'overlap'],
])('rejects %j', (rules, message) => {
  expect(dayError(rules, 30)).toContain(message)
})
