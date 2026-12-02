/** 六个组件共用的尺寸档位。 */
export type GlassSize = 'mini' | 'small' | 'medium' | 'large'

/** 玻璃材质：清透、磨砂、染色。Card 也复用同一联合类型。 */
export type GlassMaterialKind = 'clear' | 'frosted' | 'tinted'

/**
 * 统一尺寸令牌（单位均为 CSS px）。
 * 与 src/styles/tokens.css 中的变量一一对应；引擎还需要这些数值参与
 * “设计单位”换算（Shader 的明暗按 120 单位高的透镜标定）。
 */
export interface GlassSizeToken {
  /** 控件高度 */
  height: number
  /** 基础圆角 */
  radius: number
  /** 正文字号 */
  font: number
  /** 图标边长 */
  icon: number
  /** 横向内边距 */
  paddingX: number
  /** 图标与文字间距 */
  gap: number
}

/** 四档尺寸的完整令牌表。 */
export type GlassSizeTokens = Record<GlassSize, GlassSizeToken>
