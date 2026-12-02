import { computed, onBeforeUnmount, onMounted, ref, type Ref, type ShallowRef } from 'vue'
import type { GlassSurface } from '@/engine'
import { Spring, getSpringSystem } from '@/engine/physics'
import { useSpringTuning, type GlassMotionTuning } from './useSpringTuning'

export interface UsePressScaleOptions {
  disabled?: () => boolean
  hoverScale?: number
  pressScale?: number
  /** 全局刚度/阻尼倍率 */
  motion?: () => GlassMotionTuning | undefined
}

/**
 * 悬停膨胀 / 按压收缩的弹簧。
 *
 * 只做 transform: scale()，不改布局尺寸：布局变化会让 Renderer 重新测量、
 * 重拍快照，按钮这种小控件承受不起逐帧尺寸动画。2% 的缩放对纹理清晰度
 * 影响可以忽略。
 */
export function usePressScale(
  host: Ref<HTMLElement | null>,
  surface: ShallowRef<GlassSurface | null>,
  options: UsePressScaleOptions = {},
) {
  const system = getSpringSystem()
  const hoverScale = options.hoverScale ?? 1.02
  const pressScale = options.pressScale ?? 0.975

  const scale = ref(1)
  const hovered = ref(false)
  const pressed = ref(false)

  const spring = new Spring(1, {
    stiffness: 380,
    damping: 26,
    mass: 1,
    restDelta: 0.0004,
    restSpeed: 0.002,
  })

  useSpringTuning([spring], () => options.motion?.())

  let handle: ReturnType<typeof system.bind> | null = null

  function target(): number {
    if (pressed.value) return pressScale
    if (hovered.value) return hoverScale
    return 1
  }

  function sync(): void {
    if (!handle) return
    handle.setTarget(target())
    surface.value?.markDirty()
  }

  function reset(): void {
    hovered.value = false
    pressed.value = false
    sync()
  }

  const onEnter = () => {
    if (options.disabled?.()) return
    hovered.value = true
    sync()
  }
  const onLeave = () => {
    hovered.value = false
    pressed.value = false
    sync()
  }
  const onDown = (event: PointerEvent) => {
    if (event.button !== 0 || options.disabled?.()) return
    pressed.value = true
    sync()
  }
  const onUp = () => {
    if (!pressed.value) return
    pressed.value = false
    sync()
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (options.disabled?.()) return
    if (event.key !== ' ' && event.key !== 'Enter') return
    pressed.value = true
    sync()
  }
  const onKeyUp = (event: KeyboardEvent) => {
    if (event.key !== ' ' && event.key !== 'Enter') return
    pressed.value = false
    sync()
  }
  const onBlur = () => reset()

  onMounted(() => {
    const element = host.value
    if (!element) return

    handle = system.bind(spring, (value) => {
      scale.value = value
    })

    element.addEventListener('pointerenter', onEnter)
    element.addEventListener('pointerleave', onLeave)
    element.addEventListener('pointerdown', onDown)
    element.addEventListener('keydown', onKeyDown)
    element.addEventListener('keyup', onKeyUp)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    window.addEventListener('blur', onBlur)
  })

  onBeforeUnmount(() => {
    const element = host.value
    element?.removeEventListener('pointerenter', onEnter)
    element?.removeEventListener('pointerleave', onLeave)
    element?.removeEventListener('pointerdown', onDown)
    element?.removeEventListener('keydown', onKeyDown)
    element?.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onUp)
    window.removeEventListener('blur', onBlur)
    handle?.dispose()
    handle = null
  })

  const style = computed(() => ({
    transform: `scale(${scale.value.toFixed(4)})`,
    willChange: 'transform',
  }))

  return { scale, hovered, pressed, style, reset }
}
