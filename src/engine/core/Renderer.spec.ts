import { afterEach, describe, expect, it, vi } from 'vitest'
import { disposeRenderer, getRendererIfAvailable } from './Renderer'

afterEach(() => {
  disposeRenderer()
})

describe('Renderer singleton', () => {
  it('没有 WebGL2 时仍返回共享实例并允许注册/注销表面', () => {
    // jsdom 没有 WebGL2 / Canvas2D；统一返回 null，验证降级路径
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)

    const renderer = getRendererIfAvailable()
    expect(renderer).not.toBeNull()
    expect(getRendererIfAvailable()).toBe(renderer)
    expect(renderer?.available).toBe(false)

    const host = document.createElement('div')
    const canvas = document.createElement('canvas')
    document.body.append(host, canvas)
    const surface = renderer!.registerSurface({ host, canvas, snapshotRoot: host })
    expect(renderer!.getStats().surfaces).toBe(1)
    expect(surface.fallback).toBe(true)

    renderer!.unregisterSurface(surface)
    expect(renderer!.getStats().surfaces).toBe(0)
  })

  it('服务端导入不会创建浏览器渲染器', async () => {
    const previousWindow = globalThis.window
    const previousDocument = globalThis.document
    // @ts-expect-error 测试中模拟 node 环境
    delete globalThis.window
    // @ts-expect-error 测试中模拟 node 环境
    delete globalThis.document
    expect(getRendererIfAvailable()).toBeNull()
    globalThis.window = previousWindow
    globalThis.document = previousDocument
  })
})
