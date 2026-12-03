<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { getRenderer, type GlassSurface, type RendererStats } from '@/engine'
import { createMaterial, GLASS_MATERIALS } from '@/engine/materials'
import type { GlassMaterialKind } from '@/types'

/**
 * Shader Lab + DOM Snapshot Lab。
 *
 * 舞台背景不再是 Canvas 手绘，而是真实 DOM：渐变、细线、文本、<img> 与内联 <svg>。
 * 玻璃表面注册 snapshotRoot 后，Renderer 会自己采集这块 DOM 的局部区域并上传纹理。
 * 面板上的 Repaint / 材质 / 滑杆仍然保留，用来验证快照与光学参数的组合。
 */
const TEXTURE_PADDING = 28
const SURFACE_RADIUS = 22

const sceneRef = ref<HTMLDivElement | null>(null)
const hostRef = ref<HTMLDivElement | null>(null)
const glassRef = ref<HTMLCanvasElement | null>(null)

const renderer = getRenderer()
const stats = ref<RendererStats>(renderer.getStats())
const fallback = ref(!renderer.available)
const materialKind = ref<GlassMaterialKind>('clear')
const dropletMode = ref(false)

const materialKinds: GlassMaterialKind[] = ['clear', 'frosted', 'tinted']

/** 滑杆值从预设初始化，切换材质时整体重置，避免参数与预设含义错位 */
const params = reactive({
  refraction: GLASS_MATERIALS.clear.refraction,
  blur: GLASS_MATERIALS.clear.blur,
  fresnel: GLASS_MATERIALS.clear.fresnelIntensity,
  specular: GLASS_MATERIALS.clear.specularIntensity,
  rim: GLASS_MATERIALS.clear.rimIntensity,
  tint: GLASS_MATERIALS.clear.opacity,
})

/** 场景色调：每次 Repaint 偏移一次，用来肉眼确认快照真的重新采集了 */
const tone = ref(0)
const sceneStyle = computed<Record<string, string>>(() => ({
  '--probe-a': `hsl(${198 + tone.value * 26} 95% 72% / 0.52)`,
  '--probe-b': `hsl(${262 + tone.value * 26} 64% 40%)`,
  '--probe-c': `hsl(${18 + tone.value * 26} 88% 56% / 0.48)`,
}))

let surface: GlassSurface | null = null
let stopStats: (() => void) | null = null
let dropletFrame = 0
let dropletStart = 0

const state = computed(() => {
  if (!stats.value.available) return 'CSS fallback · no WebGL2'
  if (stats.value.contextLost) return 'Context lost'
  if (fallback.value) return 'CSS fallback'
  return 'Live · WebGL2'
})

const stateKind = computed(() => {
  if (!stats.value.available || fallback.value) return 'fallback'
  if (stats.value.contextLost) return 'lost'
  return 'live'
})

function repaint() {
  tone.value = (tone.value + 1) % 6
  // MutationObserver 会捕捉到 style 变化，这里再显式触发一次，避免时序抖动
  renderer.invalidateSnapshots()
}

function applyParams() {
  if (!surface) return
  surface.applyMaterial(
    createMaterial(materialKind.value, {
      refraction: params.refraction,
      blur: params.blur,
      fresnelIntensity: params.fresnel,
      specularIntensity: params.specular,
      rimIntensity: params.rim,
      opacity: params.tint,
    }),
  )
}

function selectMaterial(kind: GlassMaterialKind) {
  materialKind.value = kind
  const preset = GLASS_MATERIALS[kind]
  params.refraction = preset.refraction
  params.blur = preset.blur
  params.fresnel = preset.fresnelIntensity
  params.specular = preset.specularIntensity
  params.rim = preset.rimIntensity
  params.tint = preset.opacity
  applyParams()
}

function dropletLoop(now: number) {
  if (!surface || !dropletMode.value) return
  const elapsed = (now - dropletStart) / 1000
  surface.setDroplet({ x: 80 + Math.sin(elapsed * 1.5) * 40, y: 4, radius: 46, softness: 16 })
  dropletFrame = requestAnimationFrame(dropletLoop)
}

function toggleDroplet() {
  dropletMode.value = !dropletMode.value
  if (!surface) return
  if (dropletMode.value) {
    const rect = hostRef.value?.getBoundingClientRect()
    const halfHeight = rect ? Math.max(36, rect.height / 2 - 10) : 48
    surface.setBody({ x: 0, y: 0, halfWidth: 86, halfHeight })
    dropletStart = performance.now()
    dropletFrame = requestAnimationFrame(dropletLoop)
  } else {
    cancelAnimationFrame(dropletFrame)
    dropletFrame = 0
    surface.setBody(null)
    surface.setDroplet(null)
  }
}

function handlePointerMove(event: PointerEvent) {
  const host = hostRef.value
  if (!host || !surface) return
  const rect = host.getBoundingClientRect()
  surface.setPointer(
    event.clientX - rect.left - rect.width / 2,
    event.clientY - rect.top - rect.height / 2,
    1,
  )
}

function handlePointerLeave() {
  surface?.setPointer(0, 0, 0)
}

function loseContext() {
  renderer.loseContextForTesting()
}

function restoreContext() {
  renderer.restoreContextForTesting()
}

onMounted(() => {
  // 只关心状态字段：FPS 每 500ms 变化一次，若每次都写 stats 会触发组件重渲染，
  // 进而重写 :style，白白让快照失效
  stopStats = renderer.subscribe((next) => {
    if (
      next.available !== stats.value.available ||
      next.contextLost !== stats.value.contextLost ||
      next.surfaces !== stats.value.surfaces
    ) {
      stats.value = next
    }
  })

  if (renderer.available && hostRef.value && glassRef.value && sceneRef.value) {
    surface = renderer.registerSurface({
      host: hostRef.value,
      canvas: glassRef.value,
      radius: SURFACE_RADIUS,
      material: createMaterial('clear'),
      texturePadding: TEXTURE_PADDING,
      snapshotRoot: sceneRef.value,
      onFallback: (value) => {
        fallback.value = value
      },
    })
  }
})

onBeforeUnmount(() => {
  if (dropletFrame) cancelAnimationFrame(dropletFrame)
  if (surface) {
    renderer.unregisterSurface(surface)
    surface = null
  }
  stopStats?.()
  stopStats = null
})
</script>

<template>
  <section class="probe" aria-label="Shader and snapshot lab">
    <div class="probe__bar">
      <span class="probe__tag">Engine</span>
      <span class="probe__state" :data-state="stateKind">
        <i class="probe__dot" aria-hidden="true"></i>
        {{ state }}
      </span>
      <span class="probe__phase">Phase 4 · DOM snapshot</span>

      <div class="probe__actions">
        <button type="button" class="probe__button" @click="repaint">Repaint snapshot</button>
        <button
          type="button"
          class="probe__button"
          :disabled="!stats.available || stats.contextLost"
          @click="loseContext"
        >
          Lose context
        </button>
        <button
          type="button"
          class="probe__button"
          :disabled="!stats.contextLost"
          @click="restoreContext"
        >
          Restore
        </button>
      </div>
    </div>

    <div
      class="probe__stage"
      @pointermove="handlePointerMove"
      @pointerleave="handlePointerLeave"
    >
      <div ref="sceneRef" class="probe__scene" :style="sceneStyle" aria-hidden="true">
        <div class="probe__scene-glow"></div>

        <span
          v-for="index in 8"
          :key="index"
          class="probe__scene-stripe"
          :style="{ left: `${4 + index * 11}%` }"
        ></span>

        <span class="probe__scene-caption">DOM SNAPSHOT</span>
        <span class="probe__scene-word">DOM TEXT</span>
        <span class="probe__scene-note">渐变 · 文本 · 图片 · 内联 SVG</span>

        <svg class="probe__scene-svg" viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="46" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="1.5" />
          <circle cx="60" cy="60" r="30" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.5" />
          <path d="M12 74 L108 46" fill="none" stroke="rgba(255,255,255,0.5)" stroke-width="1.5" />
        </svg>

        <img class="probe__scene-photo" src="/backdrop-aurora.svg" alt="" />
      </div>

      <div ref="hostRef" class="probe__surface" :class="{ 'is-fallback': fallback }">
        <canvas ref="glassRef" class="probe__glass" data-glass-surface aria-hidden="true"></canvas>
        <div v-show="!dropletMode" class="probe__content">
          <span class="probe__eyebrow">Liquid Glass · WebGL2</span>
          <strong>Refraction, not a blur filter</strong>
          <span class="probe__hint">边缘折射 · RGB 色散 · Fresnel · 指针高光</span>
        </div>
      </div>
    </div>

    <div class="probe__controls">
      <div class="probe__group">
        <span class="probe__label">Material</span>
        <div class="probe__segmented">
          <button
            v-for="kind in materialKinds"
            :key="kind"
            type="button"
            class="probe__chip"
            :class="{ 'is-active': materialKind === kind }"
            @click="selectMaterial(kind)"
          >
            {{ kind }}
          </button>
        </div>
        <button
          type="button"
          class="probe__chip probe__chip--toggle"
          :class="{ 'is-active': dropletMode }"
          @click="toggleDroplet"
        >
          Droplet
        </button>
      </div>

      <label class="probe__slider">
        <span>Refraction</span>
        <input v-model.number="params.refraction" type="range" min="0" max="2" step="0.02" @input="applyParams" />
        <em>{{ params.refraction.toFixed(2) }}</em>
      </label>

      <label class="probe__slider">
        <span>Blur</span>
        <input v-model.number="params.blur" type="range" min="0" max="32" step="1" @input="applyParams" />
        <em>{{ params.blur.toFixed(0) }}px</em>
      </label>

      <label class="probe__slider">
        <span>Fresnel</span>
        <input v-model.number="params.fresnel" type="range" min="0" max="2" step="0.05" @input="applyParams" />
        <em>{{ params.fresnel.toFixed(2) }}</em>
      </label>

      <label class="probe__slider">
        <span>Specular</span>
        <input v-model.number="params.specular" type="range" min="0" max="2" step="0.05" @input="applyParams" />
        <em>{{ params.specular.toFixed(2) }}</em>
      </label>

      <label class="probe__slider">
        <span>Rim</span>
        <input v-model.number="params.rim" type="range" min="0" max="1.5" step="0.05" @input="applyParams" />
        <em>{{ params.rim.toFixed(2) }}</em>
      </label>

      <label class="probe__slider">
        <span>Tint</span>
        <input v-model.number="params.tint" type="range" min="0" max="0.6" step="0.01" @input="applyParams" />
        <em>{{ params.tint.toFixed(2) }}</em>
      </label>
    </div>
  </section>
</template>
