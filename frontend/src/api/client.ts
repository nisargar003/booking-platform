import createClient from 'openapi-fetch'
import { getSession, setSession } from '../auth/session'
import type { paths } from './schema'

export const api = createClient<paths>({
  baseUrl: import.meta.env.VITE_API_URL ?? 'http://localhost:5080/api',
  fetch: (request) => globalThis.fetch(request),
})

api.use({
  onRequest({ request }) {
    const session = getSession()
    if (session) request.headers.set('Authorization', `Bearer ${session.token}`)
    return request
  },
  onResponse({ request, response }) {
    // Sign out only if the rejected token is still the current one.
    const session = getSession()
    if (response.status === 401 && session &&
        request.headers.get('Authorization') === `Bearer ${session.token}`) {
      setSession(null)
    }
  },
})
