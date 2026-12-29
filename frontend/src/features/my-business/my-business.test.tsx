import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, expect, test } from 'vitest'
import { setSession } from '../../auth/session'
import { formatDateTime } from '../../lib/dates'
import { makeSession, show, stubApi } from '../../test-utils'

const provider = {
  id: 'p1', businessName: 'Lotus Dental', description: null, timeZone: 'Pacific/Auckland', slotDurationMinutes: 30,
}
const noProfile: [number, unknown] = [404, { status: 404 }]
const mine = { 'GET /providers/me': [200, provider] as [number, unknown] }

beforeEach(() => setSession(makeSession('provider')))

test('a new provider creates a profile and goes on to their hours', async () => {
  let created = false
  const api = stubApi({
    'GET /providers/me': () => created ? [200, provider] : noProfile,
    'POST /providers': () => {
      created = true
      return [201, provider]
    },
    'GET /providers/p1/availability': [200, []],
  })
  const user = show('/provider/schedule')
  await user.type(await screen.findByLabelText('Business name'), 'Lotus Dental')
  await user.selectOptions(screen.getByLabelText('Time zone'), 'Pacific/Auckland')
  await user.clear(screen.getByLabelText('Appointment length (minutes)'))
  await user.type(screen.getByLabelText('Appointment length (minutes)'), '45')
  await user.click(screen.getByRole('button', { name: 'Create profile' }))

  expect(await screen.findByRole('heading', { name: 'Weekly hours' })).toBeVisible()
  expect(await api.requests('POST', '/providers')[0]!.json()).toEqual({
    businessName: 'Lotus Dental', timeZone: 'Pacific/Auckland', slotDurationMinutes: 45,
  })
})

test('shows setup errors next to their fields', async () => {
  stubApi({
    'GET /providers/me': noProfile,
    'POST /providers': [400, { status: 400, errors: { TimeZone: ['Must be an IANA time zone name.'] } }],
  })
  const user = show('/provider/setup')
  await user.type(await screen.findByLabelText('Business name'), 'Lotus Dental')
  await user.click(screen.getByRole('button', { name: 'Create profile' }))
  expect(await screen.findByText('Must be an IANA time zone name.')).toBeVisible()
  expect(screen.getByLabelText('Time zone')).toBeInvalid()
  expect(screen.getByLabelText('Business name')).toHaveValue('Lotus Dental')
})

test('a provider with a profile skips setup', async () => {
  stubApi({ ...mine, 'GET /bookings': [200, { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 }] })
  show('/provider/setup')
  expect(await screen.findByRole('heading', { name: 'Schedule' })).toBeVisible()
  expect(await screen.findByRole('link', { name: 'Check your weekly hours' })).toBeVisible()
})

test('edits the business profile', async () => {
  let saved = { ...provider, description: 'Teeth' }
  const api = stubApi({
    'GET /providers/me': () => [200, saved],
    'PUT /providers/p1': () => {
      saved = { ...saved, businessName: 'Lotus Smiles' }
      return [200, saved]
    },
  })
  const user = show('/provider/profile')
  const name = await screen.findByLabelText('Business name')
  expect(name).toHaveValue('Lotus Dental')
  expect(screen.getByLabelText('Description (optional)')).toHaveValue('Teeth')
  expect(screen.getByLabelText('Time zone')).toHaveValue('Pacific/Auckland')
  expect(screen.getByLabelText('Appointment length (minutes)')).toHaveValue(30)

  await user.clear(name)
  await user.type(name, 'Lotus Smiles')
  await user.clear(screen.getByLabelText('Description (optional)'))
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByRole('status')).toHaveTextContent('Your changes are saved.')
  expect(await api.requests('PUT', '/providers/p1')[0]!.json()).toEqual({
    businessName: 'Lotus Smiles', timeZone: 'Pacific/Auckland', slotDurationMinutes: 30,
  })

  // The message goes away once there are new unsaved changes.
  await user.type(name, '!')
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

test('keeps unsaved profile changes when saving fails', async () => {
  stubApi({
    ...mine,
    'PUT /providers/p1': [400, { status: 400, errors: { TimeZone: ['Must be an IANA time zone name.'] } }],
  })
  const user = show('/provider/profile')
  await user.type(await screen.findByLabelText('Business name'), ' Two')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByText('Must be an IANA time zone name.')).toBeVisible()
  expect(screen.getByLabelText('Business name')).toHaveValue('Lotus Dental Two')
})

test('edits and saves weekly hours', async () => {
  const saved = [
    { dayOfWeek: 1, startTime: '09:00', endTime: '12:00' },
    { dayOfWeek: 2, startTime: '09:00', endTime: '17:00' },
  ]
  const expected = [saved[0], { dayOfWeek: 1, startTime: '13:00', endTime: '18:00' }]
  const api = stubApi({
    ...mine,
    'GET /providers/p1/availability': [200, saved],
    'PUT /providers/p1/availability': [200, expected],
  })
  const user = show('/provider/availability')
  await user.click(await screen.findByRole('button', { name: 'Remove Tuesday' }))
  expect(within(screen.getByRole('group', { name: 'Tuesday' })).getByText('Closed')).toBeVisible()

  // The new period starts where Monday's last one ends, and needs an end time.
  await user.click(screen.getByRole('button', { name: 'Add hours on Monday' }))
  expect(screen.getByLabelText('Monday period 2 start')).toHaveValue('12:00')
  await user.click(screen.getByRole('button', { name: 'Save hours' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Fill in every start and end time.')
  expect(api.requests('PUT', '/providers/p1/availability')).toHaveLength(0)

  fireEvent.change(screen.getByLabelText('Monday period 2 start'), { target: { value: '13:00' } })
  fireEvent.change(screen.getByLabelText('Monday period 2 end'), { target: { value: '18:00' } })
  await user.click(screen.getByRole('button', { name: 'Save hours' }))
  expect(await screen.findByRole('status')).toHaveTextContent('Your hours are saved.')
  expect(await api.requests('PUT', '/providers/p1/availability')[0]!.json()).toEqual(expected)
})

test('keeps unsaved hours when saving fails', async () => {
  stubApi({
    ...mine,
    'GET /providers/p1/availability': [200, []],
    'PUT /providers/p1/availability': [400, { status: 400, detail: 'Rules on the same day must not overlap.' }],
  })
  const user = show('/provider/availability')
  await user.click(await screen.findByRole('button', { name: 'Add hours on Friday' }))
  await user.click(screen.getByRole('button', { name: 'Save hours' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('must not overlap')
  expect(screen.getByLabelText('Friday start')).toHaveValue('09:00')
})

test('shows appointments by customer, in the business’s time zone', async () => {
  const startAt = new Date(Date.now() + 172_800_000).toISOString()
  const booking = {
    id: 'b1', providerId: 'p1', providerName: 'Lotus Dental', customerId: 'c1', customerName: 'Ravi Nair',
    startAt, endAt: startAt, status: 'confirmed', createdAt: startAt, cancelledAt: null,
  }
  stubApi({
    ...mine,
    'GET /bookings': [200, { items: [booking], page: 1, pageSize: 20, totalCount: 1, totalPages: 1 }],
    'GET /bookings/b1': [200, booking],
  })
  const user = show('/provider/schedule')
  const when = formatDateTime(startAt, 'Pacific/Auckland')
  await screen.findByRole('link', { name: 'Ravi Nair' })
  expect(screen.getByText(when)).toBeVisible()

  await user.click(screen.getByRole('link', { name: 'Ravi Nair' }))
  expect(await screen.findByRole('heading', { name: 'Ravi Nair' })).toBeVisible()
  expect(screen.getByText('Pacific/Auckland')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Cancel booking' })).toBeVisible()
  expect(within(screen.getByRole('main')).getByRole('link', { name: 'Schedule' })).toHaveAttribute('href', '/provider/schedule')
})

test('keeps customers out of the provider pages', () => {
  setSession(makeSession('customer'))
  stubApi({})
  show('/provider/availability')
  expect(screen.getByRole('heading', { name: 'Find a provider' })).toBeVisible()
})
