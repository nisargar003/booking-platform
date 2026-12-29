import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Navigate } from 'react-router'
import { api } from '../../api/client'
import { unwrap } from '../../api/errors'
import { LoadError } from '../../components/LoadError'
import { myProviderKey, useMyProvider } from './myProvider'
import { ProfileForm, type ProfileValues } from './ProfileForm'

export function SetupPage() {
  const existing = useMyProvider()
  const queryClient = useQueryClient()
  const create = useMutation({
    mutationFn: (body: ProfileValues) => unwrap(api.POST('/providers', { body })),
    onSuccess: (provider) => {
      queryClient.setQueryData(myProviderKey, provider)
    },
    // The profile may already exist, created in another tab.
    onError: () => queryClient.invalidateQueries({ queryKey: myProviderKey }),
  })

  if (existing.isPending) return <p role="status" className="text-stone-600">Loading your profile…</p>
  if (existing.data) {
    // Just created: hours come next. Otherwise there is nothing to set up.
    return <Navigate to={create.isIdle ? '/provider/schedule' : '/provider/availability'} replace />
  }
  if (existing.error) return <LoadError error={existing.error} onRetry={() => existing.refetch()} />

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-semibold">Set up your business</h1>
      <p className="mt-2 text-stone-600">
        Customers will see this when they look for a provider. You can change it later.
      </p>
      <ProfileForm onSubmit={create.mutate} pending={create.isPending} error={create.error} submitLabel="Create profile" />
    </div>
  )
}
