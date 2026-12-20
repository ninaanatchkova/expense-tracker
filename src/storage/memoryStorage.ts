import type { Expense, ExpenseStorage, ListOptions, ProductPrices } from './types'
import { buildAllPriceHistories } from './priceHistory'
import { sortByDateDesc } from './sort'

/**
 * Non-persistent storage. Used in tests and as a fallback when IndexedDB is
 * unavailable (e.g. some private-browsing modes).
 */
export function createMemoryStorage(initial: Expense[] = []): ExpenseStorage {
  const records = new Map(initial.map((e) => [e.id, structuredClone(e)]))
  const prices = new Map<string, ProductPrices>(
    buildAllPriceHistories(initial).map((p) => [p.key, p]),
  )

  return {
    async list(options: ListOptions = {}) {
      const all = [...records.values()].map((e) => structuredClone(e))
      return sortByDateDesc(options.includeDeleted ? all : all.filter((e) => e.deletedAt === null))
    },

    async get(id) {
      const expense = records.get(id)
      return expense && expense.deletedAt === null ? structuredClone(expense) : undefined
    },

    async put(expense) {
      records.set(expense.id, structuredClone(expense))
    },

    async remove(id) {
      const existing = records.get(id)
      if (!existing || existing.deletedAt !== null) return
      const now = Date.now()
      records.set(id, { ...existing, deletedAt: now, updatedAt: now })
    },

    async changedSince(since) {
      return [...records.values()].filter((e) => e.updatedAt > since).map((e) => structuredClone(e))
    },

    async listPrices() {
      return [...prices.values()]
        .sort((a, b) => a.key.localeCompare(b.key))
        .map((p) => structuredClone(p))
    },

    async getPrices(key) {
      const found = prices.get(key)
      return found && structuredClone(found)
    },

    async putPrices(history) {
      prices.set(history.key, structuredClone(history))
    },

    async removePrices(key) {
      prices.delete(key)
    },
  }
}
