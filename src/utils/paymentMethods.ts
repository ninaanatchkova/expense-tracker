import type { Expense, PaymentMethod } from '@/storage'

export interface PaymentMethodInfo {
  value: PaymentMethod
  label: string
  /** Material Symbols name */
  icon: string
}

/**
 * Payment methods in the order they are offered. Each has a colour in
 * main.css, applied to any element with `data-method` set to its value.
 */
export const PAYMENT_METHODS: readonly PaymentMethodInfo[] = [
  { value: 'card', label: 'Credit card', icon: 'credit_card' },
  { value: 'cash', label: 'Cash', icon: 'payments' },
  { value: 'revolut', label: 'Revolut', icon: 'smartphone' },
]

export const DEFAULT_PAYMENT_METHOD: PaymentMethod = 'card'

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return PAYMENT_METHODS.some((m) => m.value === value)
}

export function paymentMethodInfo(value: PaymentMethod | undefined): PaymentMethodInfo | undefined {
  return PAYMENT_METHODS.find((m) => m.value === value)
}

/** Spending paid one way, or (method undefined) by expenses logged without a method. */
export interface PaymentMethodTotal {
  method: PaymentMethod | undefined
  /** Integer minor units */
  amount: number
  /** Number of expenses paid this way. */
  count: number
}

export interface PaymentMethodBreakdown {
  /** Integer minor units; the sum of all rows. */
  total: number
  /** Methods with spending, largest first; the unrecorded row, if any, last. */
  rows: PaymentMethodTotal[]
}

/** How the (non-deleted) expenses in one currency divide across payment methods. */
export function summarizePaymentMethods(
  expenses: Expense[],
  currency: string,
): PaymentMethodBreakdown {
  const rows = new Map<PaymentMethod | undefined, PaymentMethodTotal>()
  for (const expense of expenses) {
    if (expense.deletedAt !== null || expense.currency !== currency) continue
    const method = expense.paymentMethod
    const row = rows.get(method)
    if (row) {
      row.amount += expense.amount
      row.count++
    } else rows.set(method, { method, amount: expense.amount, count: 1 })
  }
  const order = (m: PaymentMethod | undefined) => PAYMENT_METHODS.findIndex((p) => p.value === m)
  const result = [...rows.values()].sort(
    (a, b) =>
      Number(a.method === undefined) - Number(b.method === undefined) ||
      b.amount - a.amount ||
      order(a.method) - order(b.method),
  )
  return { total: result.reduce((sum, row) => sum + row.amount, 0), rows: result }
}
