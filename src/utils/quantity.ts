import type { Quantity, QuantityUnit } from '@/storage'

/** Units offered for product quantities, in menu order. */
export const QUANTITY_UNITS: { value: QuantityUnit; label: string }[] = [
  { value: 'pcs', label: 'items' },
  { value: 'g', label: 'gr' },
  { value: 'ml', label: 'ml' },
]

export const DEFAULT_QUANTITY_UNIT: QuantityUnit = 'pcs'

export function isValidQuantity({ value, unit }: Quantity): boolean {
  return (
    QUANTITY_UNITS.some((u) => u.value === unit) &&
    Number.isFinite(value) &&
    value > 0 &&
    (unit !== 'pcs' || Number.isInteger(value))
  )
}

/**
 * Parse a user-typed quantity such as "500", "1.5" or "0,75". Returns null
 * unless it is a positive number, and a whole one for items.
 */
export function parseQuantity(text: string, unit: QuantityUnit): number | null {
  const normalized = text.trim().replace(/\s/g, '').replace(',', '.')
  if (!/^(\d+\.?\d*|\.\d+)$/.test(normalized)) return null
  const value = Number(normalized)
  return isValidQuantity({ value, unit }) ? value : null
}

/** A quantity for display, e.g. "500 gr", "1,000 ml", "2 items", "1 item". */
export function formatQuantity({ value, unit }: Quantity, locale?: string): string {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(value)
  if (unit === 'pcs') return `${number} ${value === 1 ? 'item' : 'items'}`
  return `${number} ${QUANTITY_UNITS.find((u) => u.value === unit)?.label ?? unit}`
}
