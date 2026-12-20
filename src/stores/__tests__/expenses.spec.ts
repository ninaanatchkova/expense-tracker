import { describe, it, expect, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryStorage, setExpenseStorage } from '@/storage'
import type { ExpenseStorage } from '@/storage'
import { useExpensesStore } from '../expenses'

describe('expenses store', () => {
  let storage: ExpenseStorage

  beforeEach(() => {
    setActivePinia(createPinia())
    storage = createMemoryStorage()
    setExpenseStorage(storage)
  })

  it('adds an expense and persists it', async () => {
    const store = useExpensesStore()
    const added = await store.add({
      amount: 450,
      currency: 'EUR',
      categories: ['coffee'],
      date: '2026-12-20',
    })
    expect(added.note).toBe('')
    expect(added.shop).toBe('')
    expect(added.time).toBe('00:00')
    expect(added.deletedAt).toBeNull()
    expect(store.expenses).toEqual([added])
    expect(await storage.get(added.id)).toEqual(added)
  })

  it('loads existing expenses from storage', async () => {
    const store = useExpensesStore()
    const added = await store.add({
      amount: 100,
      currency: 'EUR',
      categories: ['x'],
      date: '2026-12-20',
    })

    setActivePinia(createPinia())
    const fresh = useExpensesStore()
    expect(fresh.loaded).toBe(false)
    await fresh.load()
    expect(fresh.loaded).toBe(true)
    expect(fresh.expenses).toEqual([added])
  })

  it('updates an expense and bumps updatedAt', async () => {
    const store = useExpensesStore()
    const added = await store.add({
      amount: 100,
      currency: 'EUR',
      categories: ['x'],
      date: '2026-12-20',
    })
    await new Promise((r) => setTimeout(r, 2))
    const updated = await store.update(added.id, { amount: 200, note: 'lunch' })
    expect(updated).toMatchObject({ amount: 200, note: 'lunch', createdAt: added.createdAt })
    expect(updated.updatedAt).toBeGreaterThan(added.updatedAt)
    expect(store.expenses).toEqual([updated])
  })

  it('removes an expense', async () => {
    const store = useExpensesStore()
    const added = await store.add({
      amount: 100,
      currency: 'EUR',
      categories: ['x'],
      date: '2026-12-20',
    })
    await store.remove(added.id)
    expect(store.expenses).toEqual([])
  })

  it('restores a removed expense', async () => {
    const store = useExpensesStore()
    const added = await store.add({
      amount: 100,
      currency: 'EUR',
      categories: ['x'],
      date: '2026-12-20',
    })
    await store.remove(added.id)
    const [tombstone] = await storage.list({ includeDeleted: true })
    await new Promise((r) => setTimeout(r, 2))

    const restored = await store.restore(added.id)
    expect(restored.deletedAt).toBeNull()
    expect(restored.updatedAt).toBeGreaterThan(tombstone!.updatedAt)
    expect(store.expenses).toEqual([restored])
    await expect(store.restore('missing')).rejects.toThrow(/not found/)
  })

  it('totals per currency', async () => {
    const store = useExpensesStore()
    await store.add({ amount: 100, currency: 'EUR', categories: ['x'], date: '2026-12-20' })
    await store.add({ amount: 250, currency: 'EUR', categories: ['x'], date: '2026-12-20' })
    await store.add({ amount: 500, currency: 'USD', categories: ['x'], date: '2026-12-20' })
    expect(store.totals).toEqual({ EUR: 350, USD: 500 })
  })

  it('rejects invalid input and records the error', async () => {
    const store = useExpensesStore()
    await expect(
      store.add({ amount: 12.5, currency: 'EUR', categories: ['x'], date: '2026-12-20' }),
    ).rejects.toThrow(/integer/)
    expect(store.error?.message).toMatch(/integer/)
    await expect(
      store.add({ amount: 1, currency: 'EUR', categories: ['x'], date: '20/12/2026' }),
    ).rejects.toThrow(/YYYY-MM-DD/)
    await expect(
      store.add({
        amount: 1,
        currency: 'EUR',
        categories: ['x'],
        date: '2026-12-20',
        time: '24:00',
      }),
    ).rejects.toThrow(/HH:mm/)
    await expect(store.update('missing', { amount: 1 })).rejects.toThrow(/not found/)
    expect(store.expenses).toEqual([])
  })

  it('suggests shops and categories, most used first, case-insensitively unique', async () => {
    const store = useExpensesStore()
    const base = { currency: 'EUR', date: '2026-12-20', amount: 100 }
    await store.add({ ...base, shop: 'Lidl', categories: ['groceries'], time: '09:00' })
    await store.add({ ...base, shop: 'Cafe Nero', categories: ['coffee'], time: '10:00' })
    await store.add({ ...base, shop: 'lidl', categories: ['Groceries'], time: '11:00' })
    await store.add({ ...base, shop: '  ', categories: ['fuel'], time: '12:00' })
    expect(store.shops).toEqual(['lidl', 'Cafe Nero'])
    expect(store.categories).toEqual(['Groceries', 'fuel', 'coffee'])
  })

  it('cleans categories and breakdowns, defaulting breakdowns to empty', async () => {
    const store = useExpensesStore()
    const base = { currency: 'EUR', date: '2026-12-20', amount: 1000 }
    const plain = await store.add({ ...base, categories: ['Food'] })
    expect(plain).toMatchObject({ categories: ['Food'], categoryAmounts: [], products: [] })

    const added = await store.add({
      ...base,
      categories: [' Food ', 'food', '', 'Home'],
      categoryAmounts: [
        { category: 'Food', amount: 600 },
        { category: 'Fuel', amount: 100 },
      ],
      products: [
        { name: ' Milk ', amount: 199 },
        { name: '  ', amount: 50 },
      ],
    })
    expect(added.categories).toEqual(['Food', 'Home'])
    expect(added.categoryAmounts).toEqual([{ category: 'Food', amount: 600 }])
    expect(added.products).toEqual([{ name: 'Milk', amount: 199 }])

    // Dropping a category also drops its amount.
    const updated = await store.update(added.id, { categories: ['Home'] })
    expect(updated.categoryAmounts).toEqual([])
  })

  it('rejects an expense without categories or with invalid breakdown amounts', async () => {
    const store = useExpensesStore()
    const base = { currency: 'EUR', date: '2026-12-20', amount: 100 }
    await expect(store.add({ ...base, categories: [' '] })).rejects.toThrow(/category/)
    await expect(
      store.add({ ...base, categories: ['x'], products: [{ name: 'Milk', amount: 1.5 }] }),
    ).rejects.toThrow(/breakdown/)
    await expect(
      store.add({
        ...base,
        categories: ['x'],
        products: [{ name: 'Eggs', amount: 1, quantity: { value: 1.5, unit: 'pcs' } }],
      }),
    ).rejects.toThrow(/quantity/)
  })

  it('suggests products, most bought first', async () => {
    const store = useExpensesStore()
    const base = { currency: 'EUR', date: '2026-12-20', amount: 1000, categories: ['x'] }
    await store.add({ ...base, time: '09:00', products: [{ name: 'Bread', amount: 100 }] })
    await store.add({
      ...base,
      time: '10:00',
      products: [
        { name: 'milk', amount: 100 },
        { name: 'Eggs', amount: 300 },
      ],
    })
    await store.add({ ...base, time: '11:00', products: [{ name: 'Milk', amount: 120 }] })
    expect(store.products).toEqual(['Milk', 'Eggs', 'Bread'])
  })

  it('keeps a product category only while the expense has that category', async () => {
    const store = useExpensesStore()
    const added = await store.add({
      currency: 'EUR',
      date: '2026-12-20',
      amount: 1000,
      categories: ['Groceries', 'Household'],
      products: [
        { name: 'Milk', amount: 199, category: 'groceries' },
        { name: 'Soap', amount: 300, category: 'Household' },
        { name: 'Fuel', amount: 100, category: 'Car' },
      ],
    })
    expect(added.products.map((p) => p.category)).toEqual(['Groceries', 'Household', undefined])
    expect('category' in added.products[2]!).toBe(false)

    const updated = await store.update(added.id, { categories: ['Groceries'] })
    expect(updated.products.map((p) => p.category)).toEqual(['Groceries', undefined, undefined])
  })

  it('finds the last purchase of a product, preferring the same shop and currency', async () => {
    const store = useExpensesStore()
    const base = { currency: 'EUR', categories: ['x'], amount: 1000 }
    await store.add({
      ...base,
      shop: 'Lidl',
      date: '2026-12-01',
      products: [{ name: 'Milk', amount: 100 }],
    })
    await store.add({
      ...base,
      shop: 'Lidl',
      date: '2026-12-05',
      products: [{ name: 'Milk', amount: 110 }],
    })
    await store.add({
      ...base,
      shop: 'Billa',
      date: '2026-12-10',
      products: [{ name: 'milk', amount: 130 }],
    })
    await store.add({
      ...base,
      currency: 'USD',
      shop: 'Lidl',
      date: '2026-12-15',
      products: [{ name: 'Milk', amount: 999 }],
    })

    expect(store.lastPurchase(' MILK ', { currency: 'EUR', shop: 'lidl' })?.amount).toBe(110)
    expect(store.lastPurchase('Milk', { currency: 'EUR', shop: 'Kaufland' })?.amount).toBe(130)
    expect(store.lastPurchase('Milk', { currency: 'EUR' })?.amount).toBe(130)
    expect(store.lastPurchase('Milk', { currency: 'USD' })?.amount).toBe(999)
    expect(store.lastPurchase('Bread', { currency: 'EUR' })).toBeUndefined()
    expect(store.lastPurchase('', { currency: 'EUR' })).toBeUndefined()
  })

  it('keeps product price histories in step with added, edited, deleted and restored expenses', async () => {
    const store = useExpensesStore()
    const base = { currency: 'EUR', categories: ['x'], amount: 1000, shop: 'Lidl' }
    const prices = async (name: string) =>
      (await store.priceHistory(name))?.prices.map((p) => [p.amount, p.date])

    await store.add({ ...base, date: '2026-11-28', products: [{ name: 'Milk', amount: 100 }] })
    const second = await store.add({
      ...base,
      date: '2026-12-01',
      products: [{ name: 'milk', amount: 100 }],
    })
    const third = await store.add({
      ...base,
      date: '2026-12-07',
      products: [{ name: 'Milk', amount: 120 }],
    })
    expect(await prices('MILK')).toEqual([
      [100, '2026-12-01'],
      [120, '2026-12-07'],
    ])

    // Editing a price or renaming a product rebuilds both affected histories.
    await store.update(third.id, { products: [{ name: 'Oat milk', amount: 120 }] })
    expect(await prices('Milk')).toEqual([[100, '2026-12-01']])
    expect(await prices('Oat milk')).toEqual([[120, '2026-12-07']])

    await store.remove(second.id)
    expect(await prices('Milk')).toEqual([[100, '2026-11-28']])
    await store.remove(third.id)
    expect(await store.priceHistory('Oat milk')).toBeUndefined()

    await store.restore(second.id)
    expect(await prices('Milk')).toEqual([[100, '2026-12-01']])
    expect((await storage.listPrices()).map((p) => p.key)).toEqual(['milk'])
  })

  it('looks up the current price from the price history', async () => {
    const store = useExpensesStore()
    const base = { currency: 'EUR', categories: ['x'], amount: 1000 }
    const buy = (shop: string, date: string, amount: number, currency = 'EUR') =>
      store.add({ ...base, currency, shop, date, products: [{ name: 'Milk', amount }] })
    await buy('Lidl', '2026-12-01', 100)
    await buy('Lidl', '2026-12-07', 120)
    await buy('Billa', '2026-12-10', 130)
    await buy('Lidl', '2026-12-12', 999, 'USD')
    await store.add({
      ...base,
      shop: 'Lidl',
      date: '2026-12-13',
      products: [{ name: 'Milk', amount: 199, quantity: { value: 1000, unit: 'ml' } }],
    })
    const price = (shop: string, basis: 'item' | 'l' = 'item', currency = 'EUR') =>
      store.latestPrice('milk', { currency, basis, shop })?.amount

    expect(price('lidl')).toBe(120) // current price at that shop, though Billa's is newer
    expect(price('Kaufland')).toBe(130) // most recent anywhere
    expect(price('')).toBe(130)
    expect(price('Lidl', 'item', 'USD')).toBe(999)
    expect(price('Lidl', 'l')).toBe(199)
    expect(store.latestPrice('Bread', { currency: 'EUR', basis: 'item' })).toBeUndefined()
  })

  it('loads price histories from storage', async () => {
    await storage.putPrices({
      key: 'milk',
      name: 'Milk',
      prices: [{ amount: 105, basis: 'item', currency: 'EUR', shop: 'Lidl', date: '2026-12-01' }],
    })
    const store = useExpensesStore()
    expect(store.latestPrice('Milk', { currency: 'EUR', basis: 'item' })).toBeUndefined()
    await store.load()
    expect(store.latestPrice('Milk', { currency: 'EUR', basis: 'item' })?.amount).toBe(105)
  })
})
