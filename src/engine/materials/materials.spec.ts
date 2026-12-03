import { describe, expect, it } from 'vitest'
import { applyMaterialTuning, createMaterial } from './index'
import { parseColor } from '../core/color'

describe('material tuning', () => {
  it('倍率叠加在材质副本上，不污染共享预设', () => {
    const base = createMaterial('clear')
    const tuned = applyMaterialTuning(base, {
      refractionScale: 2,
      blurExtra: 3,
      fresnelScale: 0.5,
      opacityScale: 1.5,
    })
    expect(tuned.refraction).toBeCloseTo(base.refraction * 2)
    expect(tuned.blur).toBeCloseTo(base.blur + 3)
    expect(tuned.fresnelIntensity).toBeCloseTo(base.fresnelIntensity * 0.5)
    expect(tuned.opacity).toBeLessThanOrEqual(1)
    expect(base.refraction).not.toBe(tuned.refraction)
  })

  it('非法/NaN 调优参数不会破坏材质', () => {
    const base = createMaterial('frosted')
    const tuned = applyMaterialTuning(base, {
      refractionScale: Number.NaN,
      blurExtra: Number.POSITIVE_INFINITY,
    })
    expect(Number.isFinite(tuned.refraction)).toBe(true)
    expect(Number.isFinite(tuned.blur)).toBe(true)
  })
})

describe('parseColor', () => {
  it('支持 hex 与 rgb()', () => {
    expect(parseColor('#fff')).toEqual([1, 1, 1])
    expect(parseColor('#336699')).toEqual([0.2, 0.4, 0.6])
    expect(parseColor('rgb(255, 0, 0)')).toEqual([1, 0, 0])
  })
})
