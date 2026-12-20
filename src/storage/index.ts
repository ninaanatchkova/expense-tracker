import { createIndexedDbStorage } from './indexedDbStorage'
import { createMemoryStorage } from './memoryStorage'
import type { ExpenseStorage } from './types'

export type * from './types'
export { createIndexedDbStorage } from './indexedDbStorage'
export { createMemoryStorage } from './memoryStorage'
export { buildPriceHistory, PRICE_BASIS, productKey, unitPriceOf } from './priceHistory'

let current: ExpenseStorage | undefined

/** The active storage backend: IndexedDB when available, otherwise in-memory. */
export function getExpenseStorage(): ExpenseStorage {
  current ??= typeof indexedDB !== 'undefined' ? createIndexedDbStorage() : createMemoryStorage()
  return current
}

/** Swap the backend, e.g. in tests or to install a sync-capable backend. */
export function setExpenseStorage(storage: ExpenseStorage): void {
  current = storage
}
