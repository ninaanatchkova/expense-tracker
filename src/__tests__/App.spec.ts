import { describe, it, expect } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryStorage, setExpenseStorage } from '@/storage'
import router from '@/router'
import App from '../App.vue'

describe('App', () => {
  it('shows the dashboard at the root URL', async () => {
    setExpenseStorage(createMemoryStorage())
    router.push('/')
    await router.isReady()
    const wrapper = mount(App, { global: { plugins: [createPinia(), router] } })
    await flushPromises()
    expect(wrapper.get('h1').text()).toBe('Expenses')
  })
})
