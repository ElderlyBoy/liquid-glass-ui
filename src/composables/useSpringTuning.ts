import { toValue, watch, type MaybeRefOrGetter } from 'vue'
import type { Spring } from '@/engine/physics'

/**
 * 全局运动调优。
 *
 * 滑杆改变的是刚度/阻尼倍率，不是某一条具体轨迹；每个组件保留自己的
 * 基础手感（按钮干脆、Tabs 有惯性、Slide 回弹明显），只整体放大或收敛。
 */
export interface GlassMotionTuning {
  stiffnessScale?: number
  dampingScale?: number
}

export function useSpringTuning(
  springs: readonly Spring[],
  tuning: MaybeRefOrGetter<GlassMotionTuning | undefined>,
): void {
  watch(
    () => toValue(tuning),
    (value) => {
      const stiffnessScale = value?.stiffnessScale ?? 1
      const dampingScale = value?.dampingScale ?? 1
      for (const spring of springs) {
        spring.setTuning(stiffnessScale, dampingScale)
      }
    },
    { deep: true, immediate: true },
  )
}
