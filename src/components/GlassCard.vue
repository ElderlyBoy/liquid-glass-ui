<script setup lang="ts">
import { computed, ref } from 'vue'
import type { GlassMaterialKind, GlassSize } from '@/types'
import type { GlassMaterialTuning } from '@/engine/materials'
import type { GlassSnapshotRoot } from '@/components/shared'
import { GLASS_SIZES } from '@/design/sizes'
import { useGlassSurface, usePointerGlow } from '@/composables'

defineOptions({ inheritAttrs: false })

defineSlots<{
  default?: () => unknown
  header?: () => unknown
}>()

const props = withDefaults(
  defineProps<{
    size?: GlassSize
    material?: GlassMaterialKind
    snapshotRoot?: GlassSnapshotRoot
    radius?: number
    materialTuning?: GlassMaterialTuning
  }>(),
  {
    size: 'medium',
    material: 'frosted',
    radius: undefined,
    materialTuning: undefined,
  },
)

const hostRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)

const cardRadius = computed(() => props.radius ?? GLASS_SIZES[props.size].radius + 8)

const { surface, fallback } = useGlassSurface({
  host: hostRef,
  canvas: canvasRef,
  size: () => props.size,
  material: () => props.material,
  radius: () => cardRadius.value,
  snapshotRoot: () => props.snapshotRoot,
  materialTuning: () => props.materialTuning,
  texturePadding: 28,
})

usePointerGlow(hostRef, surface)

const radiusStyle = computed(() => ({ borderRadius: `${cardRadius.value}px` }))
</script>

<template>
  <article
    ref="hostRef"
    class="glass-card"
    data-glass-ignore
    :class="[`is-${size}`, { 'is-fallback': fallback }]"
    :style="radiusStyle"
    v-bind="$attrs"
  >
    <canvas ref="canvasRef" class="glass-card__canvas" data-glass-surface aria-hidden="true"></canvas>
    <div class="glass-card__content">
      <header v-if="$slots.header" class="glass-card__header">
        <slot name="header" />
      </header>
      <slot />
    </div>
  </article>
</template>

<style scoped>
.glass-card {
  position: relative;
  display: block;
  min-width: 0;
  isolation: isolate;
  color: #f4f7ff;
  text-align: left;
}

.glass-card.is-mini {
  --gc-padding: var(--glass-card-mini-padding);
}

.glass-card.is-small {
  --gc-padding: var(--glass-card-small-padding);
}

.glass-card.is-medium {
  --gc-padding: var(--glass-card-medium-padding);
}

.glass-card.is-large {
  --gc-padding: var(--glass-card-large-padding);
}

.glass-card__canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  pointer-events: none;
}

.glass-card__content {
  position: relative;
  z-index: 1;
  padding: var(--gc-padding);
}

.glass-card__header {
  margin-bottom: 10px;
}

.glass-card.is-fallback {
  background: var(--glass-fallback-bg);
  border: 1px solid var(--glass-fallback-border);
  backdrop-filter: blur(18px) saturate(140%);
}

.glass-card.is-fallback .glass-card__canvas {
  opacity: 0;
}
</style>
