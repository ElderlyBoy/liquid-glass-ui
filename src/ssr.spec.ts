// @vitest-environment node
import { describe, expect, it } from 'vitest'

describe('SSR import safety', () => {
  it('在 node 环境导入组件库不会访问 document / window / WebGL', async () => {
    expect(typeof window).toBe('undefined')
    expect(typeof document).toBe('undefined')

    const lib = await import('../src/index')
    expect(typeof lib.GlassLiquidPlugin).toBe('object')
    expect(typeof lib.GlassButton).toBe('object')
    expect(typeof lib.GlassActionButton).toBe('object')
    expect(typeof lib.GlassTabs).toBe('object')
    expect(typeof lib.GlassSlideToConfirm).toBe('object')
    expect(typeof lib.GlassCard).toBe('object')
    expect(typeof lib.GlassSelect).toBe('object')
  })
})
