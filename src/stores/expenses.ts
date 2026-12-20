import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { getExpenseStorage } from '@/storage'
import type { Expense, ExpenseChanges, NewExpense } from '@/storage'
import { isValidQuantity } from '@/utils/quantity'

function assertValid(fields: ExpenseChanges): void {
  if (fields.amount !== undefined && !Number.isSafeInteger(fields.amount)) {
    throw new Error('amount must be an integer number of minor units (cents)')
  }
  if (fields.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(fields.date)) {
    throw new Error('date must be YYYY-MM-DD')
  }
  if (fields.time !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(fields.time)) {
    throw new Error('time must be HH:mm')
  }
  if (fields.currency !== undefined && !/^[A-Z]{3}$/.test(fields.currency)) {
    throw new Error('currency must be a 3-letter ISO 4217 code')
  }
  if (fields.categories !== undefined && !fields.categories.some((c) => c.trim())) {
    throw new Error('at least one category is required')
  }
  for (const line of [...(fields.categoryAmounts ?? []), ...(fields.products ?? [])]) {
    if (!Number.isSafeInteger(line.amount) || line.amount < 0) {
      throw new Error('breakdown amounts must be non-negative integer minor units (cents)')
    }
  }
  for (const { quantity, unitPrice } of fields.products ?? []) {
    if (quantity && !isValidQuantity(quantity)) {
      throw new Error('product quantity must be positive, and a whole number of items')
    }
    if (unitPrice !== undefined && (!Number.isSafeInteger(unitPrice) || unitPrice < 0)) {
      throw new Error('product unit price must be non-negative integer minor units (cents)')
    }
  }
}

/** Trim names, drop blanks and case-insensitive duplicates (first spelling wins). */
function cleanCategories(categories: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of categories) {
    const value = raw.trim()
    const key = value.toLocaleLowerCase()
    if (!value || seen.has(key)) continue
    seen.add(key)
    result.push(value)
  }
  return result
}

/** Normalise free-text fields so stored records are consistent. */
function clean<T extends ExpenseChanges>(fields: T): T {
  const result = { ...fields }
  if (result.categories) result.categories = cleanCategories(result.categories)
  if (result.categoryAmounts) {
    // Keep only amounts for categories the expense actually has.
    const keys = new Set((result.categories ?? []).map((c) => c.toLocaleLowerCase()))
    result.categoryAmounts = result.categoryAmounts
      .map((a) => ({ category: a.category.trim(), amount: a.amount }))
      .filter((a) => !result.categories || keys.has(a.category.toLocaleLowerCase()))
  }
  if (result.products) {
    // A product's category must be one of the expense's, spelt the same way.
    const byKey = new Map((result.categories ?? []).map((c) => [c.toLocaleLowerCase(), c]))
    result.products = result.products
      .map(({ category, ...p }) => {
        const match = result.categories
          ? byKey.get(category?.trim().toLocaleLowerCase() ?? '')
          : category
        return { ...p, name: p.name.trim(), ...(match ? { category: match } : {}) }
      })
      .filter((p) => p.name)
  }
  return result
}

/**
 * Unique non-blank values, ordered by how often they occur, then by first
 * appearance (expenses are newest first, so ties favour recent use).
 * Case-insensitive: the most recent spelling wins.
 */
function distinctByUsage(values: string[]): string[] {
  const counts = new Map<string, { value: string; count: number; order: number }>()
  for (const raw of values) {
    const value = raw?.trim()
    if (!value) continue
    const key = value.toLocaleLowerCase()
    const entry = counts.get(key)
    if (entry) entry.count++
    else counts.set(key, { value, count: 1, order: counts.size })
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.order - b.order)
    .map((e) => e.value)
}

export const useExpensesStore = defineStore('expenses', () => {
  const expenses = ref<Expense[]>([])
  const loaded = ref(false)
  const error = ref<Error | null>(null)

  /** Total per currency, in minor units. */
  const totals = computed(() => {
    const sums: Record<string, number> = {}
    for (const e of expenses.value) sums[e.currency] = (sums[e.currency] ?? 0) + e.amount
    return sums
  })

  /** Distinct shop names, most used first. */
  const shops = computed(() => distinctByUsage(expenses.value.map((e) => e.shop)))

  /** Distinct categories, most used first. */
  const categories = computed(() => distinctByUsage(expenses.value.flatMap((e) => e.categories)))

  /** Distinct product names, most bought first. */
  const products = computed(() =>
    distinctByUsage(expenses.value.flatMap((e) => e.products.map((p) => p.name))),
  )

  async function run<T>(action: () => Promise<T>): Promise<T> {
    try {
      error.value = null
      return await action()
    } catch (e) {
      error.value = e instanceof Error ? e : new Error(String(e))
      throw error.value
    }
  }

  async function reload(): Promise<void> {
    expenses.value = await getExpenseStorage().list()
  }

  function load(): Promise<void> {
    return run(async () => {
      await reload()
      loaded.value = true
    })
  }

  function add(input: NewExpense): Promise<Expense> {
    return run(async () => {
      assertValid(input)
      const now = Date.now()
      const expense: Expense = {
        id: crypto.randomUUID(),
        note: '',
        shop: '',
        time: '00:00',
        categoryAmounts: [],
        products: [],
        ...clean(input),
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      }
      await getExpenseStorage().put(expense)
      await reload()
      return expense
    })
  }

  function update(id: string, changes: ExpenseChanges): Promise<Expense> {
    return run(async () => {
      assertValid(changes)
      const storage = getExpenseStorage()
      const existing = await storage.get(id)
      if (!existing) throw new Error(`Expense ${id} not found`)
      const updated: Expense = { ...clean({ ...existing, ...changes }), updatedAt: Date.now() }
      await storage.put(updated)
      await reload()
      return updated
    })
  }

  function remove(id: string): Promise<void> {
    return run(async () => {
      await getExpenseStorage().remove(id)
      await reload()
    })
  }

  /** Undo a removal: bring a deleted expense back. */
  function restore(id: string): Promise<Expense> {
    return run(async () => {
      const storage = getExpenseStorage()
      const all = await storage.list({ includeDeleted: true })
      const existing = all.find((e) => e.id === id)
      if (!existing) throw new Error(`Expense ${id} not found`)
      // Bump updatedAt so a sync backend sees the restore as a newer change.
      const restored: Expense =
        existing.deletedAt === null
          ? existing
          : { ...existing, deletedAt: null, updatedAt: Date.now() }
      if (restored !== existing) await storage.put(restored)
      await reload()
      return restored
    })
  }

  return {
    expenses,
    loaded,
    error,
    totals,
    shops,
    categories,
    products,
    load,
    add,
    update,
    remove,
    restore,
  }
})
