import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto' // installs IndexedDB globals (IDBKeyRange etc.) missing from jsdom
import { IDBFactory } from 'fake-indexeddb'
import { createIndexedDbStorage, createMemoryStorage } from '@/storage'
import type { Expense, ExpenseStorage } from '@/storage'

function expense(overrides: Partial<Expense> = {}): Expense {
  return {
    id: crypto.randomUUID(),
    amount: 1250,
    currency: 'EUR',
    shop: 'Corner Shop',
    categories: ['food'],
    categoryAmounts: [],
    products: [],
    date: '2026-12-01',
    time: '12:00',
    note: '',
    createdAt: 1000,
    updatedAt: 1000,
    deletedAt: null,
    ...overrides,
  }
}

const backends: [string, () => ExpenseStorage][] = [
  ['IndexedDB', () => createIndexedDbStorage({ factory: new IDBFactory() })],
  ['memory', () => createMemoryStorage()],
]

describe.each(backends)('%s storage', (_name, create) => {
  let storage: ExpenseStorage
  beforeEach(() => {
    storage = create()
  })

  it('puts and gets a record', async () => {
    const e = expense()
    await storage.put(e)
    expect(await storage.get(e.id)).toEqual(e)
    expect(await storage.get('missing')).toBeUndefined()
  })

  it('replaces a record with the same id', async () => {
    const e = expense()
    await storage.put(e)
    await storage.put({ ...e, amount: 99 })
    expect(await storage.list()).toEqual([{ ...e, amount: 99 }])
  })

  it('lists newest date first, then newest created', async () => {
    const a = expense({ date: '2026-11-30' })
    const b = expense({ date: '2026-12-02' })
    const c = expense({ date: '2026-12-01', createdAt: 1 })
    const d = expense({ date: '2026-12-01', createdAt: 2 })
    for (const e of [a, b, c, d]) await storage.put(e)
    expect((await storage.list()).map((e) => e.id)).toEqual([b.id, d.id, c.id, a.id])
  })

  it('orders expenses on the same date by time of day', async () => {
    const morning = expense({ time: '08:15', createdAt: 2 })
    const evening = expense({ time: '19:40', createdAt: 1 })
    for (const e of [morning, evening]) await storage.put(e)
    expect((await storage.list()).map((e) => e.id)).toEqual([evening.id, morning.id])
  })

  it('remove leaves a tombstone hidden from list and get', async () => {
    const e = expense()
    await storage.put(e)
    await storage.remove(e.id)
    expect(await storage.get(e.id)).toBeUndefined()
    expect(await storage.list()).toEqual([])
    const [tombstone] = await storage.list({ includeDeleted: true })
    expect(tombstone?.deletedAt).toBeTypeOf('number')
    expect(tombstone?.updatedAt).toBeGreaterThan(e.updatedAt)
  })

  it('remove is a no-op for missing records', async () => {
    await expect(storage.remove('missing')).resolves.toBeUndefined()
  })

  it('stores, lists and removes product price histories', async () => {
    const milk = {
      key: 'milk',
      name: 'Milk',
      prices: [
        { amount: 100, basis: 'item' as const, currency: 'EUR', shop: 'Lidl', date: '2026-12-01' },
      ],
    }
    const bread = { ...milk, key: 'bread', name: 'Bread' }
    await storage.putPrices(milk)
    await storage.putPrices(bread)
    expect(await storage.getPrices('milk')).toEqual(milk)
    expect(await storage.getPrices('eggs')).toBeUndefined()
    expect((await storage.listPrices()).map((p) => p.key)).toEqual(['bread', 'milk'])
    await storage.removePrices('milk')
    await storage.removePrices('missing')
    expect((await storage.listPrices()).map((p) => p.key)).toEqual(['bread'])
  })

  it('changedSince returns records updated after the given time, including tombstones', async () => {
    const old = expense({ updatedAt: 100 })
    const fresh = expense({ updatedAt: 200 })
    const deleted = expense({ updatedAt: 300, deletedAt: 300 })
    for (const e of [old, fresh, deleted]) await storage.put(e)
    const ids = (await storage.changedSince(100)).map((e) => e.id).sort()
    expect(ids).toEqual([fresh.id, deleted.id].sort())
  })
})

describe('IndexedDB storage persistence', () => {
  it('keeps data across separate connections to the same database', async () => {
    const factory = new IDBFactory()
    const e = expense()
    await createIndexedDbStorage({ factory }).put(e)
    expect(await createIndexedDbStorage({ factory }).get(e.id)).toEqual(e)
  })
})

describe('IndexedDB storage migration', () => {
  it('turns a version 1 category into a categories list', async () => {
    const factory = new IDBFactory()
    await new Promise<void>((resolve, reject) => {
      const request = factory.open('expense-tracker', 1)
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore('expenses', { keyPath: 'id' })
        store.createIndex('updatedAt', 'updatedAt')
        const { categories: _c, categoryAmounts: _a, products: _p, ...v1 } = expense({ id: 'a' })
        store.put({ ...v1, category: 'food' })
        store.put({ ...v1, id: 'b', category: '' })
      }
      request.onsuccess = () => {
        request.result.close()
        resolve()
      }
      request.onerror = () => reject(request.error)
    })

    const storage = createIndexedDbStorage({ factory })
    expect(await storage.get('a')).toEqual(expense({ id: 'a', categories: ['food'] }))
    expect((await storage.get('b'))?.categories).toEqual([])
  })
})

describe('IndexedDB storage migration to version 3', () => {
  it('builds price histories from the existing expenses', async () => {
    const factory = new IDBFactory()
    const lidl = expense({
      id: 'a',
      date: '2026-11-28',
      products: [{ name: 'Milk', amount: 100 }],
    })
    const later = expense({
      id: 'b',
      date: '2026-12-01',
      products: [{ name: 'Milk', amount: 100 }],
    })
    await new Promise<void>((resolve, reject) => {
      const request = factory.open('expense-tracker', 2)
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore('expenses', { keyPath: 'id' })
        store.createIndex('updatedAt', 'updatedAt')
        store.put(lidl)
        store.put(later)
      }
      request.onsuccess = () => {
        request.result.close()
        resolve()
      }
      request.onerror = () => reject(request.error)
    })

    const storage = createIndexedDbStorage({ factory })
    expect(await storage.listPrices()).toEqual([
      {
        key: 'milk',
        name: 'Milk',
        prices: [
          { amount: 100, basis: 'item', currency: 'EUR', shop: 'Corner Shop', date: '2026-12-01' },
        ],
      },
    ])
  })
})
