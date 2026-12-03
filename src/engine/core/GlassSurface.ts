import { parseColor } from './color'
import { GLASS_MATERIALS, type GlassMaterial } from '../materials'

/** 指针光状态：坐标相对表面中心，active 为 0/1 */
export interface PointerState {
  x: number
  y: number
  active: number
}

/** 液滴状态：坐标相对表面中心，softness 是 smooth union 的融合宽度 */
export interface DropletState {
  x: number
  y: number
  radius: number
  softness: number
}

/** 主体几何：允许比表面画布小，为液滴留出空间 */
export interface BodyState {
  x: number
  y: number
  halfWidth: number
  halfHeight: number
}

/**
 * 一个玻璃表面。
 *
 * 每个组件实例对应一个 GlassSurface：
 * - host 提供布局尺寸与交互区域（文字、图标等真实 DOM 位于其上层）；
 * - canvas 是呈现画布，Renderer 把 GPU 结果复制到这里；
 * - 形状与材质参数以 CSS px 保存，绘制时再换算成设备像素。
 *
 * Surface 本身不持有 WebGL 上下文，也不直接绘制；它只是渲染器的数据单元，
 * 因此组件销毁时只需要注销，渲染器负责释放纹理等 GPU 资源。
 */
export interface GlassSurfaceOptions {
  host: HTMLElement
  canvas: HTMLCanvasElement
  /** 圆角半径，CSS px */
  radius?: number
  /** 材质预设；未提供时使用清透玻璃 */
  material?: GlassMaterial
  /** 背景纹理四周的留白，CSS px；折射需要采样形状之外的背景 */
  texturePadding?: number
  /** DOM 快照根：传入后 Renderer 会直接采集该子树，不再需要手工上传纹理 */
  snapshotRoot?: HTMLElement
  /** 额外排除规则：返回 true 的元素及其子树不进入快照 */
  exclude?: (element: Element) => boolean
  /** 渲染器无法绘制（WebGL2 不可用 / Context Lost / 着色器失败）时的回调 */
  onFallback?: (fallback: boolean) => void
}

export class GlassSurface {
  readonly id: number
  readonly host: HTMLElement
  readonly canvas: HTMLCanvasElement
  readonly ctx: CanvasRenderingContext2D | null

  /** 布局尺寸（CSS px），来自 host.clientWidth / clientHeight */
  width = 0
  height = 0
  /** 呈现画布的实际像素尺寸 */
  pixelWidth = 0
  pixelHeight = 0

  visible = true
  dirty = true
  fallback = false

  radius: number

  /* ── 材质参数（由 GlassMaterial 写入，可在运行时调整）── */
  materialType: GlassMaterial['type'] = 'clear'
  refraction = 1
  blur = 0
  tint: [number, number, number] = [1, 1, 1]
  tintAlpha = 0.05
  frost = 0
  rimIntensity = 0.55
  specularIntensity = 0.9
  fresnelIntensity = 1
  fresnelPower = 4
  borderAlpha = 0.22
  borderWidth = 1

  /* ── 形状与交互 ── */
  texturePadding: number
  pointer: PointerState = { x: 0, y: 0, active: 0 }
  droplet: DropletState | null = null
  body: BodyState | null = null

  texture: WebGLTexture | null = null
  textureSource: TexImageSource | null = null
  textureDirty = false

  /** DOM 快照来源；为 null 时使用手工上传的纹理（测试或外部页面） */
  snapshotRoot: HTMLElement | null = null
  snapshotDirty = true
  snapshotCanvas: HTMLCanvasElement | null = null
  /** 快照排除规则，由全局配置和 Renderer 合并使用 */
  exclude: ((element: Element) => boolean) | null = null

  private readonly requestRender: () => void
  private readonly fallbackListener: ((fallback: boolean) => void) | null

  constructor(id: number, options: GlassSurfaceOptions, requestRender: () => void) {
    this.id = id
    this.host = options.host
    this.canvas = options.canvas
    this.ctx = options.canvas.getContext('2d')
    this.requestRender = requestRender
    this.radius = options.radius ?? 12
    this.texturePadding = options.texturePadding ?? 0
    this.snapshotRoot = options.snapshotRoot ?? null
    this.exclude = options.exclude ?? null
    this.fallbackListener = options.onFallback ?? null

    this.assignMaterial(options.material ?? GLASS_MATERIALS.clear)
  }

  /** 切换材质预设：参数整体替换，然后重绘 */
  applyMaterial(material: GlassMaterial): void {
    this.assignMaterial(material)
    this.markDirty()
  }

  private assignMaterial(material: GlassMaterial): void {
    this.materialType = material.type
    this.refraction = material.refraction
    this.blur = material.blur
    this.tint = parseColor(material.tint)
    this.tintAlpha = material.opacity
    this.frost = material.frost
    this.rimIntensity = material.rimIntensity
    this.specularIntensity = material.specularIntensity
    this.fresnelIntensity = material.fresnelIntensity
    this.fresnelPower = material.fresnelPower
    this.borderAlpha = material.borderAlpha
    this.borderWidth = material.borderWidth
  }

  /** 标记为脏并唤醒调度器；同一帧内的多次修改只会产生一次重绘 */
  markDirty(): void {
    this.dirty = true
    this.requestRender()
  }

  /** 指针光位置：x/y 相对表面中心，y 向下为正 */
  setPointer(x: number, y: number, active: number): void {
    this.pointer.x = x
    this.pointer.y = y
    this.pointer.active = active
    this.markDirty()
  }

  setDroplet(droplet: DropletState | null): void {
    this.droplet = droplet ? { ...droplet } : null
    this.markDirty()
  }

  setBody(body: BodyState | null): void {
    this.body = body ? { ...body } : null
    this.markDirty()
  }

  /** 更新背景纹理源（DOM 快照或测试画布），下一次绘制时上传并生成 mipmap */
  setTexture(source: TexImageSource | null, padding = 0): void {
    this.textureSource = source
    this.texturePadding = padding
    this.textureDirty = source !== null
    this.markDirty()
  }

  /** 切换快照根；观察器的注册/注销由 Renderer 统一管理 */
  setSnapshotRoot(root: HTMLElement | null): void {
    this.snapshotRoot = root
    this.snapshotDirty = true
    this.markDirty()
  }

  /** 更新快照排除规则 */
  setExclude(exclude: ((element: Element) => boolean) | null): void {
    this.exclude = exclude
    this.markSnapshotDirty()
  }

  /** 只标记快照失效，由 Renderer 在下一帧重新 capture */
  markSnapshotDirty(): void {
    if (!this.snapshotRoot) return
    this.snapshotDirty = true
    this.markDirty()
  }

  setFallback(fallback: boolean): void {
    if (this.fallback === fallback) return
    this.fallback = fallback
    this.fallbackListener?.(fallback)
  }

  dispose(): void {
    this.textureSource = null
    this.texture = null
    this.snapshotRoot = null
    this.snapshotCanvas = null
    this.exclude = null
    if (this.ctx) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    }
  }
}
