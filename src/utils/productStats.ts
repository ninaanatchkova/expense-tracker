import { productKey, unitPriceOf } from '@/storage'
import type { Expense, PriceBasis } from '@/storage'

/** One purchase of a product, priced per item, kilogram or litre. */
export interface Purchase {
  /** YYYY-MM-DD */
  date: string
  /** HH:mm */
  time: string
  shop: string
  currency: string
  basis: PriceBasis
  /** Integer minor units per `basis` */
  unitPrice: number
}

/** How often and at what prices a product has been bought. */
export interface ProductSummary {
  /** See productKey */
  key: string
  /** Name as most recently spelt. */
  name: string
  /** Number of times bought (product lines across expenses). */
  count: number
  /** Oldest first. */
  purchases: Purchase[]
}

/** A currency and basis prices can be compared in. */
export interface PriceUnit {
  currency: string
  basis: PriceBasis
}

const byTime = (a: Purchase, b: Purchase) => {
  const left = `${a.date}T${a.time}`
  const right = `${b.date}T${b.time}`
  return left === right ? 0 : left < right ? -1 : 1
}

/**
 * Every product in the (non-deleted) expenses, most bought first; ties go to
 * the most recently bought, then to the name.
 */
export function summarizeProducts(expenses: Expense[]): ProductSummary[] {
  const byKey = new Map<string, ProductSummary>()
  const latestAt = new Map<string, string>()
  for (const expense of expenses) {
    if (expense.deletedAt !== null) continue
    for (const line of expense.products ?? []) {
      const key = productKey(line.name)
      if (!key) continue
      const { amount, basis } = unitPriceOf(line)
      const purchase: Purchase = {
        date: expense.date,
        time: expense.time,
        shop: expense.shop.trim(),
        currency: expense.currency,
        basis,
        unitPrice: amount,
      }
      const at = `${expense.date}T${expense.time}`
      const summary = byKey.get(key)
      if (summary) {
        summary.count++
        summary.purchases.push(purchase)
        // Keep the most recent spelling of the name.
        if (at >= (latestAt.get(key) ?? '')) {
          summary.name = line.name.trim()
          latestAt.set(key, at)
        }
      } else {
        byKey.set(key, { key, name: line.name.trim(), count: 1, purchases: [purchase] })
        latestAt.set(key, at)
      }
    }
  }
  const summaries = [...byKey.values()]
  for (const summary of summaries) summary.purchases.sort(byTime)
  return summaries.sort((a, b) => {
    if (a.count !== b.count) return b.count - a.count
    const order = byTime(b.purchases.at(-1)!, a.purchases.at(-1)!)
    return order || a.name.localeCompare(b.name)
  })
}

/** The currencies and bases a product was priced in, most used first (ties: most recent). */
export function priceUnits(purchases: Purchase[]): PriceUnit[] {
  const units = new Map<string, PriceUnit & { count: number; last: number }>()
  purchases.forEach(({ currency, basis }, index) => {
    const id = `${currency}\n${basis}`
    const unit = units.get(id)
    if (unit) {
      unit.count++
      unit.last = index
    } else units.set(id, { currency, basis, count: 1, last: index })
  })
  return [...units.values()]
    .sort((a, b) => b.count - a.count || b.last - a.last)
    .map(({ currency, basis }) => ({ currency, basis }))
}

/** Shops a product was bought at, most used first (ties: most recent), by their latest spelling. */
export function shopsByUsage(purchases: Purchase[]): string[] {
  const shops = new Map<string, { name: string; count: number; last: number }>()
  purchases.forEach(({ shop }, index) => {
    const key = productKey(shop)
    const entry = shops.get(key)
    if (entry) {
      entry.count++
      entry.last = index
      entry.name = shop
    } else shops.set(key, { name: shop, count: 1, last: index })
  })
  return [...shops.values()].sort((a, b) => b.count - a.count || b.last - a.last).map((s) => s.name)
}

/** "/item", "/kg" or "/l". */
export function basisSuffix(basis: PriceBasis): string {
  return `/${basis}`
}
