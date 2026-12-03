import type { GlassMaterialKind } from '@/types'

/** 快照根：可以直接传元素，也可以传 getter，解决父组件 ref 晚于子组件挂载的问题。 */
export type GlassSnapshotRoot = HTMLElement | (() => HTMLElement | null) | null

export function resolveSnapshotRoot(root: GlassSnapshotRoot): HTMLElement | null {
  if (!root) return null
  if (typeof root !== 'function') return root
  try {
    return root()
  } catch {
    // getter 在 SSR 或节点销毁后可能访问到不存在的 document，安全降级
    return null
  }
}

export interface GlassOption {
  value: string
  label: string
  disabled?: boolean
}

/** 六个组件共用的材料档位；未指定时使用各组件自己的默认值。 */
export type GlassComponentMaterial = GlassMaterialKind
