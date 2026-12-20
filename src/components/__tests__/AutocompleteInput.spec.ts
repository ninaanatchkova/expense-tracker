import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import AutocompleteInput from '../AutocompleteInput.vue'

function mountWith(initial = '', suggestions = ['Cafe Lidlo', 'Lidl', 'Billa', 'Kaufland']) {
  const value = ref(initial)
  const wrapper = mount(AutocompleteInput, {
    props: {
      label: 'Shop',
      suggestions,
      modelValue: value.value,
      'onUpdate:modelValue': (v: string) => {
        value.value = v
        wrapper.setProps({ modelValue: v })
      },
    },
    attachTo: document.body,
  })
  return { wrapper, value, input: wrapper.get('input') }
}

const options = (wrapper: ReturnType<typeof mountWith>['wrapper']) =>
  wrapper.findAll('[role="option"] .suggestion-text').map((o) => o.text())

describe('AutocompleteInput', () => {
  it('is a labelled combobox', () => {
    const { wrapper, input } = mountWith()
    expect(input.attributes('role')).toBe('combobox')
    expect(wrapper.get('label').attributes('for')).toBe(input.attributes('id'))
    wrapper.unmount()
  })

  it('shows all suggestions on focus and filters while typing, prefix matches first', async () => {
    const { wrapper, input } = mountWith()
    await input.trigger('focus')
    expect(input.attributes('aria-expanded')).toBe('true')
    expect(options(wrapper)).toEqual(['Cafe Lidlo', 'Lidl', 'Billa', 'Kaufland'])

    await input.setValue('li')
    expect(options(wrapper)).toEqual(['Lidl', 'Cafe Lidlo'])
    expect(wrapper.find('mark').text()).toBe('Li')
    wrapper.unmount()
  })

  it('accepts free text that matches nothing', async () => {
    const { wrapper, input, value } = mountWith()
    await input.trigger('focus')
    await input.setValue('New Shop')
    expect(value.value).toBe('New Shop')
    expect(input.attributes('aria-expanded')).toBe('false')
    wrapper.unmount()
  })

  it('selects with the keyboard without submitting the form', async () => {
    const { wrapper, input, value } = mountWith()
    await input.trigger('focus')
    await input.setValue('l')
    await input.trigger('keydown', { key: 'ArrowDown' })
    await input.trigger('keydown', { key: 'ArrowDown' })
    const activeId = input.attributes('aria-activedescendant')
    expect(wrapper.get(`#${CSS.escape(activeId!)} .suggestion-text`).text()).toBe('Cafe Lidlo')

    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true })
    input.element.dispatchEvent(enter)
    await wrapper.vm.$nextTick()
    expect(enter.defaultPrevented).toBe(true)
    expect(value.value).toBe('Cafe Lidlo')
    expect(input.attributes('aria-expanded')).toBe('false')
    wrapper.unmount()
  })

  it('lets Enter through when no suggestion is highlighted', async () => {
    const { wrapper, input } = mountWith()
    await input.trigger('focus')
    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true })
    input.element.dispatchEvent(enter)
    expect(enter.defaultPrevented).toBe(false)
    wrapper.unmount()
  })

  it('selects a suggestion on click and closes on Escape', async () => {
    const { wrapper, input, value } = mountWith()
    await input.trigger('focus')
    await wrapper.findAll('[role="option"]')[2]!.trigger('click')
    expect(value.value).toBe('Billa')

    await input.setValue('')
    expect(input.attributes('aria-expanded')).toBe('true')
    await input.trigger('keydown', { key: 'Escape' })
    expect(input.attributes('aria-expanded')).toBe('false')
    wrapper.unmount()
  })

  it('shows an error linked to the input', () => {
    const wrapper = mount(AutocompleteInput, {
      props: { label: 'Shop', suggestions: [], modelValue: '', error: 'Enter the shop name' },
    })
    const input = wrapper.get('input')
    expect(input.attributes('aria-invalid')).toBe('true')
    expect(wrapper.get(`#${CSS.escape(input.attributes('aria-describedby')!)}`).text()).toContain(
      'Enter the shop name',
    )
  })
})
