import { type ComponentProps, type ReactNode, useId } from 'react'
import { inputStyle, primaryButton } from './styles'

type Labelled = { label: string; hint?: string; error?: string }
type ControlProps = { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string; className: string }

function Labelled({ label, hint, error, children }: Labelled & { children: (control: ControlProps) => ReactNode }) {
  const id = useId()
  const note = error ?? hint

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': note ? `${id}-note` : undefined,
        className: `mt-1 w-full ${inputStyle}`,
      })}
      {note && (
        <p id={`${id}-note`} className={`mt-1 text-sm ${error ? 'text-red-700' : 'text-stone-600'}`}>
          {note}
        </p>
      )}
    </div>
  )
}

export function Field({ label, hint, error, ...input }: Labelled & ComponentProps<'input'>) {
  return <Labelled {...{ label, hint, error }}>{(control) => <input {...control} {...input} />}</Labelled>
}

export function TextAreaField({ label, hint, error, ...textarea }: Labelled & ComponentProps<'textarea'>) {
  return <Labelled {...{ label, hint, error }}>{(control) => <textarea {...control} {...textarea} />}</Labelled>
}

export function SelectField({ label, hint, error, ...select }: Labelled & ComponentProps<'select'>) {
  return <Labelled {...{ label, hint, error }}>{(control) => <select {...control} {...select} />}</Labelled>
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
    ? <p role="alert" className="rounded-2xl bg-red-50 px-3 py-2 text-sm text-red-800">{message}</p>
    : null
}
