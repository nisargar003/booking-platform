import { useMutation } from '@tanstack/react-query'
import type { FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { api } from '../api/client'
import { ApiError, errorMessage, unwrap } from '../api/errors'
import type { components } from '../api/schema'
import { Field, FormError, SubmitButton } from '../components/form'
import { AuthShell } from './AuthShell'
import { type Role, setSession } from './session'

const roles: { value: Role; label: string; description: string }[] = [
  { value: 'customer', label: 'Customer', description: 'I want to book appointments' },
  { value: 'provider', label: 'Provider', description: 'I offer appointments' },
]

export function RegisterPage() {
  const location = useLocation()
  const register = useMutation({
    mutationFn: (body: components['schemas']['RegisterRequest']) => unwrap(api.POST('/auth/register', { body })),
    onSuccess: setSession,
  })
  const fields = register.error instanceof ApiError ? register.error.fields : {}

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    register.mutate({
      email: String(form.get('email')),
      password: String(form.get('password')),
      fullName: String(form.get('fullName')),
      role: form.get('role') as Role,
    })
  }

  return (
    <AuthShell title="Join bookly">
      <form onSubmit={submit} className="mt-6 space-y-4">
        <FormError message={register.error ? errorMessage(register.error) : undefined} />
        <fieldset>
          <legend className="text-sm font-medium">Account type</legend>
          <div className="mt-1 space-y-2">
            {roles.map((role) => (
              <label key={role.value} className="flex cursor-pointer items-center gap-3 rounded-2xl border border-stone-400 bg-white px-3 py-2 has-checked:border-teal-800 has-checked:bg-teal-50">
                <input type="radio" name="role" value={role.value} defaultChecked={role.value === 'customer'} className="accent-teal-800" />
                <span>
                  <span className="block font-medium">{role.label}</span>
                  <span className="block text-sm text-stone-600">{role.description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Full name" name="fullName" autoComplete="name" placeholder="Your name" required maxLength={100} error={fields.fullName} />
        <Field label="Email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required maxLength={254} error={fields.email} />
        <Field label="Password" name="password" type="password" autoComplete="new-password" placeholder="Create a password" required minLength={8} maxLength={100} hint="At least 8 characters" error={fields.password} />
        <SubmitButton pending={register.isPending}>Register</SubmitButton>
      </form>
      <p className="mt-4 text-center text-sm">
        Already have an account?{' '}
        <Link to="/login" state={location.state} className="font-medium text-link underline">Log in</Link>
      </p>
    </AuthShell>
  )
}
