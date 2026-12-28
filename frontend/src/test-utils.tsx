import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { vi } from 'vitest'
import { createQueryClient } from './api/queryClient'
import type { Role, Session } from './auth/session'
import { AppRoutes } from './routes'

export function makeSession(role: Role = 'customer', lifetimeMs = 7_200_000): Session {
  return {
    token: 'test-token',
    expiresAt: new Date(Date.now() + lifetimeMs).toISOString(),
    user: { id: crypto.randomUUID(), email: 'asha@example.test', fullName: 'Asha Rao', role },
  }
}

type Reply = [status: number, body: unknown]

/** Fakes the API. Keys look like "GET /providers"; the provider list is empty unless given. */
export function stubApi(replies: Record<string, Reply | ((url: URL) => Reply)>) {
  const all: typeof replies = {
    'GET /providers': [200, { items: [], page: 1, pageSize: 12, totalCount: 0, totalPages: 0 }],
    ...replies,
  }
  const fetch = vi.fn(async (request: Request) => {
    const url = new URL(request.url)
    const key = `${request.method} ${url.pathname.replace(/^\/api/, '')}`
    const reply = all[key]
    if (!reply) throw new Error(`Unexpected request: ${key}`)
    const [status, body] = typeof reply === 'function' ? reply(url) : reply
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': status < 400 ? 'application/json' : 'application/problem+json' },
    })
  })
  vi.stubGlobal('fetch', fetch)
  return {
    requests: (method: string, path: string) => fetch.mock.calls
      .map(([request]) => request)
      .filter((r) => r.method === method && new URL(r.url).pathname === `/api${path}`),
  }
}

export function show(path: string, routes: ReactElement = <AppRoutes />) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[path]}>{routes}</MemoryRouter>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}
