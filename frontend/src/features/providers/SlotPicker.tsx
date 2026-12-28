import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useSearchParams } from 'react-router'
import { api } from '../../api/client'
import { errorMessage, unwrap } from '../../api/errors'
import type { components } from '../../api/schema'
import { useSession } from '../../auth/session'
import { FormError } from '../../components/form'
import { LoadError } from '../../components/LoadError'
import { primaryButton, secondaryButton } from '../../components/styles'
import { addDays, dateIn, formatDateTime, formatDay, formatTime, localTimeZone, sameClock } from '../../lib/dates'

type Provider = components['schemas']['Provider']
type Slot = components['schemas']['Slot']

const MAX_WEEK = 52

/** Shows free times a week at a time, in the visitor's time zone, and books one. */
export function SlotPicker({ provider }: { provider: Provider }) {
  const session = useSession()
  const location = useLocation()
  const queryClient = useQueryClient()
  const zone = localTimeZone()

  // Kept in the URL so that the chosen time survives logging in.
  const [params, setParams] = useSearchParams()
  const week = Math.min(MAX_WEEK, Math.max(0, Math.trunc(Number(params.get('week'))) || 0))
  const chosen = params.get('slot')

  // The API reads these dates in the provider's time zone.
  const from = addDays(dateIn(new Date(), provider.timeZone), week * 7)
  const to = addDays(from, 6)
  const slots = useQuery({
    queryKey: ['slots', provider.id, from],
    queryFn: () => unwrap(api.GET('/providers/{providerId}/slots', {
      params: { path: { providerId: provider.id }, query: { from, to } },
    })),
  })

  const booking = useMutation({
    mutationFn: (startAt: string) =>
      unwrap(api.POST('/bookings', { body: { providerId: provider.id, startAt } })),
    onSettled: () => {
      show(week)
      return queryClient.invalidateQueries({ queryKey: ['slots', provider.id] })
    },
  })

  function show(nextWeek: number, slot?: string) {
    const next = new URLSearchParams()
    if (nextWeek > 0) next.set('week', String(nextWeek))
    if (slot) next.set('slot', slot)
    setParams(next, { replace: true })
  }

  function choose(nextWeek: number, slot?: string) {
    booking.reset()
    show(nextWeek, slot)
  }

  const free = slots.data?.filter((slot) => slot.available) ?? []
  const days = Map.groupBy(free, (slot) => dateIn(slot.startAt, zone))
  const selected = free.find((slot) => slot.startAt === chosen)
  const isCustomer = session?.user.role === 'customer'

  const describe = (instant: string) =>
    sameClock(instant, zone, provider.timeZone)
      ? formatDateTime(instant, zone)
      : `${formatDateTime(instant, zone)} your time (${formatDateTime(instant, provider.timeZone)} in ${provider.timeZone})`

  return (
    <section aria-labelledby="times" className="mt-8">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="times" className="mr-auto text-lg font-semibold">Choose a time</h2>
        <button type="button" className={secondaryButton} disabled={week === 0 || booking.isPending} onClick={() => choose(week - 1)}>Previous week</button>
        <button type="button" className={secondaryButton} disabled={week === MAX_WEEK || booking.isPending} onClick={() => choose(week + 1)}>Next week</button>
      </div>
      <p className="mt-1 text-sm text-stone-600">Times are shown in your time zone ({zone}).</p>

      {slots.isPending && <p role="status" className="mt-6 text-stone-600">Loading times…</p>}
      {slots.error && <LoadError error={slots.error} onRetry={() => slots.refetch()} />}
      {slots.isSuccess && free.length === 0 && <p className="mt-6">No free times this week. Try the next week.</p>}

      {!slots.error && [...days].map(([date, daySlots]) => (
        <div key={date} className="mt-6">
          <h3 className="font-medium">{formatDay(daySlots[0]!.startAt, zone)}</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {daySlots.map((slot: Slot) => (
              <li key={slot.startAt}>
                <button
                  type="button"
                  aria-pressed={slot === selected}
                  disabled={booking.isPending}
                  onClick={() => choose(week, slot.startAt)}
                  className={`${secondaryButton} min-w-24 aria-pressed:border-teal-800 aria-pressed:bg-teal-800 aria-pressed:text-white`}
                >
                  {formatTime(slot.startAt, zone)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {/* Stays on screen, so the result is visible from any slot in the list. */}
      <div className="sticky bottom-4 mt-8 rounded-lg shadow-lg">
        {booking.data && (
          <div role="status" className="rounded-lg border border-teal-700 bg-teal-50 p-4">
            <p className="font-semibold text-teal-900">Your booking is confirmed</p>
            <p>{describe(booking.data.startAt)}</p>
            <Link to={`/bookings/${booking.data.id}`} className="mt-1 inline-block font-medium text-teal-800 underline">View booking</Link>
          </div>
        )}
        <FormError message={booking.error ? errorMessage(booking.error) : undefined} />
        {selected && !slots.error && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-stone-300 bg-white p-4">
            <p className="mr-auto">{describe(selected.startAt)}</p>
            {isCustomer ? (
              <button type="button" className={primaryButton} disabled={booking.isPending} onClick={() => booking.mutate(selected.startAt)}>
                {booking.isPending ? 'Booking…' : 'Confirm booking'}
              </button>
            ) : session ? (
              <p className="text-sm text-stone-600">Only customer accounts can book.</p>
            ) : (
              <Link to="/login" state={{ from: location }} className={primaryButton}>Log in to book</Link>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
