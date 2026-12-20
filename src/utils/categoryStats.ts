import type { Expense } from '@/storage'
import { toLocalDateTime } from '@/utils/datetime'

/** Spending attributed to one category, or to several when an expense wasn't split between them. */
export interface CategoryTotal {
  /** Lowercased category names, sorted and joined by "\n". */
  key: string
  /** The categories, by their most recent spelling. More than one for an unsplit share. */
  categories: string[]
  /** Integer minor units */
  amount: number
  /** Number of expenses contributing to this total. */
  count: number
}

export interface CategoryBreakdown {
  /** Integer minor units; the sum of all rows. */
  total: number
  /** Largest first; ties go to the name. */
  rows: CategoryTotal[]
}

export type Period = 'this-month' | 'last-month' | 'this-year' | 'all'

export const PERIODS: { value: Period; label: string }[] = [
  { value: 'this-month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'this-year', label: 'This year' },
  { value: 'all', label: 'All time' },
]

/** The date prefix (YYYY-MM, YYYY or empty) that expense dates in the period start with. */
export function periodPrefix(period: Period, now = new Date()): string {
  switch (period) {
    case 'this-month':
      return toLocalDateTime(now).slice(0, 7)
    case 'last-month':
      return toLocalDateTime(new Date(now.getFullYear(), now.getMonth() - 1, 1)).slice(0, 7)
    case 'this-year':
      return toLocalDateTime(now).slice(0, 4)
    case 'all':
      return ''
  }
}

const lower = (s: string) => s.toLocaleLowerCase()

/**
 * Currencies used by the (non-deleted) expenses, most used first; ties go to
 * the most recent (expenses are newest first).
 */
export function currenciesByUsage(expenses: Expense[]): string[] {
  const counts = new Map<string, number>()
  for (const e of expenses) {
    if (e.deletedAt === null) counts.set(e.currency, (counts.get(e.currency) ?? 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([currency]) => currency)
}

/**
 * How the (non-deleted) expenses in one currency divide across categories.
 *
 * An expense's split amounts (`categoryAmounts`) go to their categories. The
 * rest of its total goes to the categories without a split amount: to that
 * category alone when there is one, otherwise to a shared row for those
 * categories together, since there's no telling how it divides between them.
 * If every category has a split amount, any rest is shared by all of them.
 */
export function summarizeCategories(expenses: Expense[], currency: string): CategoryBreakdown {
  const rows = new Map<string, CategoryTotal>()
  /** Most recent spelling per category; expenses are newest first. */
  const names = new Map<string, string>()

  function add(categories: string[], amount: number) {
    if (amount <= 0 || !categories.length) return
    const keys = categories.map(lower).sort()
    const key = keys.join('\n')
    const row = rows.get(key)
    if (row) {
      row.amount += amount
      row.count++
    } else rows.set(key, { key, categories: keys, amount, count: 1 })
  }

  for (const expense of expenses) {
    if (expense.deletedAt !== null || expense.currency !== currency) continue
    for (const c of expense.categories) if (!names.has(lower(c))) names.set(lower(c), c)

    const split = new Set<string>()
    let rest = expense.amount
    for (const { category, amount } of expense.categoryAmounts) {
      add([category], amount)
      split.add(lower(category))
      rest -= amount
    }
    const unsplit = expense.categories.filter((c) => !split.has(lower(c)))
    add(unsplit.length ? unsplit : expense.categories, rest)
  }

  const result = [...rows.values()].map((row) => ({
    ...row,
    categories: row.categories.map((k) => names.get(k) ?? k),
  }))
  result.sort(
    (a, b) =>
      b.amount - a.amount ||
      a.categories.length - b.categories.length ||
      a.categories.join().localeCompare(b.categories.join()),
  )
  return { total: result.reduce((sum, row) => sum + row.amount, 0), rows: result }
}
