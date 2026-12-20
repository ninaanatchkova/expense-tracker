import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryStorage, setExpenseStorage } from '@/storage'
import type { ExpenseStorage } from '@/storage'
import { useExpensesStore } from '@/stores/expenses'
import ExpenseForm from '../ExpenseForm.vue'

describe('ExpenseForm', () => {
  let storage: ExpenseStorage

  beforeEach(() => {
    setActivePinia(createPinia())
    storage = createMemoryStorage()
    setExpenseStorage(storage)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 20, 14, 5))
  })
  afterEach(() => vi.useRealTimers())

  const fill = async (
    wrapper: ReturnType<typeof mount>,
    shop: string,
    category: string,
    amount: string,
  ) => {
    const [shopInput, categoryInput, amountInput] = wrapper
      .findAll('input')
      .filter((i) => i.attributes('type') === 'text')
    await shopInput!.setValue(shop)
    await categoryInput!.setValue(category)
    await amountInput!.setValue(amount)
  }

  it('shows errors only after trying to save, and saves nothing', async () => {
    const wrapper = mount(ExpenseForm)
    expect(wrapper.findAll('.field-error')).toHaveLength(0)

    await wrapper.get('form').trigger('submit')
    expect(wrapper.findAll('.field-error').map((e) => e.text())).toEqual([
      'error Enter the shop name',
      'error Enter a category',
      'error Enter the amount',
    ])

    await fill(wrapper, 'Lidl', 'Groceries', '12.345')
    expect(wrapper.get('.field-error').text()).toContain('valid amount')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(await storage.list()).toEqual([])
    expect(wrapper.emitted('saved')).toBeUndefined()
  })

  it('saves at the current time by default', async () => {
    const wrapper = mount(ExpenseForm)
    await fill(wrapper, '  Lidl ', 'Groceries', '23,40')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const [saved] = await storage.list()
    expect(saved).toMatchObject({
      shop: 'Lidl',
      category: 'Groceries',
      amount: 2340,
      currency: 'EUR',
      date: '2026-12-20',
      time: '14:05',
    })
    expect(wrapper.emitted('saved')?.[0]).toEqual([saved])
  })

  it('saves at a chosen time', async () => {
    const wrapper = mount(ExpenseForm)
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Change'))!
      .trigger('click')
    await wrapper.get('input[type="datetime-local"]').setValue('2026-12-18T09:30')
    await fill(wrapper, 'Billa', 'Groceries', '5')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(await storage.list()).toMatchObject([{ date: '2026-12-18', time: '09:30', amount: 500 }])
  })

  it('suggests shops and categories from past expenses', async () => {
    const store = useExpensesStore()
    await store.add({
      amount: 1,
      currency: 'EUR',
      shop: 'Kaufland',
      category: 'Household',
      date: '2026-12-01',
    })
    const wrapper = mount(ExpenseForm, { attachTo: document.body })
    const [shopInput, categoryInput] = wrapper.findAll('input[role="combobox"]')
    const suggestionsFor = (input: typeof shopInput) =>
      wrapper
        .get(`#${CSS.escape(input!.attributes('aria-controls')!)}`)
        .findAll('.suggestion-text')
        .map((o) => o.text())
    await shopInput!.trigger('focus')
    expect(shopInput!.attributes('aria-expanded')).toBe('true')
    expect(suggestionsFor(shopInput)).toEqual(['Kaufland'])
    await shopInput!.trigger('blur')
    await categoryInput!.trigger('focus')
    expect(suggestionsFor(categoryInput)).toEqual(['Household'])
    wrapper.unmount()
  })

  it('edits an existing expense, keeping its currency', async () => {
    const store = useExpensesStore()
    const original = await store.add({
      amount: 2340,
      currency: 'USD',
      shop: 'Lidl',
      category: 'Groceries',
      date: '2026-12-18',
      time: '09:30',
    })
    const wrapper = mount(ExpenseForm, { props: { expense: original } })

    const [shopInput, categoryInput, amountInput] = wrapper
      .findAll('input')
      .filter((i) => i.attributes('type') === 'text')
    expect((shopInput!.element as HTMLInputElement).value).toBe('Lidl')
    expect((categoryInput!.element as HTMLInputElement).value).toBe('Groceries')
    expect((amountInput!.element as HTMLInputElement).value).toBe('23.40')
    expect(wrapper.get('time').attributes('datetime')).toBe('2026-12-18T09:30')
    expect(wrapper.get('button[type="submit"]').text()).toContain('Save changes')

    await shopInput!.setValue('Billa')
    await amountInput!.setValue('25')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const all = await storage.list()
    expect(all).toHaveLength(1)
    expect(all[0]).toMatchObject({
      id: original.id,
      shop: 'Billa',
      amount: 2500,
      currency: 'USD',
      date: '2026-12-18',
      time: '09:30',
      createdAt: original.createdAt,
    })
    expect(wrapper.emitted('saved')?.[0]).toEqual([all[0]])
  })
})
