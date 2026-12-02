<script setup lang="ts">
import { BACKDROP_SCENES, type SceneId } from './scenes'

const scene = defineModel<SceneId>({ required: true })
const color = defineModel<string>('color', { required: true })

/**
 * 取色器的 input 事件同时切换场景：用户挑选颜色后，画面必须立刻
 * 变成该纯色背景，而不是停留在上一个预设场景上。
 */
function applyColor(event: Event) {
  const input = event.target as HTMLInputElement
  color.value = input.value
  scene.value = 'custom'
}
</script>

<template>
  <div class="pg-toolbar">
    <span class="pg-toolbar__label">Background</span>

    <div class="pg-toolbar__scenes" role="group" aria-label="Backdrop scene">
      <button
        v-for="item in BACKDROP_SCENES"
        :key="item.id"
        type="button"
        class="pg-scene"
        :class="{ 'is-active': scene === item.id }"
        :aria-pressed="scene === item.id"
        @click="scene = item.id"
      >
        <span class="pg-scene__swatch" :data-swatch="item.id" aria-hidden="true"></span>
        {{ item.label }}
      </button>
    </div>

    <label class="pg-color" :class="{ 'is-active': scene === 'custom' }">
      <span class="pg-color__label">Custom</span>
      <input
        class="pg-color__input"
        type="color"
        :value="color"
        aria-label="Custom backdrop color"
        @input="applyColor"
      />
      <span class="pg-color__value">{{ color }}</span>
    </label>
  </div>
</template>
