import { describe, it, expect, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryStorage, setExpenseStorage } from '@/storage'
import type { Expense, ProductLine } from '@/storage'
import router from '@/router'
import ProductsView from '../ProductsView.vue'

function expense(overrides: Partial<Expense>, products: ProductLine[]): Expense {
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

describe('ProductsView', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    await router.push('/products')
  })

  const mountView = async () => {
    const wrapper = mount(ProductsView, { global: { plugins: [router] } })
    await flushPromises()
    return wrapper
  }

  it('shows an empty state without products', async () => {
    setExpenseStorage(createMemoryStorage())
    const wrapper = await mountView()
    expect(wrapper.text()).toContain('No products yet.')
  })

  it('lists products by purchase count and charts the selected one', async () => {
    setExpenseStorage(
      createMemoryStorage([
        expense({ date: '2026-12-01' }, [
          { name: 'Milk', amount: 120 },
          { name: 'Bread', amount: 200 },
        ]),
        expense({ date: '2026-12-08', shop: 'Billa' }, [{ name: 'Milk', amount: 150 }]),
        expense({ date: '2026-12-15' }, [{ name: 'Milk', amount: 130 }]),
      ]),
    )
    const wrapper = await mountView()

    const names = wrapper.findAll('.product-name').map((n) => n.text())
    expect(names).toEqual(['Milk', 'Bread'])
    expect(wrapper.find('.product').text()).toContain('Bought 3 times')
    expect(wrapper.find('.product').text()).toContain('€1.20/item – €1.50/item')
    expect(wrapper.find('#chart-heading').text()).toBe('Milk price')
    expect(wrapper.findAll('circle.dot')).toHaveLength(3)
    expect(wrapper.findAll('.legend li').map((l) => l.text())).toEqual(['Lidl', 'Billa'])

    await wrapper.findAll('.product')[1]!.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.product).toBe('bread')
    expect(wrapper.find('#chart-heading').text()).toBe('Bread price')
    expect(wrapper.findAll('circle.dot')).toHaveLength(1)
  })
})
