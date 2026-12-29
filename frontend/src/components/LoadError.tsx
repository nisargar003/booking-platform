import { errorMessage } from '../api/errors'

export function LoadError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div role="alert" className="mt-6 rounded-2xl bg-red-50 px-4 py-3 text-red-800">
      <p>{errorMessage(error)}</p>
      <button type="button" onClick={onRetry} className="mt-1 cursor-pointer font-medium underline">Try again</button>
    </div>
  )
}
