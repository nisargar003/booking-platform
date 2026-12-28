import { Route, Routes } from 'react-router'
import { GuestOnly, RequireAuth } from './auth/guards'
import { LoginPage } from './auth/LoginPage'
import { RegisterPage } from './auth/RegisterPage'
import { Layout } from './components/Layout'
import { NotFoundPage } from './components/NotFoundPage'
import { BookingListPage } from './features/bookings/BookingListPage'
import { BookingPage } from './features/bookings/BookingPage'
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
        <Route path="login" element={<GuestOnly><LoginPage /></GuestOnly>} />
        <Route path="register" element={<GuestOnly><RegisterPage /></GuestOnly>} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
