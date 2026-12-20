import { describe, it, expect } from 'vitest'
import { formatQuantity, isValidQuantity, parseQuantity } from '../quantity'

describe('parseQuantity', () => {
  it('accepts positive amounts with a dot or comma', () => {
    expect(parseQuantity('500', 'g')).toBe(500)
    expect(parseQuantity(' 1.5 ', 'ml')).toBe(1.5)
    expect(parseQuantity('0,75', 'ml')).toBe(0.75)
    expect(parseQuantity('.5', 'g')).toBe(0.5)
    expect(parseQuantity('3', 'pcs')).toBe(3)
  })

  it('rejects zero, negatives, junk and fractional items', () => {
    for (const text of ['', '0', '-1', 'abc', '1.2.3', '1e3']) {
      expect(parseQuantity(text, 'g')).toBeNull()
    }
    expect(parseQuantity('1.5', 'pcs')).toBeNull()
  })
})

describe('isValidQuantity', () => {
  it('checks the unit and value', () => {
    expect(isValidQuantity({ value: 2, unit: 'pcs' })).toBe(true)
    expect(isValidQuantity({ value: Number.NaN, unit: 'g' })).toBe(false)
    expect(isValidQuantity({ value: 1, unit: 'kg' as never })).toBe(false)
  })
})

describe('formatQuantity', () => {
  it('formats the value with its unit label', () => {
    expect(formatQuantity({ value: 500, unit: 'g' }, 'en')).toBe('500 gr')
    expect(formatQuantity({ value: 1000, unit: 'ml' }, 'en')).toBe('1,000 ml')
    expect(formatQuantity({ value: 0.25, unit: 'ml' }, 'en')).toBe('0.25 ml')
    expect(formatQuantity({ value: 1, unit: 'pcs' }, 'en')).toBe('1 item')
    expect(formatQuantity({ value: 6, unit: 'pcs' }, 'en')).toBe('6 items')
  })
})
