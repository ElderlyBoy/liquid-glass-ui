import { describe, expect, it } from 'vitest'
import { Spring } from './Spring'

describe('Spring', () => {
  it('snapTo 直接落位并清空运动状态', () => {
    const spring = new Spring(3)
    spring.setTarget(9, 1)
    spring.snapTo(5)
    expect(spring.value).toBe(5)
    expect(spring.target).toBe(5)
    expect(spring.velocity).toBe(0)
    expect(spring.active).toBe(false)
  })

  it('欠阻尼弹簧会向目标推进并最终吸附', () => {
    const spring = new Spring(0, { stiffness: 300, damping: 24, restDelta: 0.02, restSpeed: 0.02 })
    spring.setTarget(100, 0)
    expect(spring.active).toBe(true)
    spring.advance(0.16)
    expect(spring.value).toBeGreaterThan(0)
    spring.advance(20)
    expect(spring.value).toBe(100)
    expect(spring.active).toBe(false)
  })

  it('运行途中修改目标不会跳变', () => {
    const spring = new Spring(0)
    spring.setTarget(100, 0)
    spring.advance(0.2)
    const before = spring.value
    spring.setTarget(50, 0.2)
    expect(spring.value).toBe(before)
    expect(spring.target).toBe(50)
    expect(spring.active).toBe(true)
  })

  it('setTuning 会重建阻尼参数', () => {
    const spring = new Spring(0, { stiffness: 300, damping: 24 })
    spring.setTarget(100, 0)
    spring.setTuning(2, 2, 0)
    expect(spring.config.stiffness).toBeCloseTo(600)
    expect(spring.config.damping).toBeCloseTo(48)
  })
})
