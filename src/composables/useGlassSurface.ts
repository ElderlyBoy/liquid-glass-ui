import {
  nextTick,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue'
import { getRenderer } from '@/engine'
import type { GlassSurface } from '@/engine'
import {
  applyMaterialTuning,
  createMaterial,
  type GlassMaterial,
  type GlassMaterialTuning,
} from '@/engine/materials'
import type { GlassMaterialKind, GlassSize } from '@/types'
import { GLASS_SIZES } from '@/design/sizes'
import { resolveSnapshotRoot, type GlassSnapshotRoot } from '@/components/shared'

export interface UseGlassSurfaceOptions {
  host: Ref<HTMLElement | null>
  canvas: Ref<HTMLCanvasElement | null>
  size: MaybeRefOrGetter<GlassSize>
  material?: MaybeRefOrGetter<GlassMaterialKind>
  /** 自定义圆角；不传时使用尺寸令牌 */
  radius?: MaybeRefOrGetter<number | undefined>
  snapshotRoot?: MaybeRefOrGetter<GlassSnapshotRoot>
  /** 纹理四周留白，折射需要采样形状之外的背景 */
  texturePadding?: number
  materialOverrides?: MaybeRefOrGetter<Partial<GlassMaterial> | undefined>
  /** Playground 全局调优：倍率会叠加在材质预设之上 */
  materialTuning?: MaybeRefOrGetter<GlassMaterialTuning | undefined>
}

/**
 * 组件层的玻璃表面生命周期封装。
 *
 * - 等父组件完成挂载后再解析 snapshotRoot（getter 形式可以拿到舞台 ref）
 * - 跟随 size / radius / material 更新表面参数
 * - 组件卸载时向 Renderer 注销，纹理与观察器由 Renderer 释放
 */
export function useGlassSurface(options: UseGlassSurfaceOptions) {
  const renderer = getRenderer()
  const surface = shallowRef<GlassSurface | null>(null)
  const fallback = shallowRef(!renderer.available)

  const kind = () => toValue(options.material ?? 'clear')
  const radius = (): number => {
    const explicit = options.radius ? toValue(options.radius) : undefined
    return explicit ?? GLASS_SIZES[toValue(options.size)].radius
  }
  const material = () =>
    applyMaterialTuning(
      createMaterial(kind(), toValue(options.materialOverrides ?? {}) ?? {}),
      toValue(options.materialTuning ?? undefined),
    )

  function applySize(): void {
    const current = surface.value
    if (!current) return
    current.radius = radius()
    current.markDirty()
  }

  function applyMaterial(): void {
    const current = surface.value
    if (!current) return
    current.applyMaterial(material())
  }

  watch(
    [() => toValue(options.size), () => (options.radius ? toValue(options.radius) : undefined)],
    applySize,
  )
  watch(
    [
      () => kind(),
      () => toValue(options.materialOverrides ?? undefined),
      () => toValue(options.materialTuning ?? undefined),
    ],
    applyMaterial,
    { deep: true },
  )

  onMounted(async () => {
    // 子组件的 mounted 早于父组件；等一拍再解析 snapshotRoot getter
    await nextTick()
    const host = options.host.value
    const canvas = options.canvas.value
    if (!host || !canvas) return

    if (!renderer.available) {
      fallback.value = true
      return
    }

    try {
      surface.value = renderer.registerSurface({
        host,
        canvas,
        radius: radius(),
        material: material(),
        texturePadding: options.texturePadding ?? 24,
        snapshotRoot: resolveSnapshotRoot(toValue(options.snapshotRoot ?? null)) ?? undefined,
        onFallback: (value) => {
          fallback.value = value
        },
      })
    } catch {
      fallback.value = true
    }
  })

  onBeforeUnmount(() => {
    if (surface.value) {
      renderer.unregisterSurface(surface.value)
      surface.value = null
    }
  })

  return {
    surface,
    fallback,
    setSnapshotRoot: (root: GlassSnapshotRoot) => {
      surface.value?.setSnapshotRoot(resolveSnapshotRoot(root))
    },
    refresh: () => {
      applySize()
      applyMaterial()
    },
  }
}
