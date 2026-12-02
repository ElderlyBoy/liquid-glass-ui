import { computed, reactive } from 'vue'
import type { GlassMaterialTuning } from '@/engine/materials'
import type { GlassMotionTuning } from '@/composables'

/**
 * Playground 全局调优状态。
 *
 * 材质参数是“倍率”而不是绝对值：Clear、Frosted、Tinted 的差异来自预设，
 * 滑杆只放大/收敛折射、Fresnel、高光、边缘光和染色透明度，避免三种材质
 * 被调成同一种外观。Blur 额外加像素，因为磨砂预设本来就有基础模糊。
 * Spring 同样是倍率，每个组件保留自己的基础手感。
 */
export interface PlaygroundTuningState {
  refraction: number
  blur: number
  fresnel: number
  specular: number
  rim: number
  tint: number
  stiffness: number
  damping: number
}

export const TUNING_DEFAULTS: Readonly<PlaygroundTuningState> = Object.freeze({
  refraction: 1,
  blur: 0,
  fresnel: 1,
  specular: 1,
  rim: 1,
  tint: 1,
  stiffness: 1,
  damping: 1,
})

export const tuningState = reactive<PlaygroundTuningState>({ ...TUNING_DEFAULTS })

export const materialTuning = computed<GlassMaterialTuning>(() => ({
  refractionScale: tuningState.refraction,
  blurExtra: tuningState.blur,
  fresnelScale: tuningState.fresnel,
  specularScale: tuningState.specular,
  rimScale: tuningState.rim,
  opacityScale: tuningState.tint,
}))

export const motionTuning = computed<GlassMotionTuning>(() => ({
  stiffnessScale: tuningState.stiffness,
  dampingScale: tuningState.damping,
}))

export function resetTuning(): void {
  Object.assign(tuningState, TUNING_DEFAULTS)
}
