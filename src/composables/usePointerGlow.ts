import { onBeforeUnmount, onMounted, ref, type Ref, type ShallowRef } from 'vue'
import type { GlassSurface } from '@/engine'
import { getPointerTracker } from '@/engine'

export interface UsePointerGlowOptions {
  disabled?: () => boolean
  onActiveChange?: (active: boolean) => void
}

/**
 * 指针高光：把 PointerTracker 的局部坐标写入表面。
 * 禁用状态下始终发送 active = 0，避免禁用控件仍被照亮。
 */
export function usePointerGlow(
  host: Ref<HTMLElement | null>,
  surface: ShallowRef<GlassSurface | null>,
  options: UsePointerGlowOptions = {},
) {
  const active = ref(false)
  let detach: (() => void) | null = null

  onMounted(() => {
    const element = host.value
    if (!element) return

    detach = getPointerTracker().attach(element, (pointer) => {
      const disabled = options.disabled?.() ?? false
      const next = !disabled && pointer.active > 0
      surface.value?.setPointer(pointer.x, pointer.y, next ? 1 : 0)

      if (next !== active.value) {
        active.value = next
        options.onActiveChange?.(next)
      }
    })
  })

  onBeforeUnmount(() => {
    detach?.()
    detach = null
  })

  return { active }
}
