import type { Expense } from './types'

/**
 * Newest first by date, then time of day; ties broken by newest createdAt.
 * Returns a new array.
 */
export function sortByDateDesc(expenses: Expense[]): Expense[] {
  return [...expenses].sort((a, b) => {
    const left = `${a.date}T${a.time}`
    const right = `${b.date}T${b.time}`
    return left === right ? b.createdAt - a.createdAt : left < right ? 1 : -1
  })
}
