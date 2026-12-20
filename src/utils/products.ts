import type { ProductLine, Quantity, QuantityUnit } from '@/storage'
import { formatAmount } from './money'

/** What a product's unit price is quoted per: one item, a kilogram or a litre. */
export const UNIT_PRICE_BASIS: Record<QuantityUnit, string> = { pcs: 'item', g: 'kg', ml: 'l' }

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
  return `${formatAmount(unitPrice, currency)} / ${UNIT_PRICE_BASIS[unit]}`
}
