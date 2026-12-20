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
      category: 'coffee',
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
      category: 'x',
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
      category: 'x',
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
      category: 'x',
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
      category: 'x',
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
    await store.add({ amount: 100, currency: 'EUR', category: 'x', date: '2026-12-20' })
    await store.add({ amount: 250, currency: 'EUR', category: 'x', date: '2026-12-20' })
    await store.add({ amount: 500, currency: 'USD', category: 'x', date: '2026-12-20' })
    expect(store.totals).toEqual({ EUR: 350, USD: 500 })
  })

  it('rejects invalid input and records the error', async () => {
    const store = useExpensesStore()
    await expect(
      store.add({ amount: 12.5, currency: 'EUR', category: 'x', date: '2026-12-20' }),
    ).rejects.toThrow(/integer/)
    expect(store.error?.message).toMatch(/integer/)
    await expect(
      store.add({ amount: 1, currency: 'EUR', category: 'x', date: '20/12/2026' }),
    ).rejects.toThrow(/YYYY-MM-DD/)
    await expect(
      store.add({ amount: 1, currency: 'EUR', category: 'x', date: '2026-12-20', time: '24:00' }),
    ).rejects.toThrow(/HH:mm/)
    await expect(store.update('missing', { amount: 1 })).rejects.toThrow(/not found/)
    expect(store.expenses).toEqual([])
  })

  it('suggests shops and categories, most used first, case-insensitively unique', async () => {
    const store = useExpensesStore()
    const base = { currency: 'EUR', date: '2026-12-20', amount: 100 }
    await store.add({ ...base, shop: 'Lidl', category: 'groceries', time: '09:00' })
    await store.add({ ...base, shop: 'Cafe Nero', category: 'coffee', time: '10:00' })
    await store.add({ ...base, shop: 'lidl', category: 'Groceries', time: '11:00' })
    await store.add({ ...base, shop: '  ', category: 'fuel', time: '12:00' })
    expect(store.shops).toEqual(['lidl', 'Cafe Nero'])
    expect(store.categories).toEqual(['Groceries', 'fuel', 'coffee'])
  })
})
