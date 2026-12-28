import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { type Role, useSession } from './session'

/** Shows a page only to signed-in users, optionally of one role. */
export function RequireAuth({ role, children }: { role?: Role; children: ReactNode }) {
  const session = useSession()
  const location = useLocation()

  if (!session) return <Navigate to="/login" replace state={{ from: location }} />
  if (role && session.user.role !== role) return <Navigate to="/" replace />
  return children
}

/** Login and register: once signed in, go back to the page the user came from. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const session = useSession()
  const location = useLocation()

  if (!session) return children
  const home = session.user.role === 'provider' ? '/provider/schedule' : '/'
  return <Navigate to={location.state?.from ?? home} replace />
}
