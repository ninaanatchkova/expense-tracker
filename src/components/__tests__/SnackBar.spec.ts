import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import SnackBar from '../SnackBar.vue'

describe('SnackBar', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('emits the action and dismisses itself after the timeout', async () => {
    const wrapper = mount(SnackBar, {
      props: { message: 'Deleted Lidl', actionLabel: 'Undo', timeout: 5000 },
    })
    expect(wrapper.get('[role="status"]').text()).toContain('Deleted Lidl')
    await wrapper.findAll('button')[0]!.trigger('click')
    expect(wrapper.emitted('action')).toHaveLength(1)

    vi.advanceTimersByTime(4999)
    expect(wrapper.emitted('dismiss')).toBeUndefined()
    vi.advanceTimersByTime(1)
    expect(wrapper.emitted('dismiss')).toHaveLength(1)
  })

  it('pauses the countdown while hovered and restarts it for a new message', async () => {
    const wrapper = mount(SnackBar, { props: { message: 'One', timeout: 1000 } })
    await wrapper.trigger('mouseenter')
    vi.advanceTimersByTime(5000)
    expect(wrapper.emitted('dismiss')).toBeUndefined()

    await wrapper.trigger('mouseleave')
    vi.advanceTimersByTime(600)
    await wrapper.setProps({ message: 'Two' })
    vi.advanceTimersByTime(600)
    expect(wrapper.emitted('dismiss')).toBeUndefined()
    vi.advanceTimersByTime(400)
    expect(wrapper.emitted('dismiss')).toHaveLength(1)
  })
})
