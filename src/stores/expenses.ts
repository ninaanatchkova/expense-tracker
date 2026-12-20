import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { getExpenseStorage } from '@/storage'
import type { Expense, ExpenseChanges, NewExpense } from '@/storage'

function assertValid(fields: ExpenseChanges): void {
  if (fields.amount !== undefined && !Number.isSafeInteger(fields.amount)) {
    throw new Error('amount must be an integer number of minor units (cents)')
  }
  if (fields.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(fields.date)) {
    throw new Error('date must be YYYY-MM-DD')
  }
  if (fields.currency !== undefined && !/^[A-Z]{3}$/.test(fields.currency)) {
    throw new Error('currency must be a 3-letter ISO 4217 code')
  }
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
        ...input,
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
      const updated: Expense = { ...existing, ...changes, updatedAt: Date.now() }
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

  return { expenses, loaded, error, totals, load, add, update, remove }
})
