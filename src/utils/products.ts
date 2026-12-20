import { PRICE_BASIS } from '@/storage'
import type { PriceRecord, ProductLine, Quantity, QuantityUnit } from '@/storage'
import { formatAmount } from './money'

/**
 * The stored price fields for what the user typed as the price. For items
 * the typed price is per item and the line total is price × count; for grams
 * and millilitres it is the total paid, and the unit price is per kg / litre.
 */
export function priceFields(
  price: number,
  quantity?: Quantity,
): Pick<ProductLine, 'amount' | 'unitPrice'> {
  if (!quantity) return { amount: price }
  if (quantity.unit === 'pcs') return { amount: price * quantity.value, unitPrice: price }
  return { amount: price, unitPrice: Math.round((price * 1000) / quantity.value) }
}

/** The price to show in the form's price field; the inverse of priceFields. */
export function priceInput(product: ProductLine): number {
  const { quantity } = product
  if (quantity?.unit !== 'pcs') return product.amount
  return product.unitPrice ?? Math.round(product.amount / quantity.value)
}

/** E.g. "€1.20 / item", "€3.98 / kg", "€1.99 / l". */
export function formatUnitPrice(unitPrice: number, unit: QuantityUnit, currency: string): string {
  return `${formatAmount(unitPrice, currency)} / ${PRICE_BASIS[unit]}`
}

/**
 * What to put in the price field from a price-history record, given the
 * quantity being entered (value null when not entered yet): the price per
 * item for items, or the price per kg / litre scaled to the quantity. Null
 * when the record is quoted per something else or there is no quantity to scale.
 */
export function priceFromRecord(
  record: Pick<PriceRecord, 'amount' | 'basis'>,
  unit: QuantityUnit,
  value: number | null,
): number | null {
  if (record.basis !== PRICE_BASIS[unit]) return null
  if (unit === 'pcs') return record.amount
  return value === null ? null : Math.round((record.amount * value) / 1000)
}
