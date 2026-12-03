import { canUseRenderer, disposeRenderer, getRenderer, getRendererIfAvailable, Renderer } from './core/Renderer'
import { disposeSpringSystem } from './physics'

export { Renderer, getRenderer, getRendererIfAvailable, canUseRenderer, disposeRenderer }
export type { RendererStats } from './core/Renderer'
export { GlassSurface } from './core/GlassSurface'
export type { GlassSurfaceOptions } from './core/GlassSurface'
export { parseColor } from './core/color'
export { GLASS_MATERIALS, createMaterial } from './materials'
export type { GlassMaterial } from './materials'

// 弹簧与指针：组件层直接从这里取
export { Spring, getSpringSystem, clamp } from './physics'
export type { SpringConfig, SpringOptions, SpringHandle } from './physics'
export { getPointerTracker, DragController } from './interaction'
export type { PointerState as InteractionPointerState, DragOptions, DragDelta, DragEnd } from './interaction'

// 热更新时销毁旧渲染器：否则每次热替换都会新建一个 WebGL2 上下文
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    disposeRenderer()
    disposeSpringSystem()
  })
}
