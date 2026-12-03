import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import GlassButton from '@/components/GlassButton.vue'
import GlassActionButton from '@/components/GlassActionButton.vue'
import GlassTabs from '@/components/GlassTabs.vue'
import GlassSelect from '@/components/GlassSelect.vue'
import GlassCard from '@/components/GlassCard.vue'
import GlassSlideToConfirm from '@/components/GlassSlideToConfirm.vue'
import { disposeRenderer } from '@/engine/core/Renderer'

const tabs = [
  { value: 'overview', label: 'Overview' },
  { value: 'api', label: 'API' },
  { value: 'disabled', label: 'Disabled', disabled: true },
]
const options = [
  { value: 'apple', label: 'Apple' },
  { value: 'banana', label: 'Banana' },
]

afterEach(() => {
  disposeRenderer()
  document.body.innerHTML = ''
})

describe('component sizes', () => {
  it('六个组件都能以四种尺寸挂载', () => {
    for (const size of ['mini', 'small', 'medium', 'large'] as const) {
      const button = mount(GlassButton, { props: { size }, slots: { default: 'Go' } })
      expect(button.classes()).toContain(`is-${size}`)
      button.unmount()

      const card = mount(GlassCard, { props: { size }, slots: { default: 'Card' } })
      expect(card.classes()).toContain(`is-${size}`)
      card.unmount()

      const tabsWrapper = mount(GlassTabs, { props: { size, items: tabs } })
      expect(tabsWrapper.classes()).toContain(`is-${size}`)
      tabsWrapper.unmount()

      const selectWrapper = mount(GlassSelect, { props: { size, options } })
      expect(selectWrapper.classes()).toContain(`is-${size}`)
      selectWrapper.unmount()

      const action = mount(GlassActionButton, { props: { size } })
      expect(action.classes()).toContain(`is-${size}`)
      action.unmount()

      const slide = mount(GlassSlideToConfirm, { props: { size } })
      expect(slide.classes()).toContain(`is-${size}`)
      slide.unmount()
    }
  })
})

describe('GlassActionButton', () => {
  it('Promise 成功时进入 success；异常时进入 error 且不抛出', async () => {
    const action = vi.fn().mockResolvedValue('ok')
    const wrapper = mount(GlassActionButton, { props: { action }, slots: { default: 'Run' } })
    await wrapper.trigger('click')
    await flushPromises()
    expect(action).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('success')).toHaveLength(1)
    wrapper.unmount()

    const failing = vi.fn().mockRejectedValue(new Error('nope'))
    const failed = mount(GlassActionButton, { props: { action: failing } })
    await failed.trigger('click')
    await flushPromises()
    expect(failed.emitted('error')).toHaveLength(1)
    failed.unmount()
  })

  it('pending 期间重复点击不会重复执行 action', async () => {
    let resolve: () => void = () => undefined
    const action = vi.fn(
      () =>
        new Promise<void>((done) => {
          resolve = done
        }),
    )
    const wrapper = mount(GlassActionButton, { props: { action } })
    await wrapper.trigger('click')
    await wrapper.trigger('click')
    expect(action).toHaveBeenCalledTimes(1)
    resolve()
    await flushPromises()
    wrapper.unmount()
  })
})

describe('GlassTabs controlled / uncontrolled', () => {
  it('受控模式以 modelValue 为准并发出事件', async () => {
    const wrapper = mount(GlassTabs, { props: { items: tabs, modelValue: 'overview' } })
    const buttons = wrapper.findAll('.glass-tabs__tab')
    await buttons[1]!.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['api'])
    expect(wrapper.emitted('change')?.[0]).toEqual(['api'])
    // 父组件没有回写 modelValue，视图必须保持 overview
    expect(buttons[0]!.classes()).toContain('is-active')
    wrapper.unmount()
  })

  it('非受控模式使用 defaultValue 并在内部切换', async () => {
    const wrapper = mount(GlassTabs, { props: { items: tabs, defaultValue: 'overview' } })
    const buttons = wrapper.findAll('.glass-tabs__tab')
    await buttons[1]!.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['api'])
    expect(buttons[1]!.classes()).toContain('is-active')
    wrapper.unmount()
  })

  it('点击禁用项不切换、不发出事件', async () => {
    const wrapper = mount(GlassTabs, { props: { items: tabs, defaultValue: 'overview' } })
    await wrapper.findAll('.glass-tabs__tab')[2]!.trigger('click')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    wrapper.unmount()
  })
})

describe('GlassSelect controlled / uncontrolled', () => {
  it('受控模式点击选项发出事件，但不覆盖父值', async () => {
    const wrapper = mount(GlassSelect, { props: { options, modelValue: 'apple' } })
    await wrapper.find('.glass-select__trigger').trigger('click')
    const items = wrapper.findAll('.glass-select__option')
    await items[1]!.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['banana'])
    expect(wrapper.find('.glass-select__value').text()).toBe('Apple')
    wrapper.unmount()
  })

  it('非受控模式 defaultValue 初始化并更新显示值', async () => {
    const wrapper = mount(GlassSelect, { props: { options, defaultValue: 'apple' } })
    await wrapper.find('.glass-select__trigger').trigger('click')
    const items = wrapper.findAll('.glass-select__option')
    await items[1]!.trigger('click')
    expect(wrapper.find('.glass-select__value').text()).toBe('Banana')
    expect(wrapper.emitted('change')?.[0]).toEqual(['banana'])
    wrapper.unmount()
  })

  it('Escape 关闭面板并恢复触发器焦点', async () => {
    const wrapper = mount(GlassSelect, { props: { options }, attachTo: document.body })
    const trigger = wrapper.find('.glass-select__trigger')
    await trigger.trigger('click')
    await wrapper.find('.glass-select__panel').trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('.glass-select').classes()).not.toContain('is-open')
    expect(document.activeElement).toBe(trigger.element)
    wrapper.unmount()
  })
})
