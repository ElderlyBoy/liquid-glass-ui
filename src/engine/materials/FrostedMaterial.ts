import type { GlassMaterial } from './types'

/** 磨砂玻璃：卡片使用。模糊通过 mipmap 采样完成，染色更重、乳白感更强。 */
export const FROSTED_MATERIAL: GlassMaterial = {
  type: 'frosted',
  refraction: 0.62,
  blur: 16,
  tint: '#ffffff',
  opacity: 0.11,
  frost: 0.55,
  rimIntensity: 0.42,
  specularIntensity: 0.32,
  fresnelIntensity: 0.7,
  fresnelPower: 3.2,
  borderAlpha: 0.16,
  borderWidth: 1,
}
