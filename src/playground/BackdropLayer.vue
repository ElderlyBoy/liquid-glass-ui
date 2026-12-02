<script setup lang="ts">
import type { SceneId } from './scenes'

/**
 * 背景层。
 *
 * 所有形状都用真实 DOM 元素绘制，而不是伪元素：Phase 4 的 DOM Snapshot
 * 只遍历真实节点，伪元素不会被画进背景纹理，玻璃就折射不到它们。
 */
defineProps<{ scene: SceneId; color: string }>()
</script>

<template>
  <div
    class="pg-backdrop"
    :data-scene="scene"
    :style="scene === 'custom' ? { backgroundColor: color } : undefined"
    aria-hidden="true"
  >
    <div v-if="scene === 'shapes'" class="pg-shapes">
      <span class="pg-shape pg-shape--cobalt"></span>
      <span class="pg-shape pg-shape--magenta"></span>
      <span class="pg-shape pg-shape--teal"></span>
      <span class="pg-shape pg-shape--amber"></span>
      <span class="pg-shape pg-shape--ring"></span>
    </div>

    <!-- 暗角：让玻璃边缘的高光有明暗对比可循，同时是快照支持的真实节点 -->
    <div class="pg-backdrop__veil"></div>
  </div>
</template>
