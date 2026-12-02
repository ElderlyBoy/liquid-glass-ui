import type { GlassMaterialKind } from '@/types'
import type { GlassMaterial, GlassMaterialTuning } from './types'
import { CLEAR_MATERIAL } from './ClearMaterial'
import { FROSTED_MATERIAL } from './FrostedMaterial'
import { TINTED_MATERIAL } from './TintedMaterial'

export type { GlassMaterial, GlassMaterialTuning } from './types'

export const GLASS_MATERIALS: Record<GlassMaterialKind, GlassMaterial> = {
  clear: CLEAR_MATERIAL,
  frosted: FROSTED_MATERIAL,
  tinted: TINTED_MATERIAL,
}

/** 复制一份材质再覆盖个别字段：避免组件修改控件参数时污染共享预设 */
export function createMaterial(
  kind: GlassMaterialKind,
  overrides: Partial<GlassMaterial> = {},
): GlassMaterial {
  return { ...GLASS_MATERIALS[kind], ...overrides, type: kind }
}

/** 把全局倍率作用在材质副本上；非有限值忽略，避免滑杆传 NaN 破坏 Shader 参数 */
export function applyMaterialTuning(
  material: GlassMaterial,
  tuning: GlassMaterialTuning | undefined,
): GlassMaterial {
  if (!tuning) return material

  const scale = (value: number | undefined, fallback = 1): number =>
    Number.isFinite(value) ? Math.min(4, Math.max(0, value as number)) : fallback
  const blur = Number.isFinite(tuning.blurExtra)
    ? Math.min(48, Math.max(0, tuning.blurExtra as number))
    : 0

  return {
    ...material,
    refraction: material.refraction * scale(tuning.refractionScale),
    blur: material.blur + blur,
    fresnelIntensity: material.fresnelIntensity * scale(tuning.fresnelScale),
    specularIntensity: material.specularIntensity * scale(tuning.specularScale),
    rimIntensity: material.rimIntensity * scale(tuning.rimScale),
    opacity: Math.min(1, Math.max(0, material.opacity * scale(tuning.opacityScale))),
  }
}

