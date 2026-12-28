import { useSyncExternalStore } from 'react'
import type { components } from '../api/schema'

export type Session = components['schemas']['AuthResponse']
export type Role = Session['user']['role']

const KEY = 'booking.session'
const listeners = new Set<() => void>()
let current = read()
let expiryTimer: ReturnType<typeof setTimeout> | undefined
scheduleExpiry()

function read(): Session | null {
  try {
    const session = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null
    return session && Date.parse(session.expiresAt) > Date.now() ? session : null
  } catch {
    return null
  }
}

function update(session: Session | null) {
  current = session
  scheduleExpiry()
  listeners.forEach((notify) => notify())
}

function scheduleExpiry() {
  clearTimeout(expiryTimer)
  if (current) {
    expiryTimer = setTimeout(() => setSession(null), Date.parse(current.expiresAt) - Date.now())
  }
}

export function getSession() {
  return current
}

export function setSession(session: Session | null) {
  if (session) localStorage.setItem(KEY, JSON.stringify(session))
  else localStorage.removeItem(KEY)
  update(session)
}

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

// Logging in or out in one tab applies to the others. A null key means storage was cleared.
window.addEventListener('storage', (event) => {
  if (event.key === KEY || event.key === null) update(read())
})

export function useSession() {
  return useSyncExternalStore(subscribe, getSession)
}
