import type { InjectionKey } from 'vue'
import type { GlassSnapshotRoot } from '@/components/shared'

/**
 * 全局玻璃配置。
 *
 * `snapshotRoot` 使用 getter 形式时可以等到根组件挂载完成后再解析真实节点；
 * `exclude` 用来排除不应进入背景纹理的节点（除组件自身的玻璃 Canvas 外）。
 */
export interface GlassLiquidOptions {
  /** 全局背景采样根；组件自身的 snapshotRoot 优先级更高 */
  snapshotRoot?: GlassSnapshotRoot
  /** 额外的排除规则；返回 true 的节点及其子树不会进入快照 */
  exclude?: (element: Element) => boolean
}

/** 通过 app.provide 注入的全局配置键 */
export const GLASS_LIQUID_OPTIONS: InjectionKey<GlassLiquidOptions> =
  Symbol('vue-liquid-glass-options')

/** 判断节点是否可以作为背景根：禁止把 body / documentElement 当作默认背景 */
export function isUsableSnapshotRoot(root: Element | null): root is HTMLElement {
  if (!root || typeof document === 'undefined') return false
  return root instanceof HTMLElement && root !== document.body && root !== document.documentElement
}
