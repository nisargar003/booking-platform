import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../../api/client'
import { errorMessage, unwrap } from '../../api/errors'
import { FormError } from '../../components/form'
import { LoadError } from '../../components/LoadError'
import { inputStyle, primaryButton, secondaryButton } from '../../components/styles'
import { dayError, type Rule, weekDays } from './hours'
import { type Provider, WithMyProvider } from './myProvider'

const MAX_RULES = 50

export function AvailabilityPage() {
  return <WithMyProvider>{(provider) => <Availability provider={provider} />}</WithMyProvider>
}

function Availability({ provider }: { provider: Provider }) {
  const rules = useQuery({
    queryKey: ['availability', provider.id],
    queryFn: () => unwrap(api.GET('/providers/{providerId}/availability', {
      params: { path: { providerId: provider.id } },
    })),
    gcTime: 0, // always start editing from what is saved now
    refetchOnWindowFocus: false,
  })

  return (
    <>
      <h1 className="text-2xl font-semibold">Weekly hours</h1>
      <p className="mt-2 max-w-prose text-stone-600">
        Customers can book {provider.slotDurationMinutes} minute appointments in these hours, every week.
        Times are in {provider.timeZone}. Changing them doesn’t affect bookings you already have.
      </p>
      {rules.isPending && <p role="status" className="mt-6 text-stone-600">Loading hours…</p>}
      {rules.error && !rules.data && <LoadError error={rules.error} onRetry={() => rules.refetch()} />}
      {rules.data && <HoursForm provider={provider} saved={rules.data} />}
    </>
  )
}

type Row = Rule & { key: number }
let nextKey = 0
const toRow = (rule: Rule): Row => ({ ...rule, key: nextKey++ })

function HoursForm({ provider, saved }: { provider: Provider; saved: Rule[] }) {
  const queryClient = useQueryClient()
  const [rows, setRows] = useState(() => saved.map(toRow))
  const [showErrors, setShowErrors] = useState(false)
  const save = useMutation({
    mutationFn: (body: Rule[]) => unwrap(api.PUT('/providers/{providerId}/availability', {
      params: { path: { providerId: provider.id } }, body,
    })),
    onSuccess: (rules) => {
      setRows(rules.map(toRow))
      return queryClient.invalidateQueries({ queryKey: ['slots', provider.id] })
    },
  })

  function change(next: Row[]) {
    save.reset() // the "saved" message no longer applies
    setRows(next)
  }

  function add(day: number) {
    // Continue after the day's last period when there is one.
    const last = rows.filter((r) => r.dayOfWeek === day).map((r) => r.endTime).sort().at(-1)
    change([...rows, toRow({ dayOfWeek: day, startTime: last ?? '09:00', endTime: last ? '' : '17:00' })])
  }

  const errorFor = (day: number) =>
    dayError(rows.filter((r) => r.dayOfWeek === day), provider.slotDurationMinutes)

  function submit(event: FormEvent) {
    event.preventDefault()
    const invalid = weekDays.some(({ day }) => errorFor(day))
    setShowErrors(invalid)
    if (!invalid) {
      save.mutate(rows.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime })))
    }
  }

  return (
    <form onSubmit={submit} noValidate className="mt-6 max-w-2xl">
      <fieldset disabled={save.isPending} className="divide-y divide-stone-200 rounded-2xl border border-stone-300 bg-white">
        {weekDays.map(({ day, name }) => {
          const dayRows = rows.filter((r) => r.dayOfWeek === day)
          const error = showErrors ? errorFor(day) : undefined
          return (
            <div key={day} role="group" aria-label={name} className="flex flex-wrap items-start gap-x-4 gap-y-2 p-4">
              <h2 className="w-28 pt-2 font-medium">{name}</h2>
              <div className="min-w-0 flex-1 basis-64 space-y-2">
                {dayRows.length === 0 && <p className="pt-2 text-stone-600">Closed</p>}
                {dayRows.map((row, index) => {
                  const period = dayRows.length > 1 ? `${name} period ${index + 1}` : name
                  const update = (times: Partial<Rule>) =>
                    change(rows.map((r) => r.key === row.key ? { ...r, ...times } : r))
                  return (
                    <div key={row.key} className="flex flex-wrap items-center gap-2">
                      <input type="time" aria-label={`${period} start`} aria-invalid={error ? true : undefined} value={row.startTime} onChange={(e) => update({ startTime: e.target.value })} className={inputStyle} />
                      <span>to</span>
                      <input type="time" aria-label={`${period} end`} aria-invalid={error ? true : undefined} value={row.endTime} onChange={(e) => update({ endTime: e.target.value })} className={inputStyle} />
                      <button type="button" aria-label={`Remove ${period}`} onClick={() => change(rows.filter((r) => r.key !== row.key))} className="cursor-pointer px-1 text-sm font-medium text-red-700 underline">
                        Remove
                      </button>
                    </div>
                  )
                })}
                {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
              </div>
              <button type="button" aria-label={`Add hours on ${name}`} disabled={rows.length >= MAX_RULES} onClick={() => add(day)} className={secondaryButton}>
                Add hours
              </button>
            </div>
          )
        })}
      </fieldset>

      <div className="mt-4 space-y-3">
        <FormError message={save.error ? errorMessage(save.error) : undefined} />
        {save.isSuccess && (
          <p role="status" className="rounded-2xl bg-teal-50 px-3 py-2 text-teal-900">
            Your hours are saved.{' '}
            <Link to={`/providers/${provider.id}`} className="font-medium underline">See what customers see</Link>
          </p>
        )}
        <button disabled={save.isPending} className={primaryButton}>{save.isPending ? 'Saving…' : 'Save hours'}</button>
      </div>
    </form>
  )
}
