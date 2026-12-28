import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { api } from '../../api/client'
import { ApiError, errorMessage, unwrap } from '../../api/errors'
import type { components } from '../../api/schema'
import { useSession } from '../../auth/session'
import { FormError } from '../../components/form'
import { LoadError } from '../../components/LoadError'
import { NotFoundPage } from '../../components/NotFoundPage'
import { dangerButton, secondaryButton } from '../../components/styles'
import { formatDateTime, formatTime, localTimeZone } from '../../lib/dates'
import { useMyProvider } from '../my-business/myProvider'

type Booking = components['schemas']['Booking']

export function BookingPage() {
  const bookingId = useParams().bookingId!
  const isProvider = useSession()?.user.role === 'provider'
  const myProvider = useMyProvider(isProvider)
  const booking = useQuery({
    queryKey: ['booking', bookingId],
    queryFn: () => unwrap(api.GET('/bookings/{bookingId}', { params: { path: { bookingId } } })),
  })

  if (booking.isPending || (isProvider && myProvider.isPending)) return <p role="status" className="text-stone-600">Loading booking…</p>
  if (booking.error instanceof ApiError && [403, 404].includes(booking.error.status)) {
    return <NotFoundPage title="Booking not found" />
  }
  if (!booking.data) return <LoadError error={booking.error!} onRetry={() => booking.refetch()} />
  // Providers think in their business's time zone, wherever they are.
  const zone = myProvider.data?.timeZone ?? localTimeZone()
  return <BookingDetails key={bookingId} booking={booking.data} zone={zone} isCustomer={!isProvider} />
}

function BookingDetails({ booking, zone, isCustomer }: { booking: Booking; zone: string; isCustomer: boolean }) {
  const cancelled = booking.status === 'cancelled'
  const started = Date.parse(booking.startAt) <= Date.now()

  const details = [
    ['Date and time', `${formatDateTime(booking.startAt, zone)} – ${formatTime(booking.endAt, zone)}`],
    ['Time zone', zone],
    isCustomer ? ['Customer', booking.customerName] : ['Provider', booking.providerName],
    ['Status', cancelled ? 'Cancelled' : 'Confirmed'],
    ['Booked on', formatDateTime(booking.createdAt, zone)],
    ...(booking.cancelledAt ? [['Cancelled on', formatDateTime(booking.cancelledAt, zone)]] : []),
  ]

  return (
    <>
      <Link to={isCustomer ? '/bookings' : '/provider/schedule'} className="text-sm text-teal-800 underline">
        {isCustomer ? 'My bookings' : 'Schedule'}
      </Link>
      <h1 className="mt-3 text-2xl font-semibold wrap-anywhere">{isCustomer ? booking.providerName : booking.customerName}</h1>
      <dl className="mt-5 grid gap-x-8 gap-y-1 sm:grid-cols-[max-content_1fr] sm:gap-y-3">
        {details.map(([label, value]) => (
          <div key={label} className="mb-3 sm:contents">
            <dt className="text-sm text-stone-600 sm:text-base">{label}</dt>
            <dd className="wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      <CancelBooking booking={booking} canCancel={!cancelled && !started} />
      {isCustomer && (
        <p className="mt-6">
          <Link to={`/providers/${booking.providerId}`} className="font-medium text-teal-800 underline">
            Book another time with this provider
          </Link>
        </p>
      )}
    </>
  )
}

function CancelBooking({ booking, canCancel }: { booking: Booking; canCancel: boolean }) {
  const queryClient = useQueryClient()
  const [asking, setAsking] = useState(false)
  const cancel = useMutation({
    mutationFn: () => unwrap(api.POST('/bookings/{bookingId}/cancel', {
      params: { path: { bookingId: booking.id } },
    })),
    onSuccess: (updated) => {
      queryClient.setQueryData(['booking', booking.id], updated)
      queryClient.removeQueries({ queryKey: ['bookings'] })
    },
    // It may have been cancelled elsewhere, so show its real state.
    onError: () => queryClient.invalidateQueries({ queryKey: ['booking', booking.id] }),
    onSettled: () => setAsking(false),
  })

  return (
    <div className="mt-6 max-w-md space-y-3">
      {cancel.isSuccess && (
        <p role="status" className="rounded-md bg-teal-50 px-3 py-2 text-teal-900">The booking has been cancelled.</p>
      )}
      <FormError message={cancel.error ? errorMessage(cancel.error) : undefined} />
      {canCancel && (asking ? (
        <div role="group" aria-labelledby="cancel-question" className="rounded-lg border border-stone-300 bg-white p-4">
          <p id="cancel-question" className="font-medium">Cancel this booking?</p>
          <p className="mt-1 text-sm text-stone-600">This can’t be undone, and someone else may take the time.</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" className={dangerButton} disabled={cancel.isPending} onClick={() => cancel.mutate()}>
              {cancel.isPending ? 'Cancelling…' : 'Yes, cancel it'}
            </button>
            <button type="button" autoFocus className={secondaryButton} disabled={cancel.isPending} onClick={() => setAsking(false)}>
              Keep booking
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className={secondaryButton} onClick={() => { cancel.reset(); setAsking(true) }}>
          Cancel booking
        </button>
      ))}
    </div>
  )
}
