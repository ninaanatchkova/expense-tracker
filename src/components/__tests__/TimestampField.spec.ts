import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import TimestampField from '../TimestampField.vue'

function mountField(modelValue: string | null = null) {
  const wrapper = mount(TimestampField, {
    props: {
      modelValue,
      'onUpdate:modelValue': (v: string | null) => wrapper.setProps({ modelValue: v }),
    },
  })
  return wrapper
}

describe('TimestampField', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 20, 14, 5, 30))
  })
  afterEach(() => vi.useRealTimers())

  it('shows the current time and keeps it up to date', async () => {
    const wrapper = mountField()
    expect(wrapper.get('time').attributes('datetime')).toBe('2026-12-20T14:05')
    expect(wrapper.text()).toContain('Current time')

    await vi.advanceTimersByTimeAsync(60_000)
    expect(wrapper.get('time').attributes('datetime')).toBe('2026-12-20T14:06')
  })

  it('lets the user pick another date and time, then go back to now', async () => {
    const wrapper = mountField()
    await wrapper.get('button').trigger('click') // Change
    const input = wrapper.get('input[type="datetime-local"]')
    expect((input.element as HTMLInputElement).value).toBe('2026-12-20T14:05')

    await input.setValue('2026-12-18T09:30')
    expect(wrapper.props('modelValue')).toBe('2026-12-18T09:30')

    await wrapper.get('button[aria-label="Done"]').trigger('click')
    expect(wrapper.get('time').attributes('datetime')).toBe('2026-12-18T09:30')
    expect(wrapper.text()).not.toContain('Current time')

    // A custom time does not tick.
    await vi.advanceTimersByTimeAsync(120_000)
    expect(wrapper.get('time').attributes('datetime')).toBe('2026-12-18T09:30')

    const useNow = wrapper.findAll('button').find((b) => b.text().includes('Use current time'))!
    await useNow.trigger('click')
    expect(wrapper.props('modelValue')).toBeNull()
    expect(wrapper.get('time').attributes('datetime')).toBe('2026-12-20T14:07')
  })
})
