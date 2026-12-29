import { Route, Routes } from 'react-router'
import { GuestOnly, RequireAuth } from './auth/guards'
import { LoginPage } from './auth/LoginPage'
import { RegisterPage } from './auth/RegisterPage'
import { Layout } from './components/Layout'
import { NotFoundPage } from './components/NotFoundPage'
import { BookingListPage } from './features/bookings/BookingListPage'
import { BookingPage } from './features/bookings/BookingPage'
import { AvailabilityPage } from './features/my-business/AvailabilityPage'
import { ProfilePage } from './features/my-business/ProfilePage'
import { SchedulePage } from './features/my-business/SchedulePage'
import { SetupPage } from './features/my-business/SetupPage'
import { ProviderListPage } from './features/providers/ProviderListPage'
import { ProviderPage } from './features/providers/ProviderPage'

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<ProviderListPage />} />
        <Route path="providers/:providerId" element={<ProviderPage />} />
        <Route path="bookings" element={<RequireAuth role="customer"><BookingListPage /></RequireAuth>} />
        <Route path="bookings/:bookingId" element={<RequireAuth><BookingPage /></RequireAuth>} />
        <Route path="provider/setup" element={<RequireAuth role="provider"><SetupPage /></RequireAuth>} />
        <Route path="provider/schedule" element={<RequireAuth role="provider"><SchedulePage /></RequireAuth>} />
        <Route path="provider/availability" element={<RequireAuth role="provider"><AvailabilityPage /></RequireAuth>} />
        <Route path="provider/profile" element={<RequireAuth role="provider"><ProfilePage /></RequireAuth>} />
        <Route path="login" element={<GuestOnly><LoginPage /></GuestOnly>} />
        <Route path="register" element={<GuestOnly><RegisterPage /></GuestOnly>} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
