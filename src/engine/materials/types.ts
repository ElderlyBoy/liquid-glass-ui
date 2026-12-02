import type { GlassMaterialKind } from '@/types'

/**
 * 统一材质配置。
 *
 * 这里的数值都会直接进入 Shader，不是 CSS 外观参数：
 * refraction 控制边缘采样偏移，blur 换算成 mipmap LOD，
 * opacity 是染色覆盖强度（不是整块透明度），frost 控制乳白质感。
 */
export interface GlassMaterial {
  type: GlassMaterialKind
  /** 折射强度：边缘采样偏移 = refraction × 折射带宽度 */
  refraction: number
  /** 磨砂模糊半径，CSS px；换算为 mipmap LOD 采样 */
  blur: number
  /** 染色颜色，支持 #rgb / #rrggbb / rgb() */
  tint: string
  /** 染色覆盖强度 0..1：只覆盖一部分，保留背景结构 */
  opacity: number
  /** 磨砂乳白强度 0..1 */
  frost: number
  /** 边缘光强度 */
  rimIntensity: number
  /** 高光强度 */
  specularIntensity: number
  /** Fresnel 强度倍率 */
  fresnelIntensity: number
  /** Fresnel 指数：越大边缘越窄、越锐 */
  fresnelPower: number
  /** 边缘线不透明度 */
  borderAlpha: number
  /** 边缘线宽度，CSS px */
  borderWidth: number
}

/**
 * Playground 的全局调优系数。
 *
 * 使用倍率而不是绝对值，避免把所有材质压成同一套外观：
 * Clear 仍是低模糊高折射，Card 仍是磨砂，Tinted 仍保留染色。
 * blurExtra 是额外增加的模糊半径（px），其余字段是倍率。
 */
export interface GlassMaterialTuning {
  refractionScale?: number
  blurExtra?: number
  fresnelScale?: number
  specularScale?: number
  rimScale?: number
  opacityScale?: number
}
