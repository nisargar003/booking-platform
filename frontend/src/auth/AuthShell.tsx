import type { ReactNode } from 'react'
import { Brand } from '../components/Brand'

// Decoration only: these are not real appointments.
const examples = [
  { service: 'Haircut', when: 'Tue · 11:30', dot: 'bg-coral', place: 'mr-16' },
  { service: 'Facial', when: 'Wed · 14:00', dot: 'bg-sun', place: 'ml-16' },
  { service: 'Hair colour', when: 'Fri · 10:00', dot: 'bg-mint', place: 'ml-5 mr-11' },
]

/** The split screen for logging in and registering. Phones get the form only. */
export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen gap-5 bg-stone-50 p-5 text-stone-900 md:grid-cols-2">
      <aside aria-hidden="true" className="hidden flex-col justify-center rounded-3xl bg-teal-800 px-6 py-12 text-white md:flex lg:px-12">
        <div className="mx-auto w-full max-w-md">
          <p className="text-3xl font-bold">Your time, sorted.</p>
          <ul className="mt-9 space-y-4">
            {examples.map(({ service, when, dot, place }) => (
              <li key={service} className={`flex items-center gap-4 rounded-2xl bg-white p-4 text-teal-800 ${place}`}>
                <span className={`size-12 shrink-0 rounded-full ${dot}`} />
                <span>
                  <span className="block font-semibold">{service}</span>
                  <span className="block text-sm text-stone-600">{when}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
      <main className="flex flex-col justify-center px-2 py-8 sm:px-8">
        <div className="mx-auto w-full max-w-sm">
          <Brand className="text-xl" />
          <h1 className="mt-4 text-4xl font-bold">{title}</h1>
          {children}
        </div>
      </main>
    </div>
  )
}
