import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api } from '../../api/client'
import { unwrap } from '../../api/errors'
import type { components } from '../../api/schema'
import { LoadError } from '../../components/LoadError'
import { Pager } from '../../components/Pager'
import { formatDateTime } from '../../lib/dates'

const views = {
  upcoming: { label: 'Upcoming', empty: 'You have no upcoming bookings.' },
  past: { label: 'Past', empty: 'You have no past bookings.' },
  cancelled: { label: 'Cancelled', empty: 'You have no cancelled bookings.' },
}
type View = keyof typeof views

function filterFor(view: View) {
  const now = new Date().toISOString()
  switch (view) {
    case 'upcoming': return { status: 'confirmed', from: now } as const
    case 'past': return { status: 'confirmed', to: now } as const
    case 'cancelled': return { status: 'cancelled' } as const
  }
}

type Props = {
  title: string
  zone: string
  zoneNote: string
  /** The other person's name, as the viewer knows them. */
  nameOf: (booking: components['schemas']['Booking']) => string
  whenNothingUpcoming: ReactNode
}

/** The signed-in user's bookings; the API returns a customer's own or a provider's appointments. */
export function BookingList({ title, zone, zoneNote, nameOf, whenNothingUpcoming }: Props) {
  const [params, setParams] = useSearchParams()
  const requested = params.get('view') ?? ''
  const view: View = Object.hasOwn(views, requested) ? (requested as View) : 'upcoming'
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1)

  const bookings = useQuery({
    queryKey: ['bookings', view, page],
    queryFn: () => unwrap(api.GET('/bookings', { params: { query: { page, ...filterFor(view) } } })),
    // Keep the old page while the next loads, but never show one view's bookings under another.
    placeholderData: (previous, query) => query?.queryKey[1] === view ? keepPreviousData(previous) : undefined,
  })
  const data = bookings.data

  return (
    <>
      <h1 className="text-2xl font-semibold">{title}</h1>
      <nav aria-label="Booking views" className="mt-4 flex gap-5 border-b border-stone-300">
        {Object.entries(views).map(([key, { label }]) => (
          <Link
            key={key}
            to={`?view=${key}`}
            aria-current={key === view ? 'page' : undefined}
            className="-mb-px border-b-2 border-transparent py-2 font-medium text-stone-600 hover:text-stone-900 aria-[current=page]:border-teal-800 aria-[current=page]:text-teal-900"
          >
            {label}
          </Link>
        ))}
      </nav>

      {bookings.isPending && <p role="status" className="mt-6 text-stone-600">Loading bookings…</p>}
      {bookings.error && <LoadError error={bookings.error} onRetry={() => bookings.refetch()} />}

      {data && !bookings.error && (
        <div aria-busy={bookings.isPlaceholderData} className="mt-6 aria-busy:opacity-60">
          {data.items.length === 0 ? (
            <p>
              {data.totalCount > 0 ? 'There are no more bookings.' : views[view].empty}{' '}
              {data.totalCount > 0
                ? <Link to={`?view=${view}`} className="font-medium text-teal-800 underline">Go to the first page</Link>
                : view === 'upcoming' && whenNothingUpcoming}
            </p>
          ) : (
            <>
              <p className="text-sm text-stone-600">{zoneNote}</p>
              <ul className="mt-3 divide-y divide-stone-200 rounded-lg border border-stone-300 bg-white">
                {data.items.map((booking) => (
                  <li key={booking.id} className="relative p-4 hover:bg-stone-50">
                    <Link to={`/bookings/${booking.id}`} className="font-semibold wrap-anywhere after:absolute after:inset-0">
                      {nameOf(booking)}
                    </Link>
                    <p className="text-stone-700">{formatDateTime(booking.startAt, zone)}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
          <Pager
            page={page}
            totalPages={data.totalPages}
            onChange={(next) => setParams({ view, page: String(next) })}
          />
        </div>
      )}
    </>
  )
}
