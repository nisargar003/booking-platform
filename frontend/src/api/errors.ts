import type { components } from './schema'

type ProblemDetails = components['schemas']['ProblemDetails']

export class ApiError extends Error {
  readonly status: number
  /** Validation messages by request field name, e.g. "fullName". */
  readonly fields: Record<string, string>

  constructor(status: number, problem?: ProblemDetails) {
    super(
      problem?.errors
        ? 'Please fix the highlighted fields.'
        : (problem?.detail ?? 'Something went wrong. Please try again.'),
    )
    this.status = status
    // ASP.NET reports "FullName" for the request field "fullName".
    this.fields = Object.fromEntries(
      Object.entries(problem?.errors ?? {}).map(([name, messages]) => [
        name.charAt(0).toLowerCase() + name.slice(1),
        messages.join(' '),
      ]),
    )
  }
}

/** Returns the data from an API call, or throws an ApiError. */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: ProblemDetails; response: Response }>,
): Promise<T> {
  const { data, error, response } = await call
  if (!response.ok) throw new ApiError(response.status, typeof error === 'object' ? error : undefined)
  return data as T
}

export function errorMessage(error: Error) {
  return error instanceof ApiError
    ? error.message
    : "Can't reach the server. Check your connection and try again."
}
