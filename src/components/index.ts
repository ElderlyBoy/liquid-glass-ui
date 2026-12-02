import type { App } from 'vue'
import GlassButton from './GlassButton.vue'
import GlassActionButton from './GlassActionButton.vue'
import GlassTabs from './GlassTabs.vue'
import GlassSlideToConfirm from './GlassSlideToConfirm.vue'
import GlassCard from './GlassCard.vue'
import GlassSelect from './GlassSelect.vue'

export {
  GlassButton,
  GlassActionButton,
  GlassTabs,
  GlassSlideToConfirm,
  GlassCard,
  GlassSelect,
}

export type { GlassSnapshotRoot, GlassOption, GlassComponentMaterial } from './shared'

const components = {
  GlassButton,
  GlassActionButton,
  GlassTabs,
  GlassSlideToConfirm,
  GlassCard,
  GlassSelect,
} as const

/** 一次性全局注册六个组件 */
export const GlassComponents = {
  install(app: App): void {
    for (const [name, component] of Object.entries(components)) {
      app.component(name, component)
    }
  },
}

export default GlassComponents
