import type { GlassMaterial } from './types'

/** 染色玻璃：彩色按钮与 Action Button 使用。默认蓝紫，可被组件 tint 覆盖。 */
export const TINTED_MATERIAL: GlassMaterial = {
  type: 'tinted',
  refraction: 0.86,
  blur: 3,
  tint: '#4f8cff',
  opacity: 0.28,
  frost: 0.12,
  rimIntensity: 0.62,
  specularIntensity: 0.75,
  fresnelIntensity: 1,
  fresnelPower: 4,
  borderAlpha: 0.2,
  borderWidth: 1,
}
