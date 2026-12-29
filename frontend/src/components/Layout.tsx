import { Link, Outlet } from 'react-router'
import { setSession, useSession } from '../auth/session'

export function Layout() {
  const session = useSession()

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <nav aria-label="Main" className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 sm:gap-x-5 px-4 py-3">
          {/* A provider's links don't fit beside the name on a phone, so they get their own row. */}
          <Link to="/" className={`mr-auto font-semibold text-teal-900 ${session?.user.role === 'provider' ? 'w-full sm:w-auto' : ''}`}>Booking Platform</Link>
          {session ? (
            <>
              {session.user.role === 'customer' && (
                <Link to="/bookings" className="text-sm font-medium hover:underline">My bookings</Link>
              )}
              {session.user.role === 'provider' && (
                <>
                  <Link to="/provider/schedule" className="text-sm font-medium hover:underline">Schedule</Link>
                  <Link to="/provider/availability" className="text-sm font-medium hover:underline">Hours</Link>
                  <Link to="/provider/profile" className="text-sm font-medium hover:underline">Business</Link>
                </>
              )}
              <span className="hidden min-w-0 truncate sm:inline text-sm text-stone-600">{session.user.fullName}</span>
              <button type="button" onClick={() => setSession(null)} className="cursor-pointer text-sm font-medium hover:underline">
                Log out
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="text-sm font-medium hover:underline">Log in</Link>
              <Link to="/register" className="text-sm font-medium hover:underline">Register</Link>
            </>
          )}
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-10">
        <Outlet />
      </main>
    </div>
  )
}
