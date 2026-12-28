import { Link } from 'react-router'

export function NotFoundPage({ title = 'Page not found' }: { title?: string }) {
  return (
    <>
      <h1 className="text-2xl font-semibold">{title}</h1>
      <Link to="/" className="mt-2 inline-block text-teal-800 underline">See all providers</Link>
    </>
  )
}
