<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import type { GlassMaterialKind, GlassSize } from '@/types'
import type { GlassMaterialTuning } from '@/engine/materials'
import type { GlassSnapshotRoot } from '@/components/shared'
import { GLASS_SIZES } from '@/design/sizes'
import { Spring, clamp, getSpringSystem } from '@/engine/physics'
import { DragController } from '@/engine/interaction'
import { useGlassSurface, useSpringTuning, type GlassMotionTuning } from '@/composables'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    confirmLabel?: string
    size?: GlassSize
    material?: GlassMaterialKind
    snapshotRoot?: GlassSnapshotRoot
    disabled?: boolean
    materialTuning?: GlassMaterialTuning
    motion?: GlassMotionTuning
  }>(),
  {
    label: 'Slide to confirm',
    confirmLabel: 'Confirmed',
    size: 'medium',
    material: 'clear',
    disabled: false,
    materialTuning: undefined,
    motion: undefined,
  },
)

const emit = defineEmits<{ confirm: [] }>()

const trackRef = ref<HTMLElement | null>(null)
const trackCanvasRef = ref<HTMLCanvasElement | null>(null)
const thumbRef = ref<HTMLElement | null>(null)
const thumbCanvasRef = ref<HTMLCanvasElement | null>(null)

const sizeToken = computed(() => GLASS_SIZES[props.size])
const thumbSize = computed(() => sizeToken.value.height - 8)
const pad = 4

const { fallback: trackFallback } = useGlassSurface({
  host: trackRef,
  canvas: trackCanvasRef,
  size: () => props.size,
  material: () => props.material,
  radius: () => sizeToken.value.height / 2,
  snapshotRoot: () => props.snapshotRoot,
  materialTuning: () => props.materialTuning,
  texturePadding: 26,
})

const { surface: thumbSurface, fallback: thumbFallback } = useGlassSurface({
  host: thumbRef,
  canvas: thumbCanvasRef,
  size: () => props.size,
  material: () => 'tinted' as GlassMaterialKind,
  radius: () => thumbSize.value / 2,
  snapshotRoot: () => props.snapshotRoot,
  materialTuning: () => props.materialTuning,
  texturePadding: 18,
  materialOverrides: () => ({ opacity: 0.14, refraction: 1.2 }),
})

const system = getSpringSystem()
const xSpring = new Spring(0, { stiffness: 380, damping: 28, restDelta: 0.2, restSpeed: 0.4 })
const stretchSpring = new Spring(0, { stiffness: 380, damping: 30, restDelta: 0.004, restSpeed: 0.01 })
useSpringTuning([xSpring, stretchSpring], () => props.motion)

const thumbX = ref(0)
const stretch = ref(0)
const maxX = ref(0)
const dragging = ref(false)
const confirmed = ref(false)

let xHandle: ReturnType<typeof system.bind> | null = null
let stretchHandle: ReturnType<typeof system.bind> | null = null
let resizeObserver: ResizeObserver | null = null
let drag: DragController | null = null
let resetTimer = 0
let dragBaseX = 0

const progress = computed(() => (maxX.value > 0 ? clamp(thumbX.value / maxX.value, 0, 1) : 0))
const threshold = computed(() => maxX.value * 0.82)

const thumbStyle = computed(() => ({
  transform: `translate3d(${thumbX.value.toFixed(2)}px, 0, 0) scaleX(${(1 + stretch.value * 0.07 * progress.value).toFixed(4)})`,
}))

const fillStyle = computed(() => ({
  width: `${Math.round(pad + thumbX.value + thumbSize.value / 2)}px`,
}))

const labelText = computed(() => {
  if (confirmed.value) return props.confirmLabel
  if (dragging.value) return 'Release to confirm'
  return props.label
})

function markThumbSnapshot(): void {
  thumbSurface.value?.markSnapshotDirty()
}

function measure(): void {
  const track = trackRef.value
  if (!track) return
  const next = Math.max(0, track.clientWidth - thumbSize.value - pad * 2)
  maxX.value = next
  if (thumbX.value > next) {
    xSpring.snapTo(next)
    thumbX.value = next
    markThumbSnapshot()
  }
}

/** 拖拽期间直接落位，弹簧只负责松手之后的回弹 */
function applyX(value: number): void {
  const next = clamp(value, 0, maxX.value)
  xSpring.snapTo(next)
  thumbX.value = next
  markThumbSnapshot()
}

function onDragStart(): void {
  if (props.disabled || confirmed.value) return
  dragBaseX = thumbX.value
  dragging.value = true
  system.setTarget(stretchSpring, 1)
}

function onDragMove(deltaX: number): void {
  if (props.disabled || confirmed.value) return
  applyX(dragBaseX + deltaX)
}

function onDragEnd(deltaX: number, velocityX: number, canceled = false): void {
  if (props.disabled || confirmed.value) return
  dragging.value = false
  system.setTarget(stretchSpring, 0)

  // pointercancel / 失焦：只回弹，不按当前位置提交
  if (canceled) {
    xSpring.velocity = 0
    system.setTarget(xSpring, 0)
    return
  }

  const finalX = clamp(dragBaseX + deltaX, 0, maxX.value)
  applyX(finalX)

  if (finalX >= threshold.value && maxX.value > 0) {
    confirm()
    return
  }

  xSpring.velocity = clamp(velocityX, -900, 900)
  system.setTarget(xSpring, 0)
}

function confirm(): void {
  if (confirmed.value || props.disabled) return
  confirmed.value = true
  dragging.value = false
  system.setTarget(stretchSpring, 0)
  system.setTarget(xSpring, maxX.value)
  emit('confirm')

  window.clearTimeout(resetTimer)
  resetTimer = window.setTimeout(
    () => {
      confirmed.value = false
      xSpring.velocity = 0
      system.setTarget(xSpring, 0)
    },
    props.size === 'mini' ? 1000 : 1250,
  )
}

function stepKeyboard(direction: -1 | 1): void {
  if (props.disabled || confirmed.value) return
  const step = Math.max(24, maxX.value / 5)
  const next = clamp(thumbX.value + direction * step, 0, maxX.value)
  system.setTarget(xSpring, next)
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowRight') {
    event.preventDefault()
    stepKeyboard(1)
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    stepKeyboard(-1)
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    confirm()
  }
}

function onBlur(): void {
  // 键盘焦点离开时终止未完成手势，不能让失焦后的最后一次位置被当作确认
  drag?.cancel()
  if (dragging.value) {
    dragging.value = false
    system.setTarget(stretchSpring, 0)
    xSpring.velocity = 0
    system.setTarget(xSpring, 0)
  }
}

onMounted(() => {
  xHandle = system.bind(xSpring, (value) => {
    thumbX.value = value
    markThumbSnapshot()
  })
  stretchHandle = system.bind(stretchSpring, (value) => {
    stretch.value = value
  })

  if (trackRef.value) {
    resizeObserver = new ResizeObserver(() => measure())
    resizeObserver.observe(trackRef.value)
  }

  nextTick(measure)
  requestAnimationFrame(measure)

  const thumb = thumbRef.value
  if (thumb) {
    drag = new DragController(thumb, {
      axis: 'x',
      threshold: 3,
      bounds: { minX: 0, maxX: 99999 },
      onStart: onDragStart,
      onMove: (state) => onDragMove(state.deltaX),
      onEnd: (state: { deltaX: number; velocityX: number; canceled: boolean }) =>
        onDragEnd(state.deltaX, state.velocityX, state.canceled),
    })
  }
})

onBeforeUnmount(() => {
  window.clearTimeout(resetTimer)
  resizeObserver?.disconnect()
  resizeObserver = null
  drag?.dispose()
  drag = null
  xHandle?.dispose()
  xHandle = null
  stretchHandle?.dispose()
  stretchHandle = null
})
</script>

<template>
  <div
    ref="trackRef"
    class="glass-slide"
    data-glass-ignore
    :class="[`is-${size}`, { 'is-dragging': dragging, 'is-confirmed': confirmed, 'is-disabled': disabled, 'is-fallback': trackFallback }]"
    v-bind="$attrs"
  >
    <canvas ref="trackCanvasRef" class="glass-slide__canvas" data-glass-surface aria-hidden="true"></canvas>
    <div class="glass-slide__fill" :style="fillStyle"></div>
    <span class="glass-slide__label" aria-live="polite">{{ labelText }}</span>

    <button
      ref="thumbRef"
      type="button"
      class="glass-slide__thumb"
      :class="{ 'is-fallback': thumbFallback, 'is-confirmed': confirmed }"
      :style="thumbStyle"
      :disabled="disabled"
      :aria-label="confirmed ? confirmLabel : label"
      @keydown="onKeydown"
      @blur="onBlur"
    >
      <canvas ref="thumbCanvasRef" class="glass-slide__thumb-canvas" data-glass-surface aria-hidden="true"></canvas>
      <span class="glass-slide__thumb-icon" aria-hidden="true">
        <svg v-if="confirmed" viewBox="0 0 16 16" width="14" height="14">
          <path d="M3 8.4 L6.3 11.4 L13 4.6" fill="none" stroke="currentColor" stroke-width="2" />
        </svg>
        <svg v-else viewBox="0 0 16 16" width="14" height="14">
          <path d="M2.5 8 H13 M9 3.8 L13 8 L9 12.2" fill="none" stroke="currentColor" stroke-width="1.8" />
        </svg>
      </span>
    </button>
  </div>
</template>

<style scoped>
.glass-slide {
  position: relative;
  width: 100%;
  height: var(--gs-height);
  border-radius: calc(var(--gs-height) / 2);
  isolation: isolate;
  user-select: none;
}

.glass-slide.is-mini {
  --gs-height: var(--glass-mini-height);
  --gs-font: var(--glass-mini-font);
}

.glass-slide.is-small {
  --gs-height: var(--glass-small-height);
  --gs-font: var(--glass-small-font);
}

.glass-slide.is-medium {
  --gs-height: var(--glass-medium-height);
  --gs-font: var(--glass-medium-font);
}

.glass-slide.is-large {
  --gs-height: var(--glass-large-height);
  --gs-font: var(--glass-large-font);
}

.glass-slide__canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  pointer-events: none;
}

.glass-slide__fill {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  border-radius: calc(var(--gs-height) / 2);
  background: linear-gradient(90deg, rgba(122, 162, 255, 0.28), rgba(160, 208, 255, 0.12));
  transition: opacity var(--glass-duration-fast) var(--glass-ease-out);
  pointer-events: none;
}

.glass-slide.is-confirmed .glass-slide__fill {
  background: linear-gradient(90deg, rgba(110, 235, 170, 0.26), rgba(130, 255, 205, 0.1));
}

.glass-slide__label {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 0 calc(var(--gs-height) + 8px);
  color: rgba(244, 247, 255, 0.76);
  font-size: var(--gs-font);
  font-weight: 500;
  letter-spacing: 0.04em;
  pointer-events: none;
}

.glass-slide.is-dragging .glass-slide__label,
.glass-slide.is-confirmed .glass-slide__label {
  color: rgba(255, 255, 255, 0.92);
}

.glass-slide__thumb {
  position: absolute;
  left: 4px;
  top: 4px;
  display: grid;
  place-items: center;
  width: calc(var(--gs-height) - 8px);
  height: calc(var(--gs-height) - 8px);
  border-radius: 50%;
  background: transparent;
  color: rgba(255, 255, 255, 0.92);
  cursor: grab;
  touch-action: none;
  isolation: isolate;
  will-change: transform;
  transform-origin: left center;
  -webkit-tap-highlight-color: transparent;
}

.glass-slide.is-dragging .glass-slide__thumb {
  cursor: grabbing;
}

.glass-slide__thumb-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  pointer-events: none;
}

.glass-slide__thumb-icon {
  position: relative;
  z-index: 1;
  display: grid;
  place-items: center;
  pointer-events: none;
}

.glass-slide__thumb:focus-visible {
  outline: none;
  box-shadow: var(--glass-focus-ring);
}

.glass-slide.is-disabled {
  opacity: 0.5;
}

.glass-slide.is-disabled .glass-slide__thumb {
  cursor: not-allowed;
}

.glass-slide.is-confirmed .glass-slide__label {
  color: #d9ffe9;
}

.glass-slide__thumb.is-fallback {
  background: rgba(255, 255, 255, 0.16);
  border: 1px solid rgba(255, 255, 255, 0.26);
  backdrop-filter: blur(12px);
}

.glass-slide__thumb.is-fallback .glass-slide__thumb-canvas {
  opacity: 0;
}

.glass-slide.is-fallback {
  border: 1px solid var(--glass-fallback-border);
  background: var(--glass-fallback-bg);
  backdrop-filter: blur(14px);
}

.glass-slide.is-fallback .glass-slide__canvas {
  opacity: 0;
}
</style>
