import { useMutation } from '@tanstack/react-query'
import type { FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { api } from '../api/client'
import { errorMessage, unwrap } from '../api/errors'
import type { components } from '../api/schema'
import { Field, FormError, SubmitButton } from '../components/form'
import { setSession } from './session'

export function LoginPage() {
  const location = useLocation()
  const login = useMutation({
    mutationFn: (body: components['schemas']['LoginRequest']) => unwrap(api.POST('/auth/login', { body })),
    onSuccess: setSession,
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    login.mutate({ email: String(form.get('email')), password: String(form.get('password')) })
  }

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-2xl font-semibold">Log in</h1>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <FormError message={login.error ? errorMessage(login.error) : undefined} />
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        <SubmitButton pending={login.isPending}>Log in</SubmitButton>
      </form>
      <p className="mt-6 text-sm text-stone-600">
        New here?{' '}
        <Link to="/register" state={location.state} className="font-medium text-teal-800 underline">Create an account</Link>
      </p>
    </div>
  )
}
