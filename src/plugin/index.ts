import type { App, Plugin } from 'vue'
import GlassButton from '@/components/GlassButton.vue'
import GlassActionButton from '@/components/GlassActionButton.vue'
import GlassTabs from '@/components/GlassTabs.vue'
import GlassSlideToConfirm from '@/components/GlassSlideToConfirm.vue'
import GlassCard from '@/components/GlassCard.vue'
import GlassSelect from '@/components/GlassSelect.vue'
import { GLASS_LIQUID_OPTIONS, type GlassLiquidOptions } from './options'

export type { GlassLiquidOptions }
export { GLASS_LIQUID_OPTIONS, isUsableSnapshotRoot } from './options'

const components = {
  GlassButton,
  GlassActionButton,
  GlassTabs,
  GlassSlideToConfirm,
  GlassCard,
  GlassSelect,
} as const

/**
 * 组件库入口插件：注册六个组件，并向组件注入全局背景配置。
 *
 * 示例：
 * app.use(GlassLiquidPlugin, {
 *   snapshotRoot: () => document.querySelector('#glass-background'),
 * })
 */
export const GlassLiquidPlugin: Plugin<[GlassLiquidOptions?]> = {
  install(app: App, options: GlassLiquidOptions = {}) {
    app.provide(GLASS_LIQUID_OPTIONS, options)
    for (const [name, component] of Object.entries(components)) {
      app.component(name, component)
    }
  },
}

export default GlassLiquidPlugin
