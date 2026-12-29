import { screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { setSession } from '../../auth/session'
import { makeSession, show, stubApi } from '../../test-utils'

const id = '3f0f7c1e-52a5-4c0e-8a51-6a4c2f9d7e10'
const HOUR = 3_600_000
const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString()

const makeBooking = (startsInHours = 48) => ({
  id, providerId: 'p1', providerName: 'Lotus Dental', customerId: 'c1', customerName: 'Asha Rao',
  startAt: at(startsInHours), endAt: at(startsInHours + 0.5), status: 'confirmed', createdAt: at(-72), cancelledAt: null as string | null,
})
const page = (items: object[], number = 1, totalCount = items.length) =>
  ({ items, page: number, pageSize: 20, totalCount, totalPages: Math.ceil(totalCount / 20) })

const detailUrl = `/bookings/${id}`
const cancelButton = () => screen.queryByRole('button', { name: 'Cancel booking' })

test('asks for upcoming, past and cancelled bookings', async () => {
  setSession(makeSession())
  const api = stubApi({
    'GET /bookings': (url) => url.searchParams.has('from') ? [200, page([makeBooking()])] : [200, page([])],
  })
  const user = show('/')
  await user.click(screen.getByRole('link', { name: 'My bookings' }))
  expect(await screen.findByRole('link', { name: 'Lotus Dental' })).toHaveAttribute('href', detailUrl)

  await user.click(screen.getByRole('link', { name: 'Past' }))
  expect(await screen.findByText('You have no past bookings.')).toBeVisible()
  expect(screen.getByRole('link', { name: 'Past' })).toHaveAttribute('aria-current', 'page')
  await user.click(screen.getByRole('link', { name: 'Cancelled' }))
  expect(await screen.findByText('You have no cancelled bookings.')).toBeVisible()

  const queries = api.requests('GET', '/bookings').map((r) => new URL(r.url).searchParams)
  expect(queries.map((q) => [q.get('status'), q.has('from'), q.has('to')])).toEqual([
    ['confirmed', true, false],
    ['confirmed', false, true],
    ['cancelled', false, false],
  ])
})

test('pages through bookings within a view', async () => {
  setSession(makeSession())
  const api = stubApi({
    'GET /bookings': (url) => [200, page([makeBooking()], Number(url.searchParams.get('page')), 21)],
  })
  const user = show('/bookings?view=past')
  await user.click(await screen.findByRole('button', { name: 'Next' }))
  expect(await screen.findByText('Page 2 of 2')).toBeVisible()
  const last = new URL(api.requests('GET', '/bookings').at(-1)!.url).searchParams
  expect([last.get('page'), last.has('to')]).toEqual(['2', true])
})

test('cancels a booking after asking', async () => {
  setSession(makeSession())
  let booking = makeBooking()
  const api = stubApi({
    [`GET ${detailUrl}`]: () => [200, booking],
    [`POST ${detailUrl}/cancel`]: () => {
      booking = { ...booking, status: 'cancelled', cancelledAt: at(0) }
      return [200, booking]
    },
  })
  const user = show(detailUrl)
  expect(await screen.findByRole('heading', { name: 'Lotus Dental' })).toBeVisible()
  expect(screen.getByText('Confirmed')).toBeVisible()

  await user.click(cancelButton()!)
  await user.click(screen.getByRole('button', { name: 'Keep booking' }))
  expect(api.requests('POST', `${detailUrl}/cancel`)).toHaveLength(0)

  await user.click(cancelButton()!)
  await user.click(screen.getByRole('button', { name: 'Yes, cancel it' }))
  expect(await screen.findByRole('status')).toHaveTextContent('The booking has been cancelled.')
  expect(screen.getByText('Cancelled on')).toBeVisible()
  expect(cancelButton()).not.toBeInTheDocument()
})

test('shows the real state when it was already cancelled elsewhere', async () => {
  setSession(makeSession())
  let booking = makeBooking()
  stubApi({
    [`GET ${detailUrl}`]: () => [200, booking],
    [`POST ${detailUrl}/cancel`]: () => {
      booking = { ...booking, status: 'cancelled', cancelledAt: at(-1) }
      return [409, { status: 409, detail: 'Booking is already cancelled.' }]
    },
  })
  const user = show(detailUrl)
  await screen.findByRole('heading', { name: 'Lotus Dental' })
  await user.click(cancelButton()!)
  await user.click(screen.getByRole('button', { name: 'Yes, cancel it' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Booking is already cancelled.')
  expect(await screen.findByText('Cancelled on')).toBeVisible()
  expect(cancelButton()).not.toBeInTheDocument()
})

test('does not offer to cancel a booking that has started', async () => {
  setSession(makeSession())
  stubApi({ [`GET ${detailUrl}`]: [200, makeBooking(-1)] })
  show(detailUrl)
  await screen.findByRole('heading', { name: 'Lotus Dental' })
  expect(cancelButton()).not.toBeInTheDocument()
})

test.each([403, 404])('hides a booking the API refuses with %i', async (status) => {
  setSession(makeSession())
  stubApi({ [`GET ${detailUrl}`]: [status, { status }] })
  show(detailUrl)
  expect(await screen.findByRole('heading', { name: 'Booking not found' })).toBeVisible()
})

test('requires a customer login for the list', async () => {
  stubApi({})
  show('/bookings')
  expect(screen.getByRole('heading', { name: 'Hello again' })).toBeVisible()
})

test('sends providers away from the customer list', () => {
  setSession(makeSession('provider'))
  stubApi({})
  show('/bookings')
  expect(screen.getByRole('heading', { name: 'Find a provider' })).toBeVisible()
  expect(screen.queryByRole('link', { name: 'My bookings' })).not.toBeInTheDocument()
})
