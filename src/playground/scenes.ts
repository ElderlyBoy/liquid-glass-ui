/** Playground 支持的背景场景。custom 由取色器切换，不占用预设按钮。 */
export type SceneId = 'light' | 'dark' | 'gradient' | 'shapes' | 'image' | 'custom'

export interface BackdropScene {
  id: Exclude<SceneId, 'custom'>
  label: string
}

/**
 * 预设场景的顺序即按钮顺序。
 * 这些背景不是装饰：玻璃必须折射有结构的背景，才能观察边缘弯曲、
 * 色散与磨砂强度，所以纯白背景不被作为默认场景。
 */
export const BACKDROP_SCENES: readonly BackdropScene[] = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'shapes', label: 'Shapes' },
  { id: 'image', label: 'Image' },
]
