import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { setSession } from '../../auth/session'
import * as dates from '../../lib/dates'
import { makeSession, show, stubApi } from '../../test-utils'

const id = '7c1c9a52-0f5e-4a53-9f0b-0d6a3f1f2b11'
const provider = {
  id, businessName: 'Lotus Dental', description: 'Family dentist', timeZone: 'Asia/Kolkata', slotDurationMinutes: 30,
}
const page = (items: object[], number = 1, totalPages = 1) =>
  ({ items, page: number, pageSize: 12, totalCount: items.length, totalPages })

test('lists, searches and pages through providers', async () => {
  const api = stubApi({
    'GET /providers': (url) => url.searchParams.get('search') === 'zzz'
      ? [200, page([], 1, 0)]
      : [200, page([provider], Number(url.searchParams.get('page')), 2)],
  })
  const user = show('/')
  expect(await screen.findByRole('link', { name: 'Lotus Dental' })).toHaveAttribute('href', `/providers/${id}`)

  await user.click(screen.getByRole('button', { name: 'Next' }))
  expect(await screen.findByText('Page 2 of 2')).toBeVisible()

  await user.type(screen.getByRole('searchbox'), 'zzz{Enter}')
  expect(await screen.findByText(/No providers match “zzz”/)).toBeVisible()
  // A new search starts again from the first page.
  expect(new URL(api.requests('GET', '/providers').at(-1)!.url).searchParams.get('page')).toBe('1')

  await user.click(screen.getByRole('button', { name: 'Show all providers' }))
  expect(await screen.findByRole('link', { name: 'Lotus Dental' })).toBeVisible()
  expect(screen.getByRole('searchbox')).toHaveValue('')
})

test('offers a retry when the list fails to load', async () => {
  let ok = false
  stubApi({ 'GET /providers': () => ok ? [200, page([provider])] : [400, { status: 400, detail: 'Broken.' }] })
  const user = show('/')
  expect(await screen.findByRole('alert')).toHaveTextContent('Broken.')

  ok = true
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('link', { name: 'Lotus Dental' })).toBeVisible()
})

test('says when a provider does not exist', async () => {
  stubApi({ 'GET /providers/nope': [404, { status: 404 }] })
  show('/providers/nope')
  expect(await screen.findByRole('heading', { name: 'Provider not found' })).toBeVisible()
})

// The visitor is in New York, so an evening slot there is the next morning in Kolkata.
const zone = 'America/New_York'
const tomorrow = dates.addDays(new Date().toISOString().slice(0, 10), 1)
const slot = (time: string, available = true) => ({
  startAt: `${tomorrow}T${time}:00+00:00`, endAt: `${tomorrow}T${time}:00+00:00`, available,
})
const first = slot('03:30')
const second = slot('04:00')
const booked = slot('04:30', false)
const nameOf = (s: typeof first) => dates.formatTime(s.startAt, zone)
const confirmed = {
  id, providerId: id, providerName: 'Lotus Dental', customerId: id, customerName: 'Asha Rao',
  startAt: first.startAt, endAt: first.endAt, status: 'confirmed', createdAt: first.startAt,
}

function stubProvider(bookingReply: [number, unknown] = [201, confirmed]) {
  let taken = false
  return stubApi({
    [`GET /providers/${id}`]: [200, provider],
    [`GET /providers/${id}/slots`]: () => [200, [{ ...first, available: !taken }, second, booked]],
    'POST /bookings': () => {
      taken = true
      return bookingReply
    },
    'POST /auth/login': [200, makeSession()],
  })
}

beforeEach(() => {
  vi.spyOn(dates, 'localTimeZone').mockReturnValue(zone)
  return () => vi.restoreAllMocks()
})

test('books a slot and then stops offering it', async () => {
  setSession(makeSession())
  const api = stubProvider()
  const user = show(`/providers/${id}`)

  await user.click(await screen.findByRole('button', { name: nameOf(first) }))
  expect(screen.queryByRole('button', { name: nameOf(booked) })).not.toBeInTheDocument()
  // Both clocks are spelled out because they differ.
  expect(screen.getByText(/your time \(/)).toHaveTextContent(dates.formatDateTime(first.startAt, 'Asia/Kolkata'))

  await user.click(screen.getByRole('button', { name: 'Confirm booking' }))
  expect(await screen.findByText('Your booking is confirmed')).toBeVisible()
  expect(await api.requests('POST', '/bookings')[0]!.json()).toEqual({ providerId: id, startAt: first.startAt })
  await waitFor(() => expect(screen.queryByRole('button', { name: nameOf(first) })).not.toBeInTheDocument())
  expect(screen.getByRole('button', { name: nameOf(second) })).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Confirm booking' })).not.toBeInTheDocument()
})

test('refreshes the times when someone else booked first', async () => {
  setSession(makeSession())
  stubProvider([409, { status: 409, title: 'Conflict', detail: 'Slot is already booked.' }])
  const user = show(`/providers/${id}`)

  await user.click(await screen.findByRole('button', { name: nameOf(first) }))
  await user.click(screen.getByRole('button', { name: 'Confirm booking' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Slot is already booked.')
  await waitFor(() => expect(screen.queryByRole('button', { name: nameOf(first) })).not.toBeInTheDocument())
})

test('keeps the chosen time through login', async () => {
  stubProvider()
  const user = show(`/providers/${id}`)
  await user.click(await screen.findByRole('button', { name: nameOf(first) }))
  await user.click(screen.getByRole('link', { name: 'Log in to book' }))

  await user.type(screen.getByLabelText('Email'), 'asha@example.test')
  await user.type(screen.getByLabelText('Password'), 'long-enough')
  await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'Log in' }))

  expect(await screen.findByRole('button', { name: 'Confirm booking' })).toBeVisible()
  expect(screen.getByRole('button', { name: nameOf(first) })).toHaveAttribute('aria-pressed', 'true')
})

test('does not let providers book', async () => {
  setSession(makeSession('provider'))
  stubProvider()
  const user = show(`/providers/${id}`)
  await user.click(await screen.findByRole('button', { name: nameOf(first) }))
  expect(screen.getByText('Only customer accounts can book.')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Confirm booking' })).not.toBeInTheDocument()
})

test('asks for a week of dates in the provider’s time zone', async () => {
  const api = stubProvider()
  const user = show(`/providers/${id}`)
  await screen.findByRole('button', { name: nameOf(first) })
  expect(screen.getByRole('button', { name: 'Previous week' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Next week' }))

  const today = dates.dateIn(new Date(), 'Asia/Kolkata')
  await waitFor(() => expect(
    api.requests('GET', `/providers/${id}/slots`).map((r) => Object.fromEntries(new URL(r.url).searchParams)),
  ).toEqual([
    { from: today, to: dates.addDays(today, 6) },
    { from: dates.addDays(today, 7), to: dates.addDays(today, 13) },
  ]))
})
