import { describe, it, expect } from 'vitest'
import type { Expense, ProductLine } from '@/storage'
import { priceUnits, shopsByUsage, summarizeProducts } from '../productStats'

function expense(overrides: Partial<Expense>, products: ProductLine[] = []): Expense {
  return {
    id: crypto.randomUUID(),
    amount: 1000,
    currency: 'EUR',
    shop: 'Lidl',
    categories: ['Groceries'],
    categoryAmounts: [],
    products,
    date: '2026-12-20',
    time: '12:00',
    note: '',
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
    ...overrides,
  }
}

describe('summarizeProducts', () => {
  it('ranks products by how often they were bought, case-insensitively', () => {
    const summaries = summarizeProducts([
      expense({ date: '2026-12-01' }, [
        { name: 'milk', amount: 120 },
        { name: 'Bread', amount: 200 },
      ]),
      expense({ date: '2026-12-10' }, [{ name: 'Milk ', amount: 130 }]),
      expense({ date: '2026-12-05' }, [{ name: 'Eggs', amount: 300 }]),
    ])
    expect(summaries.map((s) => [s.name, s.count])).toEqual([
      ['Milk', 2],
      ['Eggs', 1], // ties: most recently bought first
      ['Bread', 1],
    ])
    expect(summaries[0]!.purchases.map((p) => p.unitPrice)).toEqual([120, 130])
  })

  it('skips deleted expenses and prices per kilogram', () => {
    const [cheese] = summarizeProducts([
      expense({ deletedAt: 5 }, [{ name: 'Cheese', amount: 999 }]),
      expense({}, [
        { name: 'Cheese', amount: 250, quantity: { value: 250, unit: 'g' }, unitPrice: 1000 },
      ]),
    ])
    expect(cheese!.count).toBe(1)
    expect(cheese!.purchases[0]).toMatchObject({ basis: 'kg', unitPrice: 1000 })
  })

  it('sorts purchases oldest first', () => {
    const [milk] = summarizeProducts([
      expense({ date: '2026-12-10' }, [{ name: 'Milk', amount: 2 }]),
      expense({ date: '2026-12-01', time: '18:00' }, [{ name: 'Milk', amount: 1 }]),
      expense({ date: '2026-12-01', time: '08:00' }, [{ name: 'Milk', amount: 0 }]),
    ])
    expect(milk!.purchases.map((p) => p.unitPrice)).toEqual([0, 1, 2])
  })
})

describe('priceUnits and shopsByUsage', () => {
  const [milk] = summarizeProducts([
    expense({ date: '2026-12-01', shop: 'Lidl' }, [{ name: 'Milk', amount: 1 }]),
    expense({ date: '2026-12-02', shop: 'Billa', currency: 'BGN' }, [{ name: 'Milk', amount: 2 }]),
    expense({ date: '2026-12-03', shop: 'lidl ' }, [{ name: 'Milk', amount: 3 }]),
  ])

  it('lists currencies and bases, most used first', () => {
    expect(priceUnits(milk!.purchases)).toEqual([
      { currency: 'EUR', basis: 'item' },
      { currency: 'BGN', basis: 'item' },
    ])
  })

  it('lists shops by usage with their latest spelling', () => {
    expect(shopsByUsage(milk!.purchases)).toEqual(['lidl', 'Billa'])
  })
})
