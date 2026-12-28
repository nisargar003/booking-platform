import { Link } from 'react-router'
import { BookingList } from '../bookings/BookingList'
import { WithMyProvider } from './myProvider'

export function SchedulePage() {
  return (
    <WithMyProvider>
      {(provider) => (
        <BookingList
          title="Schedule"
          zone={provider.timeZone}
          zoneNote={`Times are shown in your business’s time zone (${provider.timeZone}).`}
          nameOf={(booking) => booking.customerName}
          whenNothingUpcoming={<Link to="/provider/availability" className="font-medium text-teal-800 underline">Check your weekly hours</Link>}
        />
      )}
    </WithMyProvider>
  )
}
