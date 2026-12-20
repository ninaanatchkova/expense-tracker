import type {
  Expense,
  PriceBasis,
  PriceRecord,
  ProductLine,
  ProductPrices,
  QuantityUnit,
} from './types'

/** What a unit's price is quoted per. */
export const PRICE_BASIS: Record<QuantityUnit, PriceBasis> = { pcs: 'item', g: 'kg', ml: 'l' }

/** The key product price histories are stored under. */
export function productKey(name: string): string {
  return name.trim().toLocaleLowerCase()
}

/**
 * A product line's price per item, kilogram or litre. Lines without a
 * quantity count as one item.
 */
export function unitPriceOf(line: ProductLine): { amount: number; basis: PriceBasis } {
  const { quantity } = line
  if (!quantity) return { amount: line.amount, basis: 'item' }
  const perUnit =
    quantity.unit === 'pcs' ? line.amount / quantity.value : (line.amount * 1000) / quantity.value
  return { amount: line.unitPrice ?? Math.round(perUnit), basis: PRICE_BASIS[quantity.unit] }
}

/**
 * Build a product's price history from expenses (deleted ones are skipped).
 * Purchases are replayed oldest first; each shop/currency/basis has its own
 * run of prices, and a repeat of the current price only moves its date on.
 */
export function buildPriceHistory(expenses: Expense[], key: string): ProductPrices | undefined {
  const purchases = expenses
    .filter((e) => e.deletedAt === null)
    .flatMap((expense) =>
      // Tolerate records from before products existed (e.g. mid-migration).
      (expense.products ?? [])
        .filter((line) => productKey(line.name) === key)
        .map((line) => ({ expense, line })),
    )
    .sort((a, b) => {
      const left = `${a.expense.date}T${a.expense.time}`
      const right = `${b.expense.date}T${b.expense.time}`
      return left === right ? a.expense.createdAt - b.expense.createdAt : left < right ? -1 : 1
    })
  if (!purchases.length) return undefined

  const prices: PriceRecord[] = []
  const current = new Map<string, PriceRecord>() // latest entry per shop/currency/basis
  for (const { expense, line } of purchases) {
    const { amount, basis } = unitPriceOf(line)
    const series = [productKey(expense.shop), expense.currency, basis].join('\n')
    const latest = current.get(series)
    if (latest && latest.amount === amount) {
      latest.date = expense.date
      latest.shop = expense.shop.trim() // keep the most recent spelling
      continue
    }
    const record = {
      amount,
      basis,
      currency: expense.currency,
      shop: expense.shop.trim(),
      date: expense.date,
    }
    prices.push(record)
    current.set(series, record)
  }
  const name = purchases[purchases.length - 1]!.line.name.trim()
  return { key, name, prices }
}

/** Price histories for every product in the expenses. */
export function buildAllPriceHistories(expenses: Expense[]): ProductPrices[] {
  const keys = new Set(
    expenses.flatMap((e) => (e.products ?? []).map((line) => productKey(line.name))),
  )
  return [...keys].flatMap((key) => (key ? (buildPriceHistory(expenses, key) ?? []) : []))
}
