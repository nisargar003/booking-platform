const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700'

export const primaryButton =
  `cursor-pointer rounded-full bg-teal-800 px-6 py-3 font-semibold text-white hover:bg-teal-900 ${focus} disabled:cursor-wait disabled:opacity-60`

export const secondaryButton =
  `cursor-pointer rounded-full border border-stone-300 bg-white px-4 py-2 text-sm font-medium hover:bg-stone-100 ${focus} disabled:cursor-default disabled:opacity-50`

export const dangerButton =
  `cursor-pointer rounded-full bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 ${focus} disabled:cursor-wait disabled:opacity-60`

export const inputStyle =
  'rounded-3xl border border-stone-300 bg-white px-5 py-2.5 focus:outline-2 focus:outline-offset-1 focus:outline-teal-700 aria-invalid:border-red-700'
