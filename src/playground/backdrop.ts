import { ref } from 'vue'
import type { SceneId } from './scenes'

/**
 * 全局背景状态。
 *
 * 页面背景与每个 DemoStage 共用同一份 scene：切换背景时，舞台的
 * DOM 样式属性发生变化，SnapshotManager 的 MutationObserver 会收到
 * 通知并重建纹理，玻璃里的折射背景因此不是静态贴图。
 */
export const scene = ref<SceneId>('gradient')
export const customColor = ref('#2a3f6b')
