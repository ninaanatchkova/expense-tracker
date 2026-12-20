import { describe, it, expect, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryStorage, setExpenseStorage } from '@/storage'
import { useExpensesStore } from '@/stores/expenses'
import router from '@/router'
import EditExpenseView from '../EditExpenseView.vue'

describe('EditExpenseView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    setExpenseStorage(createMemoryStorage())
  })

  it('loads the expense into the form', async () => {
    const added = await useExpensesStore().add({
      amount: 999,
      currency: 'EUR',
      shop: 'Billa',
      categories: ['Groceries'],
      date: '2026-12-19',
    })
    setActivePinia(createPinia()) // fresh store: the view must load it
    const wrapper = mount(EditExpenseView, {
      props: { id: added.id },
      global: { plugins: [router] },
    })
    await flushPromises()
    expect(wrapper.get('h1').text()).toBe('Edit expense')
    expect((wrapper.get('input[role="combobox"]').element as HTMLInputElement).value).toBe('Billa')
  })

  it('says so when the expense does not exist', async () => {
    const wrapper = mount(EditExpenseView, {
      props: { id: 'missing' },
      global: { plugins: [router] },
    })
    await flushPromises()
    expect(wrapper.text()).toContain("doesn't exist or has been deleted")
    expect(wrapper.find('form').exists()).toBe(false)
  })
})
