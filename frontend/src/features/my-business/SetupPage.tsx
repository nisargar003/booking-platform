import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { FormEvent } from 'react'
import { Navigate } from 'react-router'
import { api } from '../../api/client'
import { ApiError, errorMessage, unwrap } from '../../api/errors'
import type { components } from '../../api/schema'
import { Field, FormError, SelectField, SubmitButton, TextAreaField } from '../../components/form'
import { LoadError } from '../../components/LoadError'
import { localTimeZone } from '../../lib/dates'
import { myProviderKey, useMyProvider } from './myProvider'

// Browsers may leave out UTC, or the name they report for the current zone.
const timeZones = () =>
  [...new Set([...Intl.supportedValuesOf('timeZone'), 'UTC', localTimeZone()])].sort()

export function SetupPage() {
  const existing = useMyProvider()
  const queryClient = useQueryClient()
  const create = useMutation({
    mutationFn: (body: components['schemas']['CreateProviderRequest']) => unwrap(api.POST('/providers', { body })),
    onSuccess: (provider) => {
      queryClient.setQueryData(myProviderKey, provider)
    },
    // The profile may already exist, created in another tab.
    onError: () => queryClient.invalidateQueries({ queryKey: myProviderKey }),
  })
  const fields = create.error instanceof ApiError ? create.error.fields : {}

  if (existing.isPending) return <p role="status" className="text-stone-600">Loading your profile…</p>
  if (existing.data) {
    // Just created: hours come next. Otherwise there is nothing to set up.
    return <Navigate to={create.isIdle ? '/provider/schedule' : '/provider/availability'} replace />
  }
  if (existing.error) return <LoadError error={existing.error} onRetry={() => existing.refetch()} />

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    create.mutate({
      businessName: String(form.get('businessName')),
      description: String(form.get('description')).trim() || undefined,
      timeZone: String(form.get('timeZone')),
      slotDurationMinutes: Number(form.get('slotDurationMinutes')),
    })
  }

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-semibold">Set up your business</h1>
      <p className="mt-2 text-stone-600">
        Customers will see this when they look for a provider. Check it carefully, because it can’t be changed later yet.
      </p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <FormError message={create.error ? errorMessage(create.error) : undefined} />
        <Field label="Business name" name="businessName" autoComplete="organization" required maxLength={120} error={fields.businessName} />
        <TextAreaField label="Description (optional)" name="description" rows={4} maxLength={1000} error={fields.description} />
        <SelectField label="Time zone" name="timeZone" required defaultValue={localTimeZone()} hint="Your weekly hours use this time zone." error={fields.timeZone}>
          {timeZones().map((zone) => <option key={zone}>{zone}</option>)}
        </SelectField>
        <Field label="Appointment length (minutes)" name="slotDurationMinutes" type="number" required min={5} max={480} defaultValue={30} error={fields.slotDurationMinutes} />
        <SubmitButton pending={create.isPending}>Create profile</SubmitButton>
      </form>
    </div>
  )
}
