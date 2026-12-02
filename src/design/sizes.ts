import type { GlassSize, GlassSizeTokens } from '@/types'

/**
 * 尺寸令牌的 TS 镜像。
 *
 * 为什么需要在 TS 里再存一份：Shader 的明暗、折射带宽、边缘高光都按
 * “设计单位”标定（参考实现以 120 单位高的透镜为基准）。引擎必须知道
 * 每个档位的实际像素高度，才能把 CSS px 换算成设计单位，否则同一个
 * 材质在小按钮和大按钮上会出现高光粗细不一致的问题。
 */
export const GLASS_SIZES: GlassSizeTokens = {
  mini: { height: 24, radius: 8, font: 11, icon: 12, paddingX: 9, gap: 5 },
  small: { height: 32, radius: 10, font: 12, icon: 14, paddingX: 12, gap: 6 },
  medium: { height: 40, radius: 12, font: 14, icon: 16, paddingX: 16, gap: 8 },
  large: { height: 52, radius: 16, font: 16, icon: 18, paddingX: 22, gap: 10 },
}

/** 明暗与折射的基准高度（设计单位），与 Shader 中的常量保持一致。 */
export const GLASS_DESIGN_HEIGHT = 120

/** 把某个档位的高度换算成“1 CSS px 等于多少设计单位”。 */
export function designUnitsPerPixel(size: GlassSize): number {
  return GLASS_DESIGN_HEIGHT / GLASS_SIZES[size].height
}
