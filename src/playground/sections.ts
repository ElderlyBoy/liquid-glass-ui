import type { GlassSize } from '@/types'

export interface PlaygroundSection {
  id: string
  no: string
  name: string
  desc: string
  /** 当前阶段该区域尚未接入渲染器时的说明，Phase 6 起会被真实组件替换 */
  note: string
  phase: string
  sizes: readonly GlassSize[]
}

/** Playground 的六个展示区，顺序与实现顺序一致。 */
export const PLAYGROUND_SECTIONS: readonly PlaygroundSection[] = [
  {
    id: 'glass-button',
    no: '01',
    name: 'GlassButton',
    desc: 'Base liquid glass button',
    note: 'clear / tinted 两种材质，hover 膨胀与 press 压缩由弹簧驱动，支持键盘焦点与原生 button 属性。',
    phase: 'Phase 6 · Live',
    sizes: ['mini', 'small', 'medium', 'large'],
  },
  {
    id: 'glass-action-button',
    no: '02',
    name: 'GlassActionButton',
    desc: 'Async action with a merging droplet',
    note: '右侧独立液滴在按下时向主体靠拢，通过 SDF smooth union 融合，Promise 驱动 loading / success / error。',
    phase: 'Phase 6 · Live',
    sizes: ['mini', 'small', 'medium', 'large'],
  },
  {
    id: 'glass-tabs',
    no: '03',
    name: 'GlassTabs',
    desc: 'Segmented control with a glass lens',
    note: '多个 Tab 共享一个玻璃容器，选中项由真实玻璃 Lens 表示，切换时带弹簧惯性与宽度过渡。',
    phase: 'Phase 6 · Live',
    sizes: ['mini', 'small', 'medium', 'large'],
  },
  {
    id: 'glass-slide-to-confirm',
    no: '04',
    name: 'GlassSlideToConfirm',
    desc: 'Drag to confirm, spring back',
    note: 'Pointer Capture 驱动 1:1 拖拽，阈值确认、未达阈值弹性回弹，处理 pointercancel 与窗口失焦。',
    phase: 'Phase 6 · Live',
    sizes: ['mini', 'small', 'medium', 'large'],
  },
  {
    id: 'glass-card',
    no: '05',
    name: 'GlassCard',
    desc: 'Frosted, clear and tinted panels',
    note: '磨砂或染色玻璃面板，Fresnel 边缘光，可在卡片内放置标题、数字与不同内容观察折射。',
    phase: 'Phase 6 · Live',
    sizes: ['mini', 'small', 'medium', 'large'],
  },
  {
    id: 'glass-select',
    no: '06',
    name: 'GlassSelect',
    desc: 'Dropdown that grows from the trigger',
    note: '展开时按钮向下延伸为列表，连接区域保持连续玻璃，支持键盘操作与点击外部关闭。',
    phase: 'Phase 6 · Live',
    sizes: ['mini', 'small', 'medium', 'large'],
  },
]
