import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api } from '../../api/client'
import { unwrap } from '../../api/errors'
import { LoadError } from '../../components/LoadError'
import { Pager } from '../../components/Pager'
import { secondaryButton } from '../../components/styles'

const PAGE_SIZE = 12

export function ProviderListPage() {
  // Kept in the URL so that refresh, back and shared links work.
  const [params, setParams] = useSearchParams()
  const search = params.get('search') ?? ''
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1)

  const providers = useQuery({
    queryKey: ['providers', search, page],
    queryFn: () => unwrap(api.GET('/providers', {
      params: { query: { page, pageSize: PAGE_SIZE, search: search || undefined } },
    })),
    placeholderData: keepPreviousData,
  })

  function show(nextSearch: string, nextPage: number) {
    const next = new URLSearchParams()
    if (nextSearch) next.set('search', nextSearch)
    if (nextPage > 1) next.set('page', String(nextPage))
    setParams(next)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    show(String(new FormData(event.currentTarget).get('search')).trim(), 1)
  }

  const data = providers.data

  return (
    <>
      <h1 className="text-2xl font-semibold">Find a provider</h1>
      <form role="search" onSubmit={submit} className="mt-4 flex max-w-lg gap-2">
        <input
          key={search}
          type="search"
          name="search"
          aria-label="Business name"
          placeholder="Search by business name"
          defaultValue={search}
          maxLength={100}
          className="min-w-0 flex-1 rounded-full border border-stone-300 bg-white px-5 py-2.5 focus:outline-2 focus:outline-offset-1 focus:outline-teal-700"
        />
        <button className={secondaryButton}>Search</button>
      </form>

      {providers.isPending && <p role="status" className="mt-6 text-stone-600">Loading providers…</p>}
      {providers.error && <LoadError error={providers.error} onRetry={() => providers.refetch()} />}

      {data && !providers.error && (
        <div aria-busy={providers.isPlaceholderData} className="mt-6 aria-busy:opacity-60">
          {data.items.length === 0 ? (
            <p>
              {search ? `No providers match “${search}”.` : page > 1 ? 'There are no more providers.' : 'There are no providers yet.'}
              {(search || page > 1) && (
                <button type="button" onClick={() => show('', 1)} className="ml-2 cursor-pointer font-medium text-link underline">
                  Show all providers
                </button>
              )}
            </p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.items.map((provider) => (
                <li key={provider.id} className="relative flex flex-col rounded-2xl border border-stone-300 bg-white p-4 focus-within:border-teal-700 hover:border-teal-700">
                  <h2 className="font-semibold wrap-anywhere">
                    <Link to={`/providers/${provider.id}`} className="after:absolute after:inset-0 after:rounded-2xl">
                      {provider.businessName}
                    </Link>
                  </h2>
                  {provider.description && <p className="mt-1 line-clamp-3 text-sm text-stone-600 wrap-anywhere">{provider.description}</p>}
                  <p className="mt-auto pt-3 text-sm text-stone-600">{provider.slotDurationMinutes} min appointments</p>
                </li>
              ))}
            </ul>
          )}

          <Pager page={page} totalPages={data.totalPages} onChange={(next) => show(search, next)} />
        </div>
      )}
    </>
  )
}
