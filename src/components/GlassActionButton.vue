<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { GlassMaterialKind, GlassSize } from '@/types'
import type { GlassMaterialTuning } from '@/engine/materials'
import type { GlassSnapshotRoot } from '@/components/shared'
import { Spring, getSpringSystem } from '@/engine/physics'
import {
  useGlassSurface,
  usePointerGlow,
  useSpringTuning,
  type GlassMotionTuning,
} from '@/composables'

defineOptions({ inheritAttrs: false })

defineSlots<{
  default?: () => unknown
  icon?: () => unknown
}>()

const props = withDefaults(
  defineProps<{
    size?: GlassSize
    material?: GlassMaterialKind
    snapshotRoot?: GlassSnapshotRoot
    disabled?: boolean
    /** 点击后执行；Promise 状态映射到 loading / success / error */
    action?: () => Promise<unknown>
    materialTuning?: GlassMaterialTuning
    motion?: GlassMotionTuning
  }>(),
  {
    size: 'medium',
    material: 'clear',
    disabled: false,
    action: undefined,
    materialTuning: undefined,
    motion: undefined,
  },
)

const emit = defineEmits<{
  click: [event: MouseEvent]
  success: []
  error: [reason: unknown]
}>()

const hostRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)

const { surface, fallback } = useGlassSurface({
  host: hostRef,
  canvas: canvasRef,
  size: () => props.size,
  material: () => props.material,
  snapshotRoot: () => props.snapshotRoot,
  materialTuning: () => props.materialTuning,
  texturePadding: 26,
  radius: () => 999,
})

const system = getSpringSystem()
const status = ref<'idle' | 'pending' | 'success' | 'error'>('idle')
const dropletSize = ref(14)

const engageSpring = new Spring(0, { stiffness: 300, damping: 24, restDelta: 0.004, restSpeed: 0.01 })
const pressSpring = new Spring(0, { stiffness: 420, damping: 28, restDelta: 0.004, restSpeed: 0.01 })
useSpringTuning([engageSpring, pressSpring], () => props.motion)

const { active: hovered } = usePointerGlow(hostRef, surface, {
  disabled: () => props.disabled || status.value === 'pending',
  onActiveChange: (active) => system.setTarget(engageSpring, active ? 1 : 0),
})

let engageHandle: ReturnType<typeof system.bind> | null = null
let pressHandle: ReturnType<typeof system.bind> | null = null
let resizeObserver: ResizeObserver | null = null
let resetTimer = 0
let disposed = false

const pressed = ref(false)

/** 把主体与液滴的几何一起算出来；尺寸变化时必须重算 */
function refreshGeometry(): void {
  const host = hostRef.value
  if (!host || !surface.value) return
  const width = host.clientWidth
  const height = host.clientHeight
  if (width < 2 || height < 2) return

  const dropletRadius = Math.max(9, Math.min(19, height * 0.36))
  dropletSize.value = dropletRadius

  const halfHeight = height / 2 - 1
  const bodyLeft = -width / 2 + 1
  const bodyRight = width / 2 - dropletRadius * 2 - 8
  const bodyHalfWidth = Math.max(8, (bodyRight - bodyLeft) / 2)
  const bodyCenterX = (bodyLeft + bodyRight) / 2

  const restX = width / 2 - dropletRadius - 2
  const dropletX = restX - engageSpring.value * 4 - pressSpring.value * dropletRadius * 0.8

  surface.value.radius = Math.min(height / 2, halfHeight)
  surface.value.setBody({
    x: bodyCenterX,
    y: 0,
    halfWidth: bodyHalfWidth,
    halfHeight,
  })
  surface.value.setDroplet({
    x: dropletX,
    y: 0,
    radius: dropletRadius,
    softness: dropletRadius * 0.6,
  })
}

const contentStyle = computed(() => ({
  paddingRight: `${Math.round(dropletSize.value * 2 + 12)}px`,
}))

function setPress(value: boolean): void {
  if (props.disabled || status.value === 'pending') value = false
  if (pressed.value === value) return
  pressed.value = value
  system.setTarget(pressSpring, value ? 1 : 0)
}

function onPointerDown(event: PointerEvent): void {
  if (event.button !== 0) return
  setPress(true)
}

const onPointerUp = () => setPress(false)
const onKeyDown = (event: KeyboardEvent) => {
  if (event.key === ' ' || event.key === 'Enter') setPress(true)
}
const onKeyUp = (event: KeyboardEvent) => {
  if (event.key === ' ' || event.key === 'Enter') setPress(false)
}
const onLeave = () => setPress(false)

function scheduleReset(): void {
  window.clearTimeout(resetTimer)
  resetTimer = window.setTimeout(
    () => {
      if (!disposed) status.value = 'idle'
    },
    status.value === 'error' ? 1600 : 1200,
  )
}

async function handleClick(event: MouseEvent): Promise<void> {
  if (props.disabled || status.value === 'pending') return
  emit('click', event)
  if (!props.action) return

  status.value = 'pending'
  try {
    await props.action()
    if (disposed) return
    status.value = 'success'
    emit('success')
  } catch (reason) {
    if (disposed) return
    status.value = 'error'
    emit('error', reason)
  } finally {
    if (!disposed) scheduleReset()
  }
}

watch(
  () => props.disabled,
  (disabled) => {
    if (disabled) setPress(false)
  },
)

onMounted(() => {
  const host = hostRef.value
  if (host) {
    resizeObserver = new ResizeObserver(() => refreshGeometry())
    resizeObserver.observe(host)
  }

  engageHandle = system.bind(engageSpring, () => refreshGeometry())
  pressHandle = system.bind(pressSpring, () => refreshGeometry())

  host?.addEventListener('pointerdown', onPointerDown)
  host?.addEventListener('pointerleave', onLeave)
  host?.addEventListener('keydown', onKeyDown)
  host?.addEventListener('keyup', onKeyUp)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)

  nextTick(() => refreshGeometry())
  requestAnimationFrame(() => refreshGeometry())
})

onBeforeUnmount(() => {
  disposed = true
  window.clearTimeout(resetTimer)
  resizeObserver?.disconnect()
  resizeObserver = null

  hostRef.value?.removeEventListener('pointerdown', onPointerDown)
  hostRef.value?.removeEventListener('pointerleave', onLeave)
  hostRef.value?.removeEventListener('keydown', onKeyDown)
  hostRef.value?.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)

  engageHandle?.dispose()
  engageHandle = null
  pressHandle?.dispose()
  pressHandle = null
})
</script>

<template>
  <button
    ref="hostRef"
    type="button"
    class="glass-action"
    data-glass-ignore
    :class="[`is-${size}`, `is-${status}`, { 'is-fallback': fallback, 'is-hovered': hovered }]"
    :disabled="disabled || status === 'pending'"
    :aria-busy="status === 'pending'"
    v-bind="$attrs"
    @click="handleClick"
  >
    <canvas ref="canvasRef" class="glass-action__canvas" data-glass-surface aria-hidden="true"></canvas>

    <span class="glass-action__content" :style="contentStyle">
      <span v-if="$slots.icon" class="glass-action__icon" aria-hidden="true">
        <slot name="icon" />
      </span>
      <span class="glass-action__label"><slot /></span>

      <span v-if="status !== 'idle'" class="glass-action__status" aria-hidden="true">
        <span v-if="status === 'pending'" class="glass-action__spinner"></span>
        <svg v-else-if="status === 'success'" viewBox="0 0 16 16" width="13" height="13">
          <path d="M3.2 8.4 L6.4 11.4 L12.8 4.6" fill="none" stroke="currentColor" stroke-width="2" />
        </svg>
        <svg v-else viewBox="0 0 16 16" width="13" height="13">
          <path d="M4 4 L12 12 M12 4 L4 12" fill="none" stroke="currentColor" stroke-width="2" />
        </svg>
      </span>
    </span>
  </button>
</template>

<style scoped>
.glass-action {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  height: var(--ga-height);
  min-width: 142px;
  padding: 0;
  border-radius: calc(var(--ga-height) / 2);
  background: transparent;
  color: #f4f7ff;
  font-size: var(--ga-font);
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  isolation: isolate;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.glass-action.is-mini {
  --ga-height: var(--glass-mini-height);
  --ga-font: var(--glass-mini-font);
  --ga-icon: var(--glass-mini-icon);
  --ga-padding-x: var(--glass-mini-padding-x);
  --ga-gap: var(--glass-mini-gap);
}

.glass-action.is-small {
  --ga-height: var(--glass-small-height);
  --ga-font: var(--glass-small-font);
  --ga-icon: var(--glass-small-icon);
  --ga-padding-x: var(--glass-small-padding-x);
  --ga-gap: var(--glass-small-gap);
}

.glass-action.is-medium {
  --ga-height: var(--glass-medium-height);
  --ga-font: var(--glass-medium-font);
  --ga-icon: var(--glass-medium-icon);
  --ga-padding-x: var(--glass-medium-padding-x);
  --ga-gap: var(--glass-medium-gap);
}

.glass-action.is-large {
  --ga-height: var(--glass-large-height);
  --ga-font: var(--glass-large-font);
  --ga-icon: var(--glass-large-icon);
  --ga-padding-x: var(--glass-large-padding-x);
  --ga-gap: var(--glass-large-gap);
}

.glass-action__canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.glass-action__content {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: var(--ga-gap);
  padding-left: var(--ga-padding-x);
  pointer-events: none;
}

.glass-action__icon {
  display: grid;
  place-items: center;
  width: var(--ga-icon);
  height: var(--ga-icon);
}

.glass-action__icon :deep(svg) {
  width: 100%;
  height: 100%;
}

.glass-action__status {
  display: inline-grid;
  place-items: center;
  width: 14px;
  height: 14px;
}

.glass-action__spinner {
  width: 12px;
  height: 12px;
  border: 1.5px solid rgba(255, 255, 255, 0.34);
  border-top-color: rgba(255, 255, 255, 0.92);
  border-radius: 50%;
  animation: glass-action-spin 0.75s linear infinite;
}

@keyframes glass-action-spin {
  to {
    transform: rotate(360deg);
  }
}

.glass-action.is-success {
  color: #d9ffe9;
}

.glass-action.is-error {
  color: #ffd7db;
}

.glass-action:focus-visible {
  outline: none;
  box-shadow: var(--glass-focus-ring);
}

.glass-action:disabled {
  cursor: not-allowed;
  opacity: 0.7;
}

.glass-action.is-pending {
  cursor: progress;
}

.glass-action.is-fallback {
  background: var(--glass-fallback-bg);
  border: 1px solid var(--glass-fallback-border);
  backdrop-filter: blur(16px) saturate(150%);
}

.glass-action.is-fallback .glass-action__canvas {
  opacity: 0;
}
</style>
