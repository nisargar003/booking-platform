import type { FormEvent, ReactNode } from 'react'
import { ApiError, errorMessage } from '../../api/errors'
import type { components } from '../../api/schema'
import { Field, FormError, SelectField, SubmitButton, TextAreaField } from '../../components/form'
import { localTimeZone } from '../../lib/dates'
import type { Provider } from './myProvider'

export type ProfileValues = components['schemas']['UpdateProviderRequest']

// Browsers may leave out UTC, the name they report for the current zone, or the name already saved.
const timeZones = (selected: string) =>
  [...new Set([...Intl.supportedValuesOf('timeZone'), 'UTC', selected])].sort()

type Props = {
  profile?: Provider
  onSubmit: (values: ProfileValues) => void
  onChange?: () => void
  pending: boolean
  error: Error | null
  submitLabel: string
  children?: ReactNode
}

export function ProfileForm({ profile, onSubmit, onChange, pending, error, submitLabel, children }: Props) {
  const fields = error instanceof ApiError ? error.fields : {}
  const timeZone = profile?.timeZone ?? localTimeZone()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    onSubmit({
      businessName: String(form.get('businessName')),
      description: String(form.get('description')).trim() || undefined,
      timeZone: String(form.get('timeZone')),
      slotDurationMinutes: Number(form.get('slotDurationMinutes')),
    })
  }

  return (
    <form onSubmit={submit} onChange={onChange} className="mt-6 space-y-4">
      <FormError message={error ? errorMessage(error) : undefined} />
      <Field label="Business name" name="businessName" autoComplete="organization" required maxLength={120} defaultValue={profile?.businessName} error={fields.businessName} />
      <TextAreaField label="Description (optional)" name="description" rows={4} maxLength={1000} defaultValue={profile?.description ?? ''} error={fields.description} />
      <SelectField label="Time zone" name="timeZone" required defaultValue={timeZone} hint="Your weekly hours use this time zone." error={fields.timeZone}>
        {timeZones(timeZone).map((zone) => <option key={zone}>{zone}</option>)}
      </SelectField>
      <Field label="Appointment length (minutes)" name="slotDurationMinutes" type="number" required min={5} max={480} defaultValue={profile?.slotDurationMinutes ?? 30} error={fields.slotDurationMinutes} />
      {children}
      <SubmitButton pending={pending}>{submitLabel}</SubmitButton>
    </form>
  )
}
