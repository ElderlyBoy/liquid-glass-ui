<script setup lang="ts">
import { computed, ref } from 'vue'
import { customColor, scene } from '@/playground/backdrop'

/**
 * Playground 的演示舞台：背景是真实 DOM（渐变 + 细线 + 文字），
 * 玻璃组件作为兄弟层放在上方，因此快照纹理里不会出现组件自身。
 *
 * 通过作用域插槽把 snapshotRoot getter 传给子组件：
 * 父组件的 scene ref 在子组件挂载时可能还没赋值，getter 可以延迟解析。
 */
const props = withDefaults(
  defineProps<{
    variant?: 'aurora' | 'sunset' | 'lagoon' | 'mono'
    word?: string
    caption?: string
    height?: number
    align?: 'center' | 'start'
  }>(),
  {
    variant: 'aurora',
    word: '',
    caption: '',
    height: 260,
    align: 'center',
  },
)

const sceneRef = ref<HTMLElement | null>(null)
const getSnapshotRoot = () => sceneRef.value

const stageStyle = computed(() => ({ '--demo-height': `${props.height}px` }))

/** 与页面背景共用 scene：切换时舞台 style 属性变化，会触发快照重建 */
const sceneStyle = computed<Record<string, string>>(() => {
  switch (scene.value) {
    case 'light':
      return {
        background:
          'linear-gradient(115deg, rgba(7, 12, 22, 0.34), rgba(7, 12, 22, 0.34)), radial-gradient(circle at 20% 20%, rgba(255, 214, 232, 0.9), transparent 52%), radial-gradient(circle at 78% 76%, rgba(160, 200, 255, 0.9), transparent 54%), linear-gradient(126deg, #f6f8ff, #dbe6ff 52%, #ffeaf3)',
      }
    case 'dark':
      return {
        background:
          'radial-gradient(circle at 18% 22%, rgba(80, 120, 190, 0.32), transparent 52%), radial-gradient(circle at 82% 78%, rgba(120, 70, 150, 0.26), transparent 54%), linear-gradient(128deg, #04060b, #0d1422 52%, #070a12)',
      }
    case 'shapes':
      return {
        background:
          'radial-gradient(circle at 18% 24%, rgba(90, 170, 255, 0.72), transparent 34%), radial-gradient(circle at 74% 62%, rgba(255, 118, 190, 0.58), transparent 32%), radial-gradient(circle at 46% 86%, rgba(120, 255, 220, 0.46), transparent 30%), linear-gradient(122deg, #081028, #25123d 54%, #071b24)',
      }
    case 'image':
      return {
        background:
          "linear-gradient(115deg, rgba(4, 8, 18, 0.2), rgba(4, 8, 18, 0.45)), url('/backdrop-aurora.svg') center / cover no-repeat",
      }
    case 'custom':
      return { background: customColor.value }
    default:
      return {
        background:
          'radial-gradient(circle at 18% 22%, rgba(122, 210, 255, 0.55), transparent 54%), radial-gradient(circle at 82% 82%, rgba(255, 128, 190, 0.42), transparent 50%), linear-gradient(116deg, #091331, #1a2a60 54%, #431a3b)',
      }
  }
})
</script>

<template>
  <div class="demo" :class="[`demo--${variant}`, `demo--scene-${scene}`]" :style="stageStyle">
    <div ref="sceneRef" class="demo__scene" :style="sceneStyle" aria-hidden="true">
      <div class="demo__glow"></div>
      <span
        v-for="index in 9"
        :key="`v-${index}`"
        class="demo__line demo__line--v"
        :style="{ left: `${index * 10}%` }"
      ></span>
      <span
        v-for="index in 4"
        :key="`h-${index}`"
        class="demo__line demo__line--h"
        :style="{ top: `${index * 20}%` }"
      ></span>
      <span v-if="word" class="demo__word">{{ word }}</span>
      <span v-if="caption" class="demo__caption">{{ caption }}</span>
    </div>

    <div class="demo__content" :style="{ alignItems: align }">
      <slot :snapshot-root="getSnapshotRoot" />
    </div>
  </div>
</template>

<style scoped>
.demo {
  position: relative;
  min-height: var(--demo-height);
  border: 1px solid var(--pg-line);
  border-radius: 22px;
  overflow: hidden;
  isolation: isolate;
  background: #06080d;
}

.demo__scene {
  --demo-a: rgba(122, 210, 255, 0.55);
  --demo-b: rgba(255, 128, 190, 0.42);
  --demo-c: #1a2a60;
  position: absolute;
  inset: 0;
  overflow: hidden;
  background:
    radial-gradient(circle at 18% 22%, var(--demo-a), transparent 54%),
    radial-gradient(circle at 82% 82%, var(--demo-b), transparent 50%),
    linear-gradient(116deg, #091331, var(--demo-c) 54%, #431a3b);
}

.demo--sunset .demo__scene {
  --demo-a: rgba(255, 176, 110, 0.6);
  --demo-b: rgba(255, 96, 148, 0.5);
  --demo-c: #4a1e3a;
  background:
    radial-gradient(circle at 20% 18%, var(--demo-a), transparent 52%),
    radial-gradient(circle at 80% 84%, var(--demo-b), transparent 52%),
    linear-gradient(120deg, #1b1430, var(--demo-c) 52%, #6a2638);
}

.demo--lagoon .demo__scene {
  --demo-a: rgba(122, 255, 222, 0.5);
  --demo-b: rgba(98, 160, 255, 0.5);
  --demo-c: #123f56;
  background:
    radial-gradient(circle at 24% 26%, var(--demo-a), transparent 52%),
    radial-gradient(circle at 76% 78%, var(--demo-b), transparent 54%),
    linear-gradient(118deg, #082531, var(--demo-c) 52%, #1d2a5c);
}

.demo--mono .demo__scene {
  --demo-a: rgba(228, 236, 255, 0.32);
  --demo-b: rgba(160, 172, 200, 0.26);
  --demo-c: #23262f;
  background:
    radial-gradient(circle at 22% 24%, var(--demo-a), transparent 56%),
    radial-gradient(circle at 78% 80%, var(--demo-b), transparent 52%),
    linear-gradient(118deg, #101218, var(--demo-c) 54%, #33313a);
}

.demo__glow {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.1), transparent 62%);
}

/* Light 场景仍保留浅色页面，但舞台加一层薄烟，让白字标签和玻璃边缘可读 */
.demo--scene-light .demo__glow {
  background: radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.16), transparent 64%);
}

.demo--scene-light .demo__caption,
.demo--scene-light .demo__content :deep(.demo-group__label) {
  color: rgba(8, 13, 22, 0.78);
}

.demo--scene-light .demo__content :deep(.demo-group__hint) {
  color: rgba(8, 13, 22, 0.54);
}

.demo--scene-light .demo__word {
  color: rgba(8, 13, 22, 0.16);
}

.demo__line {
  position: absolute;
  background: rgba(255, 255, 255, 0.15);
}

.demo__line--v {
  top: 0;
  width: 1px;
  height: 100%;
}

.demo__line--h {
  left: 0;
  width: 100%;
  height: 1px;
}

.demo__word {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  font-size: 62px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: rgba(255, 255, 255, 0.16);
  white-space: nowrap;
  pointer-events: none;
}

.demo__caption {
  position: absolute;
  left: 18px;
  top: 16px;
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: 0.18em;
  color: rgba(255, 255, 255, 0.66);
}

.demo__content {
  position: relative;
  z-index: 1;
  display: flex;
  justify-content: center;
  gap: 18px;
  box-sizing: border-box;
  min-height: var(--demo-height);
  padding: 44px 28px 28px;
}

@media (max-width: 720px) {
  .demo__word {
    font-size: 38px;
  }

  .demo__content {
    padding: 40px 16px 22px;
    gap: 12px;
  }
}</style>
