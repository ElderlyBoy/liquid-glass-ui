import type { GlassMaterial } from './types'

/** 清透玻璃：按钮、Tabs、Select、滑块使用。折射明显、几乎不染色。 */
export const CLEAR_MATERIAL: GlassMaterial = {
  type: 'clear',
  refraction: 1.15,
  blur: 0,
  tint: '#ffffff',
  opacity: 0.04,
  frost: 0,
  rimIntensity: 0.45,
  specularIntensity: 0.9,
  fresnelIntensity: 1,
  fresnelPower: 4,
  borderAlpha: 0.3,
  borderWidth: 1,
}
