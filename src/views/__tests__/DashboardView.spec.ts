import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryStorage, setExpenseStorage } from '@/storage'
import type { Expense } from '@/storage'
import router from '@/router'
import DashboardView from '../DashboardView.vue'

function expense(overrides: Partial<Expense>): Expense {
  return {
    id: crypto.randomUUID(),
    amount: 1000,
    currency: 'EUR',
    shop: 'Lidl',
    categories: ['Groceries'],
    categoryAmounts: [],
    products: [],
    date: '2026-12-20',
    time: '12:00',
    note: '',
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
    ...overrides,
  }
}

describe('DashboardView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 20, 18, 0))
  })
  afterEach(() => vi.useRealTimers())

  const mountView = async () => {
    const wrapper = mount(DashboardView, { global: { plugins: [router] } })
    await flushPromises()
    return wrapper
  }

  it('shows an empty state with a link to the form', async () => {
    setExpenseStorage(createMemoryStorage())
    const wrapper = await mountView()
    expect(wrapper.text()).toContain('No expenses yet.')
    expect(wrapper.findAll('a[href="/expenses/new"]').length).toBeGreaterThan(0)
  })

  it('lists expenses grouped by day, newest first, with totals', async () => {
    setExpenseStorage(
      createMemoryStorage([
        expense({ shop: 'Lidl', amount: 2340, time: '09:00' }),
        expense({ shop: 'Cafe', categories: ['Coffee'], amount: 350, time: '16:30' }),
        expense({ shop: 'Shell', categories: ['Fuel'], amount: 6000, date: '2026-11-30' }),
      ]),
    )
    const wrapper = await mountView()

    const headings = wrapper.findAll('.day-header h3').map((h) => h.text())
    expect(headings[0]).toBe('Today')
    expect(headings[1]).toMatch(/30/)
    expect(wrapper.findAll('.shop').map((s) => s.text())).toEqual(['Cafe', 'Lidl', 'Shell'])
    expect(wrapper.get('.day-total').text()).toBe('€26.90')

    const stats = wrapper.findAll('.stat').map((s) => s.text())
    expect(stats[0]).toContain('€26.90') // this month
    expect(stats[1]).toContain('€86.90') // all time
    expect(stats[1]).toContain('3 expenses')
  })

  it('deletes an expense and can undo it', async () => {
    const storage = createMemoryStorage([
      expense({ shop: 'Lidl', amount: 2340 }),
      expense({ shop: 'Cafe', amount: 350 }),
    ])
    setExpenseStorage(storage)
    const wrapper = await mountView()

    await wrapper.get('button[aria-label="Delete Lidl expense of €23.40"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.shop').map((s) => s.text())).toEqual(['Cafe'])
    expect(wrapper.get('[role="status"]').text()).toContain('Deleted Lidl')

    const undo = wrapper.findAll('[role="status"] button').find((b) => b.text() === 'Undo')!
    await undo.trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
    expect(
      wrapper
        .findAll('.shop')
        .map((s) => s.text())
        .sort(),
    ).toEqual(['Cafe', 'Lidl'])
    expect(await storage.list()).toHaveLength(2)
  })

  it('links each expense to its edit page', async () => {
    const lidl = expense({ shop: 'Lidl', amount: 2340 })
    setExpenseStorage(createMemoryStorage([lidl]))
    const wrapper = await mountView()
    expect(wrapper.get('a[aria-label="Edit Lidl expense of €23.40"]').attributes('href')).toBe(
      `/expenses/${lidl.id}/edit`,
    )
  })

  it('shows the products of each expense, with quantities and prices', async () => {
    setExpenseStorage(
      createMemoryStorage([
        expense({
          shop: 'Lidl',
          products: [
            { name: 'Milk', amount: 199, quantity: { value: 1000, unit: 'ml' }, unitPrice: 199 },
            { name: 'Bread', amount: 250 },
          ],
        }),
        expense({ shop: 'Shell', time: '08:00' }),
      ]),
    )
    const wrapper = await mountView()

    const rows = wrapper.findAll('.expense')
    expect(
      rows[0]!.findAll('.product').map((p) => p.findAll('span').map((part) => part.text())),
    ).toEqual([
      ['Milk', '1,000 ml · €1.99 / l', '€1.99'],
      ['Bread', '€2.50'],
    ])
    expect(rows[0]!.get('.products ul').attributes('aria-label')).toBe('Products bought at Lidl')
    expect(rows[0]!.find('.products-toggle').exists()).toBe(false)
    expect(rows[1]!.find('.products').exists()).toBe(false)
  })

  it('collapses long product lists behind a toggle', async () => {
    const products = ['Eggs', 'Flour', 'Sugar', 'Butter', 'Salt'].map((name) => ({
      name,
      amount: 100,
    }))
    setExpenseStorage(createMemoryStorage([expense({ products })]))
    const wrapper = await mountView()
    const names = () => wrapper.findAll('.product-name').map((p) => p.text())

    expect(names()).toEqual(['Eggs', 'Flour', 'Sugar'])
    const toggle = wrapper.get('.products-toggle')
    expect(toggle.text()).toContain('Show 2 more')
    expect(toggle.attributes('aria-expanded')).toBe('false')

    await toggle.trigger('click')
    expect(names()).toEqual(['Eggs', 'Flour', 'Sugar', 'Butter', 'Salt'])
    expect(toggle.text()).toContain('Show less')
    expect(toggle.attributes('aria-expanded')).toBe('true')

    await toggle.trigger('click')
    expect(names()).toHaveLength(3)
  })
})
