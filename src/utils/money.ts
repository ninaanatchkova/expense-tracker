/** Currency used for new expenses until the app has a currency setting. */
export const DEFAULT_CURRENCY = 'EUR'

/** Number of minor-unit digits for a currency, e.g. 2 for EUR, 0 for JPY. */
export function minorDigits(currency: string): number {
  return (
    new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  )
}

/**
 * Parse a user-typed amount into integer minor units without going through
 * floating point. Accepts "12", "12.5", "12,50", ".99". Returns null when the
 * text is not a valid non-negative amount for the currency.
 */
export function parseAmount(text: string, currency = DEFAULT_CURRENCY): number | null {
  const digits = minorDigits(currency)
  const match = /^(\d*)(?:[.,](\d*))?$/.exec(text.trim().replace(/\s/g, ''))
  if (!match) return null
  const [, whole = '', fraction = ''] = match
  if (whole === '' && fraction === '') return null
  if (fraction.length > digits) return null
  const cents = Number(whole || '0') * 10 ** digits + Number(fraction.padEnd(digits, '0') || '0')
  return Number.isSafeInteger(cents) ? cents : null
}

/** Minor units as plain text for an input, e.g. 1234 EUR -> "12.34"; parseAmount reverses it. */
export function amountToInput(minor: number, currency: string): string {
  const digits = minorDigits(currency)
  if (digits === 0) return String(minor)
  const text = String(minor).padStart(digits + 1, '0')
  return `${text.slice(0, -digits)}.${text.slice(-digits)}`
}

/** Format integer minor units for display, e.g. 1234 EUR -> "€12.34". */
export function formatAmount(minor: number, currency: string, locale?: string): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(
    minor / 10 ** minorDigits(currency),
  )
}

/** The currency's symbol in the given locale, e.g. "€". */
export function currencySymbol(currency: string, locale?: string): string {
  const parts = new Intl.NumberFormat(locale, { style: 'currency', currency }).formatToParts(0)
  return parts.find((p) => p.type === 'currency')?.value ?? currency
}
