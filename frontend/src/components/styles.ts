const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700'

export const primaryButton =
  `cursor-pointer rounded-md bg-teal-800 px-4 py-2.5 font-medium text-white hover:bg-teal-900 ${focus} disabled:cursor-wait disabled:opacity-60`

export const secondaryButton =
  `cursor-pointer rounded-md border border-stone-400 bg-white px-3 py-2 text-sm font-medium hover:bg-stone-100 ${focus} disabled:cursor-default disabled:opacity-50`

export const dangerButton =
  `cursor-pointer rounded-md bg-red-700 px-3 py-2 text-sm font-medium text-white hover:bg-red-800 ${focus} disabled:cursor-wait disabled:opacity-60`

export const inputStyle =
  'rounded-md border border-stone-400 bg-white px-3 py-2 focus:outline-2 focus:outline-offset-1 focus:outline-teal-700 aria-invalid:border-red-700'
