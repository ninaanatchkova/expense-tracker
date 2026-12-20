import { describe, it, expect } from 'vitest'
import { formatUnitPrice, priceFields, priceInput } from '../products'

describe('priceFields', () => {
  it('uses the price as the total when there is no quantity', () => {
    expect(priceFields(250)).toEqual({ amount: 250 })
  })

  it('multiplies a per-item price by the number of items', () => {
    expect(priceFields(120, { value: 3, unit: 'pcs' })).toEqual({ amount: 360, unitPrice: 120 })
  })

  it('derives the price per kilogram or litre, rounded to minor units', () => {
    expect(priceFields(199, { value: 500, unit: 'g' })).toEqual({ amount: 199, unitPrice: 398 })
    expect(priceFields(199, { value: 1500, unit: 'ml' })).toEqual({ amount: 199, unitPrice: 133 })
    expect(priceFields(100, { value: 0.5, unit: 'g' })).toEqual({ amount: 100, unitPrice: 200000 })
  })
})

describe('priceInput', () => {
  it('shows the per-item price for items and the total otherwise', () => {
    expect(
      priceInput({
        name: 'Eggs',
        amount: 360,
        unitPrice: 120,
        quantity: { value: 3, unit: 'pcs' },
      }),
    ).toBe(120)
    expect(priceInput({ name: 'Eggs', amount: 360, quantity: { value: 3, unit: 'pcs' } })).toBe(120)
    expect(
      priceInput({ name: 'Ham', amount: 199, unitPrice: 398, quantity: { value: 500, unit: 'g' } }),
    ).toBe(199)
    expect(priceInput({ name: 'Bread', amount: 250 })).toBe(250)
  })
})

describe('formatUnitPrice', () => {
  it('names the basis', () => {
    expect(formatUnitPrice(120, 'pcs', 'EUR')).toBe('€1.20 / item')
    expect(formatUnitPrice(398, 'g', 'EUR')).toBe('€3.98 / kg')
    expect(formatUnitPrice(133, 'ml', 'EUR')).toBe('€1.33 / l')
  })
})
