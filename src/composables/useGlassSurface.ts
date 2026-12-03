import {
  computed,
  inject,
  nextTick,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue'
import { getRendererIfAvailable, type Renderer, type GlassSurface } from '@/engine'
import {
  applyMaterialTuning,
  createMaterial,
  type GlassMaterial,
  type GlassMaterialTuning,
} from '@/engine/materials'
import type { GlassMaterialKind, GlassSize } from '@/types'
import { GLASS_SIZES } from '@/design/sizes'
import { resolveSnapshotRoot, type GlassSnapshotRoot } from '@/components/shared'
import { GLASS_LIQUID_OPTIONS } from '@/plugin/options'

export interface UseGlassSurfaceOptions {
  host: Ref<HTMLElement | null>
  canvas: Ref<HTMLCanvasElement | null>
  size: MaybeRefOrGetter<GlassSize>
  material?: MaybeRefOrGetter<GlassMaterialKind>
  /** 自定义圆角；不传时使用尺寸令牌 */
  radius?: MaybeRefOrGetter<number | undefined>
  /** undefined 表示未指定（使用全局配置）；null 表示明确禁用背景采样 */
  snapshotRoot?: MaybeRefOrGetter<GlassSnapshotRoot | undefined>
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
  const injected = inject(GLASS_LIQUID_OPTIONS, null)
  const globalOptions = injected ?? null
  const surface = shallowRef<GlassSurface | null>(null)
  // SSR 与首帧都先保持非降级，mounted 后根据真实能力切换，避免 hydration 不一致
  const fallback = shallowRef(false)
  /** 挂载完成标记：全局 getter 在 setup 阶段取不到 DOM，必须等 mounted 后重算 */
  const mounted = shallowRef(false)
  let renderer: Renderer | null = null
  let disposed = false

  /** setSnapshotRoot() 的运行时覆盖值；undefined 表示未覆盖 */
  const manualRoot = shallowRef<GlassSnapshotRoot | undefined>(undefined)

  const localRoot = (): GlassSnapshotRoot | undefined =>
    options.snapshotRoot ? toValue(options.snapshotRoot) : undefined

  /**
   * 优先级：运行时 setSnapshotRoot > 组件 props > 全局插件配置 > null。
   * 组件显式传 null 时会禁用全局背景，而不是回退到全局。
   */
  const resolvedRoot = computed(() => {
    // 服务端不解析 getter，避免全局配置中的 document 访问发生在 SSR 阶段
    if (typeof window === 'undefined') return null
    // 读取 mounted 作为依赖：setup 阶段 computed 会被 watch 提前求值，
    // 此时全局 getter 还查不到节点；mounted 后必须让缓存失效重算。
    if (!mounted.value) return null
    const explicit =
      manualRoot.value !== undefined ? manualRoot.value : localRoot()
    if (explicit !== undefined) return resolveSnapshotRoot(explicit)
    return resolveSnapshotRoot(globalOptions?.snapshotRoot ?? null)
  })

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

  // snapshotRoot 变化时同时切换 SnapshotManager 的观察器，而不是只改表面字段
  watch(resolvedRoot, (root) => {
    if (!surface.value || !renderer) return
    renderer.setSurfaceSnapshotRoot(surface.value, root)
  })

  onMounted(async () => {
    mounted.value = true
    // 子组件的 mounted 早于父组件；等一拍再解析 snapshotRoot getter
    await nextTick()
    // 极端情况下组件在 nextTick 前已卸载，不能继续注册 Surface
    if (disposed) return
    const host = options.host.value
    const canvas = options.canvas.value
    if (!host || !canvas) return

    // 浏览器 API 只在 mounted 后访问，SSR 导入阶段完全不创建 Renderer
    renderer = getRendererIfAvailable()
    if (!renderer || !renderer.available) {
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
        snapshotRoot: resolvedRoot.value ?? undefined,
        exclude: globalOptions?.exclude,
        onFallback: (value) => {
          fallback.value = value
        },
      })
    } catch {
      fallback.value = true
    }
  })

  onBeforeUnmount(() => {
    disposed = true
    if (surface.value && renderer) {
      renderer.unregisterSurface(surface.value)
      surface.value = null
    }
    // 共享 Renderer 不在这里销毁；其他组件可能仍在使用同一个 WebGL 上下文
    renderer = null
  })

  return {
    surface,
    fallback,
    setSnapshotRoot: (root: GlassSnapshotRoot) => {
      manualRoot.value = root
      if (surface.value && renderer) {
        renderer.setSurfaceSnapshotRoot(surface.value, resolveSnapshotRoot(root))
      } else if (!root) {
        fallback.value = true
      }
    },
    refresh: () => {
      applySize()
      applyMaterial()
    },
    resolvedSnapshotRoot: resolvedRoot,
  }
}
