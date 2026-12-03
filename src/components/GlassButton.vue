<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { GlassMaterialKind, GlassSize } from '@/types'
import type { GlassMaterialTuning } from '@/engine/materials'
import type { GlassSnapshotRoot } from '@/components/shared'
import { useGlassSurface, usePointerGlow, usePressScale, type GlassMotionTuning } from '@/composables'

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
    radius?: number
    disabled?: boolean
    loading?: boolean
    /** Playground 全局材质倍率 */
    materialTuning?: GlassMaterialTuning
    /** Playground 全局运动倍率 */
    motion?: GlassMotionTuning
  }>(),
  {
    size: 'medium',
    material: 'clear',
    radius: undefined,
    disabled: false,
    loading: false,
    materialTuning: undefined,
    motion: undefined,
  },
)

const hostRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)

const { surface, fallback } = useGlassSurface({
  host: hostRef,
  canvas: canvasRef,
  size: () => props.size,
  material: () => props.material,
  radius: () => props.radius,
  snapshotRoot: () => props.snapshotRoot,
  materialTuning: () => props.materialTuning,
  texturePadding: 24,
})

usePointerGlow(hostRef, surface, { disabled: () => props.disabled || props.loading })
const { style: scaleStyle, reset: resetPress } = usePressScale(hostRef, surface, {
  disabled: () => props.disabled || props.loading,
  motion: () => props.motion,
})

watch(
  () => props.disabled || props.loading,
  (inactive) => {
    if (inactive) resetPress()
  },
)

const radiusStyle = computed(() =>
  props.radius === undefined ? undefined : { borderRadius: `${props.radius}px` },
)
</script>

<template>
  <button
    ref="hostRef"
    type="button"
    class="glass-button"
    data-glass-ignore
    :class="[`is-${size}`, { 'is-fallback': fallback, 'is-loading': loading }]"
    :style="[scaleStyle, radiusStyle]"
    :disabled="disabled || loading"
    :aria-busy="loading"
    v-bind="$attrs"
  >
    <canvas ref="canvasRef" class="glass-button__canvas" data-glass-surface aria-hidden="true"></canvas>
    <span class="glass-button__content">
      <span v-if="loading" class="glass-button__spinner" aria-hidden="true"></span>
      <span v-else-if="$slots.icon" class="glass-button__icon" aria-hidden="true">
        <slot name="icon" />
      </span>
      <span class="glass-button__label"><slot /></span>
    </span>
  </button>
</template>

<style scoped>
.glass-button {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: var(--gb-height);
  padding: 0 var(--gb-padding-x);
  border-radius: var(--gb-radius);
  background: transparent;
  color: #f4f7ff;
  font-size: var(--gb-font);
  font-weight: 500;
  line-height: 1;
  letter-spacing: 0.01em;
  white-space: nowrap;
  isolation: isolate;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: color var(--glass-duration-fast) var(--glass-ease-out);
}

.glass-button.is-mini {
  --gb-height: var(--glass-mini-height);
  --gb-radius: var(--glass-mini-radius);
  --gb-font: var(--glass-mini-font);
  --gb-icon: var(--glass-mini-icon);
  --gb-padding-x: var(--glass-mini-padding-x);
  --gb-gap: var(--glass-mini-gap);
}

.glass-button.is-small {
  --gb-height: var(--glass-small-height);
  --gb-radius: var(--glass-small-radius);
  --gb-font: var(--glass-small-font);
  --gb-icon: var(--glass-small-icon);
  --gb-padding-x: var(--glass-small-padding-x);
  --gb-gap: var(--glass-small-gap);
}

.glass-button.is-medium {
  --gb-height: var(--glass-medium-height);
  --gb-radius: var(--glass-medium-radius);
  --gb-font: var(--glass-medium-font);
  --gb-icon: var(--glass-medium-icon);
  --gb-padding-x: var(--glass-medium-padding-x);
  --gb-gap: var(--glass-medium-gap);
}

.glass-button.is-large {
  --gb-height: var(--glass-large-height);
  --gb-radius: var(--glass-large-radius);
  --gb-font: var(--glass-large-font);
  --gb-icon: var(--glass-large-icon);
  --gb-padding-x: var(--glass-large-padding-x);
  --gb-gap: var(--glass-large-gap);
}

.glass-button__canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  pointer-events: none;
}

.glass-button__content {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: var(--gb-gap);
  pointer-events: none;
}

.glass-button__icon {
  display: grid;
  place-items: center;
  width: var(--gb-icon);
  height: var(--gb-icon);
  color: currentColor;
}

.glass-button__icon :deep(svg) {
  width: 100%;
  height: 100%;
  display: block;
}

.glass-button__spinner {
  width: 12px;
  height: 12px;
  flex: none;
  border: 1.5px solid rgba(255, 255, 255, 0.32);
  border-top-color: rgba(255, 255, 255, 0.95);
  border-radius: 50%;
  animation: glass-button-spin 0.75s linear infinite;
}

@keyframes glass-button-spin {
  to {
    transform: rotate(360deg);
  }
}

.glass-button:hover:not(:disabled) {
  color: #ffffff;
}

.glass-button:focus-visible {
  outline: none;
  box-shadow: var(--glass-focus-ring);
}

.glass-button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.glass-button.is-loading:disabled {
  opacity: 0.82;
  cursor: progress;
}

.glass-button.is-fallback {
  background: var(--glass-fallback-bg);
  border: 1px solid var(--glass-fallback-border);
  backdrop-filter: blur(14px) saturate(140%);
}

.glass-button.is-fallback .glass-button__canvas {
  opacity: 0;
}
</style>
