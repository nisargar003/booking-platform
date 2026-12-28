import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { api } from '../../api/client'
import { ApiError, unwrap } from '../../api/errors'
import type { components } from '../../api/schema'
import { LoadError } from '../../components/LoadError'

export type Provider = components['schemas']['Provider']

export const myProviderKey = ['my-provider']

/** The signed-in provider's own profile, or null before they have created one. */
export function useMyProvider(enabled = true) {
  return useQuery({
    queryKey: myProviderKey,
    enabled,
    queryFn: async (): Promise<Provider | null> => {
      try {
        return await unwrap(api.GET('/providers/me'))
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null
        throw error
      }
    },
  })
}

/** Loads the profile for a page that needs one, sending new providers to create it first. */
export function WithMyProvider({ children }: { children: (provider: Provider) => ReactNode }) {
  const provider = useMyProvider()

  if (provider.isPending) return <p role="status" className="text-stone-600">Loading your profile…</p>
  if (provider.data) return children(provider.data)
  if (provider.error) return <LoadError error={provider.error} onRetry={() => provider.refetch()} />
  return <Navigate to="/provider/setup" replace />
}
