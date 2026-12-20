/**
 * An expense as stored. Amounts are integer minor units (cents) to avoid
 * floating-point rounding errors.
 */
export interface Expense {
  id: string
  /** Integer minor units, e.g. 1234 = 12.34 */
  amount: number
  /** ISO 4217 code, e.g. "EUR" */
  currency: string
  /** Where the money was spent, e.g. "Lidl" */
  shop: string
  category: string
  /** Calendar date of the expense, YYYY-MM-DD (local wall clock) */
  date: string
  /** Time of day of the expense, HH:mm (local wall clock) */
  time: string
  note: string
  /** Epoch milliseconds */
  createdAt: number
  /** Epoch milliseconds; bumped on every change, including deletion */
  updatedAt: number
  /**
   * Epoch milliseconds when deleted. Deleted expenses are kept as tombstones
   * so a future sync backend (e.g. CloudKit) can propagate deletions.
   */
  deletedAt: number | null
}

/** Fields the caller supplies when creating an expense. */
export type NewExpense = Pick<Expense, 'amount' | 'currency' | 'category' | 'date'> &
  Partial<Pick<Expense, 'note' | 'shop' | 'time'>>

/** Fields the caller may change on an existing expense. */
export type ExpenseChanges = Partial<NewExpense>

export interface ListOptions {
  /** Include tombstones of deleted expenses. Default false. */
  includeDeleted?: boolean
}

/**
 * Persistence backend for expenses. The app only talks to this interface, so
 * IndexedDB, an in-memory store, or a remote/sync backend are interchangeable.
 */
export interface ExpenseStorage {
  /** Expenses sorted by date, newest first. */
  list(options?: ListOptions): Promise<Expense[]>
  /** Returns undefined if missing or deleted. */
  get(id: string): Promise<Expense | undefined>
  /** Insert or replace a full record as given (no timestamps are changed). */
  put(expense: Expense): Promise<void>
  /** Mark as deleted (tombstone). No-op if missing. */
  remove(id: string): Promise<void>
  /** Expenses (including tombstones) with updatedAt > since; for syncing. */
  changedSince(since: number): Promise<Expense[]>
}
