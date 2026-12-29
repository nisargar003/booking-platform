import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api } from '../../api/client'
import { unwrap } from '../../api/errors'
import { myProviderKey, type Provider, WithMyProvider } from './myProvider'
import { ProfileForm, type ProfileValues } from './ProfileForm'

export function ProfilePage() {
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-semibold">Your business</h1>
      <p className="mt-2 text-stone-600">
        Existing bookings keep their times. Changing the time zone or appointment length changes the slots customers can book from now on.
      </p>
      <WithMyProvider>{(provider) => <EditProfile provider={provider} />}</WithMyProvider>
    </div>
  )
}

function EditProfile({ provider }: { provider: Provider }) {
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: (body: ProfileValues) =>
      unwrap(api.PUT('/providers/{providerId}', { params: { path: { providerId: provider.id } }, body })),
    onSuccess: (saved) => {
      queryClient.setQueryData(myProviderKey, saved)
      // The name, zone and length also show up in searches, slots and bookings.
      return queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== myProviderKey[0] })
    },
  })

  return (
    <ProfileForm profile={provider} onSubmit={save.mutate} onChange={() => save.isSuccess && save.reset()}
      pending={save.isPending} error={save.error} submitLabel="Save changes">
      {save.isSuccess && (
        <p role="status" className="rounded-2xl bg-teal-50 px-3 py-2 text-teal-900">
          Your changes are saved.{' '}
          <Link to={`/providers/${provider.id}`} className="font-medium underline">See what customers see</Link>
        </p>
      )}
    </ProfileForm>
  )
}
