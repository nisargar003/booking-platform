import { Link } from 'react-router'
import { localTimeZone } from '../../lib/dates'
import { BookingList } from './BookingList'

export function BookingListPage() {
  const zone = localTimeZone()
  return (
    <BookingList
      title="My bookings"
      zone={zone}
      zoneNote={`Times are shown in your time zone (${zone}).`}
      nameOf={(booking) => booking.providerName}
      whenNothingUpcoming={<Link to="/" className="font-medium text-teal-800 underline">Find a provider</Link>}
    />
  )
}
