import { secondaryButton } from './styles'

export function Pager({ page, totalPages, onChange }: {
  page: number
  totalPages: number
  onChange: (page: number) => void
}) {
  if (totalPages <= 1) return null
  return (
    <nav aria-label="Pages" className="mt-6 flex items-center gap-3">
      <button type="button" className={secondaryButton} disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
      <span className="text-sm">Page {page} of {totalPages}</span>
      <button type="button" className={secondaryButton} disabled={page >= totalPages} onClick={() => onChange(page + 1)}>Next</button>
    </nav>
  )
}
