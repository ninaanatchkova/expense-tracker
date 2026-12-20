import type { Expense } from './types'

/** Newest date first; ties broken by newest createdAt. Returns a new array. */
export function sortByDateDesc(expenses: Expense[]): Expense[] {
  return [...expenses].sort((a, b) =>
    a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1,
  )
}
