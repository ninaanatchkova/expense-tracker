import { describe, it, expect } from 'vitest'
import { buildPriceHistory, productKey, unitPriceOf } from '../priceHistory'
import type { Expense, ProductLine } from '../types'

let created = 0
function bought(date: string, product: ProductLine, overrides: Partial<Expense> = {}): Expense {
  created++
  return {
    id: crypto.randomUUID(),
    amount: 10000,
    currency: 'EUR',
    shop: 'Lidl',
    categories: ['Groceries'],
    categoryAmounts: [],
    products: [product],
    date,
    time: '12:00',
    note: '',
    createdAt: created,
    updatedAt: created,
    deletedAt: null,
    ...overrides,
  }
}
const milk = (amount: number, name = 'Milk'): ProductLine => ({ name, amount })

describe('buildPriceHistory', () => {
  it('keeps one entry per price change, dated the last purchase at that price', () => {
    // Out of order on purpose: purchases are replayed by date.
    const expenses = [
      bought('2026-12-07', milk(120)),
      bought('2026-11-28', milk(100)),
      bought('2026-12-01', milk(100)),
    ]
    expect(buildPriceHistory(expenses, 'milk')).toEqual({
      key: 'milk',
      name: 'Milk',
      prices: [
        { amount: 100, basis: 'item', currency: 'EUR', shop: 'Lidl', date: '2026-12-01' },
        { amount: 120, basis: 'item', currency: 'EUR', shop: 'Lidl', date: '2026-12-07' },
      ],
    })
  })

  it('starts a new entry when a price comes back after a change', () => {
    const expenses = [
      bought('2026-12-01', milk(100)),
      bought('2026-12-07', milk(120)),
      bought('2026-12-10', milk(100)),
      bought('2026-12-12', milk(100)),
    ]
    expect(buildPriceHistory(expenses, 'milk')!.prices.map((p) => [p.amount, p.date])).toEqual([
      [100, '2026-12-01'],
      [120, '2026-12-07'],
      [100, '2026-12-12'],
    ])
  })

  it('tracks each shop, currency and basis separately', () => {
    const expenses = [
      bought('2026-12-01', milk(100), { shop: 'Lidl' }),
      bought('2026-12-02', milk(120), { shop: 'Billa' }),
      bought('2026-12-03', milk(100), { shop: 'lidl ' }), // same shop, same price
      bought('2026-12-04', milk(120), { shop: 'Billa' }),
      bought('2026-12-05', milk(110), { currency: 'USD' }),
      bought('2026-12-06', {
        name: 'Milk',
        amount: 199,
        quantity: { value: 1000, unit: 'ml' },
        unitPrice: 199,
      }),
    ]
    expect(buildPriceHistory(expenses, 'milk')!.prices).toEqual([
      { amount: 100, basis: 'item', currency: 'EUR', shop: 'lidl', date: '2026-12-03' },
      { amount: 120, basis: 'item', currency: 'EUR', shop: 'Billa', date: '2026-12-04' },
      { amount: 110, basis: 'item', currency: 'USD', shop: 'Lidl', date: '2026-12-05' },
      { amount: 199, basis: 'l', currency: 'EUR', shop: 'Lidl', date: '2026-12-06' },
    ])
  })

  it('orders purchases on the same day by time, matches names case-insensitively, skips deleted', () => {
    const expenses = [
      bought('2026-12-01', milk(130, 'MILK'), { time: '18:00' }),
      bought('2026-12-01', milk(100, 'milk '), { time: '08:00' }),
      bought('2026-12-02', milk(999), { deletedAt: 5 }),
      bought('2026-12-02', { name: 'Bread', amount: 250 }),
    ]
    const history = buildPriceHistory(expenses, productKey(' Milk'))!
    expect(history.name).toBe('MILK') // latest spelling
    expect(history.prices.map((p) => p.amount)).toEqual([100, 130])
    expect(buildPriceHistory(expenses, 'eggs')).toBeUndefined()
  })
})

describe('unitPriceOf', () => {
  it('quotes items per item and grams / millilitres per kg / litre', () => {
    expect(unitPriceOf({ name: 'Bread', amount: 250 })).toEqual({ amount: 250, basis: 'item' })
    expect(
      unitPriceOf({
        name: 'Eggs',
        amount: 360,
        unitPrice: 120,
        quantity: { value: 3, unit: 'pcs' },
      }),
    ).toEqual({ amount: 120, basis: 'item' })
    expect(unitPriceOf({ name: 'Eggs', amount: 360, quantity: { value: 3, unit: 'pcs' } })).toEqual(
      {
        amount: 120,
        basis: 'item',
      },
    )
    expect(unitPriceOf({ name: 'Ham', amount: 199, quantity: { value: 500, unit: 'g' } })).toEqual({
      amount: 398,
      basis: 'kg',
    })
    expect(
      unitPriceOf({
        name: 'Oil',
        amount: 450,
        unitPrice: 300,
        quantity: { value: 1500, unit: 'ml' },
      }),
    ).toEqual({ amount: 300, basis: 'l' })
  })
})
