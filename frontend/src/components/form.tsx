import { type ComponentProps, useId } from 'react'
import { primaryButton } from './styles'

type FieldProps = ComponentProps<'input'> & { label: string; hint?: string; error?: string }

export function Field({ label, hint, error, ...input }: FieldProps) {
  const id = useId()
  const note = error ?? hint

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
        className="mt-1 w-full rounded-md border border-stone-400 bg-white px-3 py-2 focus:outline-2 focus:outline-offset-1 focus:outline-teal-700 aria-invalid:border-red-700"
        {...input}
      />
      {note && (
        <p id={`${id}-note`} className={`mt-1 text-sm ${error ? 'text-red-700' : 'text-stone-600'}`}>
          {note}
        </p>
      )}
    </div>
  )
}

export function SubmitButton({ pending, children }: { pending: boolean; children: string }) {
  return (
    <button disabled={pending} className={`w-full ${primaryButton}`}>
      {pending ? 'Please wait…' : children}
    </button>
  )
}

export function FormError({ message }: { message?: string }) {
  return message
    ? <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{message}</p>
    : null
}
