import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { api } from '../../api/client'
import { ApiError, unwrap } from '../../api/errors'
import { LoadError } from '../../components/LoadError'
import { NotFoundPage } from '../../components/NotFoundPage'
import { SlotPicker } from './SlotPicker'

export function ProviderPage() {
  const providerId = useParams().providerId!
  const provider = useQuery({
    queryKey: ['provider', providerId],
    queryFn: () => unwrap(api.GET('/providers/{providerId}', { params: { path: { providerId } } })),
  })

  if (provider.isPending) return <p role="status" className="text-stone-600">Loading provider…</p>
  if (provider.error instanceof ApiError && provider.error.status === 404) {
    return <NotFoundPage title="Provider not found" />
  }
  if (!provider.data) return <LoadError error={provider.error!} onRetry={() => provider.refetch()} />

  const { businessName, description, slotDurationMinutes } = provider.data
  return (
    <>
      <Link to="/" className="text-sm text-teal-800 underline">All providers</Link>
      <h1 className="mt-3 text-2xl font-semibold wrap-anywhere">{businessName}</h1>
      <p className="mt-1 text-sm text-stone-600">{slotDurationMinutes} min appointments</p>
      {description && <p className="mt-3 max-w-prose whitespace-pre-line wrap-anywhere">{description}</p>}
      <SlotPicker key={providerId} provider={provider.data} />
    </>
  )
}
