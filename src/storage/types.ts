/** Part of an expense's total attributed to one of its categories. */
export interface CategoryAmount {
  category: string
  /** Integer minor units */
  amount: number
}

/** Unit of a product quantity: millilitres, grams or a count of items. */
export type QuantityUnit = 'ml' | 'g' | 'pcs'

export interface Quantity {
  /** Positive; a whole number for 'pcs' */
  value: number
  unit: QuantityUnit
}

/** A product bought as part of an expense, with the price paid for it. */
export interface ProductLine {
  name: string
  /** Total paid for this line, integer minor units (for items: unit price × count). */
  amount: number
  /** How much was bought, when known. */
  quantity?: Quantity
  /**
   * Price per item, per kilogram (unit 'g') or per litre (unit 'ml'), in
   * integer minor units, rounded. Present whenever `quantity` is.
   */
  unitPrice?: number
  /** One of the expense's `categories`, when the product is assigned to one. */
  category?: string
}

/** How an expense was paid. */
export type PaymentMethod = 'card' | 'cash' | 'revolut'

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
  /** Tags describing the expense, e.g. ["Groceries", "Household"]. At least one. */
  categories: string[]
  /** Optional split of the total across `categories`; may cover only part of it. */
  categoryAmounts: CategoryAmount[]
  /** Optional itemised products; may cover only part of the total. */
  products: ProductLine[]
  /** Calendar date of the expense, YYYY-MM-DD (local wall clock) */
  date: string
  /** Time of day of the expense, HH:mm (local wall clock) */
  time: string
  note: string
  /** How it was paid; absent on expenses logged before this was recorded. */
  paymentMethod?: PaymentMethod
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
export type NewExpense = Pick<Expense, 'amount' | 'currency' | 'categories' | 'date'> &
  Partial<
    Pick<Expense, 'note' | 'shop' | 'time' | 'categoryAmounts' | 'products' | 'paymentMethod'>
  >

/** Fields the caller may change on an existing expense. */
export type ExpenseChanges = Partial<NewExpense>

/** What a product price is quoted per: one item, a kilogram or a litre. */
export type PriceBasis = 'item' | 'kg' | 'l'

/**
 * One price in a product's history. A new entry starts whenever the price
 * changes at that shop (in that currency and basis); while it stays the same,
 * `date` moves forward to the latest purchase at that price.
 */
export interface PriceRecord {
  /** Integer minor units per `basis` */
  amount: number
  basis: PriceBasis
  currency: string
  shop: string
  /** Latest date (YYYY-MM-DD) the product was bought at this price, before it changed. */
  date: string
}

/** Price history of one product, derived from the expenses that list it. */
export interface ProductPrices {
  /** Trimmed, lowercased product name; the record's key. */
  key: string
  /** Product name as most recently spelt. */
  name: string
  /** Oldest first. */
  prices: PriceRecord[]
}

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
  /** All product price histories, by name. */
  listPrices(): Promise<ProductPrices[]>
  /** A product's price history by key (see productKey); undefined if none. */
  getPrices(key: string): Promise<ProductPrices | undefined>
  /** Insert or replace a product's price history. */
  putPrices(prices: ProductPrices): Promise<void>
  /** Delete a product's price history. No-op if missing. */
  removePrices(key: string): Promise<void>
}
