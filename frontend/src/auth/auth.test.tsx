import { act, screen } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { expect, test, vi } from 'vitest'
import { api } from '../api/client'
import { makeSession, show, stubApi } from '../test-utils'
import { GuestOnly, RequireAuth } from './guards'
import { LoginPage } from './LoginPage'
import { getSession, setSession } from './session'

async function logIn(user: UserEvent) {
  await user.type(screen.getByLabelText('Email'), 'asha@example.test')
  await user.type(screen.getByLabelText('Password'), 'long-enough')
  await user.click(screen.getByRole('button', { name: 'Log in' }))
}

test('logs in, remembers the session, and logs out', async () => {
  const session = makeSession()
  const api = stubApi({ 'POST /auth/login': [200, session] })
  const user = show('/login')
  await logIn(user)

  expect(await screen.findByText('Asha Rao')).toBeVisible()
  expect(screen.getByRole('heading', { name: 'Find a provider' })).toBeVisible()
  expect(await api.requests('POST', '/auth/login')[0]!.json()).toEqual({ email: 'asha@example.test', password: 'long-enough' })
  expect(JSON.parse(localStorage.getItem('booking.session')!)).toEqual(session)

  await user.click(screen.getByRole('button', { name: 'Log out' }))
  expect(screen.getByRole('link', { name: 'Log in' })).toBeVisible()
  expect(localStorage.getItem('booking.session')).toBeNull()
})

test('shows why a login failed', async () => {
  stubApi({ 'POST /auth/login': [401, { status: 401, title: 'Unauthorized', detail: 'Invalid email or password.' }] })
  await logIn(show('/login'))
  expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.')
})

test('explains when the server cannot be reached', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
  await logIn(show('/login'))
  expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach the server")
})

async function register(user: UserEvent) {
  await user.click(screen.getByRole('radio', { name: /Provider/ }))
  await user.type(screen.getByLabelText('Full name'), 'Asha Rao')
  await user.type(screen.getByLabelText('Email'), 'asha@example.test')
  await user.type(screen.getByLabelText('Password'), 'long-enough')
  await user.click(screen.getByRole('button', { name: 'Create account' }))
}

test('registers a provider and starts their setup', async () => {
  const api = stubApi({
    'POST /auth/register': [201, makeSession('provider')],
    'GET /providers/me': [404, { status: 404 }],
  })
  await register(show('/register'))

  expect(await screen.findByRole('heading', { name: 'Set up your business' })).toBeVisible()
  expect(await api.requests('POST', '/auth/register')[0]!.json()).toEqual({
    email: 'asha@example.test', password: 'long-enough', fullName: 'Asha Rao', role: 'provider',
  })
})

test('shows server validation messages next to their fields', async () => {
  stubApi({
    'POST /auth/register': [400, { status: 400, title: 'Validation failed', errors: { FullName: ['Name is too long.'] } }],
  })
  await register(show('/register'))

  expect(await screen.findByRole('alert')).toHaveTextContent('Please fix the highlighted fields.')
  expect(screen.getByLabelText('Full name')).toHaveAccessibleDescription('Name is too long.')
  expect(screen.getByLabelText('Full name')).toBeInvalid()
})

const guarded = (
  <Routes>
    <Route path="/" element="home" />
    <Route path="/login" element={<GuestOnly><LoginPage /></GuestOnly>} />
    <Route path="/schedule" element={<RequireAuth role="provider">schedule</RequireAuth>} />
  </Routes>
)

test('returns to the requested page after login', async () => {
  stubApi({ 'POST /auth/login': [200, makeSession('provider')] })
  await logIn(show('/schedule', guarded))
  expect(await screen.findByText('schedule')).toBeVisible()
})

test('keeps out users with the wrong role', () => {
  setSession(makeSession('customer'))
  show('/schedule', guarded)
  expect(screen.getByText('home')).toBeVisible()
})

test('sends the token, and signs out when the API rejects it', async () => {
  setSession(makeSession())
  const stub = stubApi({ 'GET /auth/me': [401, { status: 401 }] })
  await api.GET('/auth/me')
  expect(stub.requests('GET', '/auth/me')[0]!.headers.get('Authorization')).toBe('Bearer test-token')
  expect(getSession()).toBeNull()
})

test('signs out when the token expires', () => {
  vi.useFakeTimers()
  try {
    setSession(makeSession('customer', 60_000))
    act(() => vi.advanceTimersByTime(59_000))
    expect(getSession()).not.toBeNull()
    act(() => vi.advanceTimersByTime(1_000))
    expect(getSession()).toBeNull()
  } finally {
    vi.useRealTimers()
  }
})
