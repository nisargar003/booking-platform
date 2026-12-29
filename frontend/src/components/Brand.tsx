import { Link } from 'react-router'

export function Brand({ className = '' }: { className?: string }) {
  return (
    <Link to="/" className={`font-bold text-teal-800 ${className}`}>
      bookly <span aria-hidden="true">✦</span>
    </Link>
  )
}
