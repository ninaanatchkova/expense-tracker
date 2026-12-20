import type { Expense, ExpenseStorage, ListOptions } from './types'
import { sortByDateDesc } from './sort'

const DB_NAME = 'expense-tracker'
const DB_VERSION = 2
const STORE = 'expenses'

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function openDatabase(name: string, factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(name, DB_VERSION)
    request.onupgradeneeded = (event) => {
      const db = request.result
      // Version 1: initial schema. Add `if (oldVersion < N)` blocks for later migrations.
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' })
        store.createIndex('updatedAt', 'updatedAt')
      }
      // Version 2: single `category` became `categories` tags, plus optional breakdowns.
      if (event.oldVersion >= 1 && event.oldVersion < 2) {
        const cursorRequest = request.transaction!.objectStore(STORE).openCursor()
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result
          if (!cursor) return
          const { category, ...rest } = cursor.value as Omit<Expense, 'categories'> & {
            category?: string
          }
          // updatedAt is left alone: this is a schema change, not a user edit.
          cursor.update({
            ...rest,
            categories: category?.trim() ? [category.trim()] : [],
            categoryAmounts: [],
            products: [],
          } satisfies Expense)
          cursor.continue()
        }
      }
    }
    request.onsuccess = () => {
      const db = request.result
      // Let a newer version in another tab upgrade the schema.
      db.onversionchange = () => db.close()
      resolve(db)
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('IndexedDB upgrade blocked by another open tab'))
  })
}

export interface IndexedDbStorageOptions {
  /** Database name; override in tests to isolate runs. */
  name?: string
  /** IDBFactory to use; defaults to the global indexedDB. */
  factory?: IDBFactory
}

export function createIndexedDbStorage(options: IndexedDbStorageOptions = {}): ExpenseStorage {
  const name = options.name ?? DB_NAME
  let dbPromise: Promise<IDBDatabase> | undefined

  function db(): Promise<IDBDatabase> {
    dbPromise ??= openDatabase(name, options.factory ?? indexedDB).catch((error: unknown) => {
      dbPromise = undefined // allow a retry on the next call
      throw error
    })
    return dbPromise
  }

  async function store(mode: IDBTransactionMode): Promise<IDBObjectStore> {
    return (await db()).transaction(STORE, mode).objectStore(STORE)
  }

  async function getRaw(id: string): Promise<Expense | undefined> {
    return promisify<Expense | undefined>((await store('readonly')).get(id))
  }

  return {
    async list(listOptions: ListOptions = {}) {
      const all = await promisify<Expense[]>((await store('readonly')).getAll())
      const visible = listOptions.includeDeleted ? all : all.filter((e) => e.deletedAt === null)
      return sortByDateDesc(visible)
    },

    async get(id) {
      const expense = await getRaw(id)
      return expense && expense.deletedAt === null ? expense : undefined
    },

    async put(expense) {
      await promisify((await store('readwrite')).put(expense))
    },

    async remove(id) {
      // Read and write in one transaction so a concurrent edit can't interleave.
      const s = await store('readwrite')
      const existing = await promisify<Expense | undefined>(s.get(id))
      if (!existing || existing.deletedAt !== null) return
      const now = Date.now()
      await promisify(s.put({ ...existing, deletedAt: now, updatedAt: now }))
    },

    async changedSince(since) {
      const range = IDBKeyRange.lowerBound(since, true)
      return promisify<Expense[]>((await store('readonly')).index('updatedAt').getAll(range))
    },
  }
}
