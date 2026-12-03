import vertexSource from '../shaders/vertex.glsl?raw'
import fragmentSource from '../shaders/glass.frag.glsl?raw'
import { composeShader } from '../shaders/compose'
import { QuadGeometry } from './Geometry'
import { GlassSurface, type GlassSurfaceOptions } from './GlassSurface'
import { RenderScheduler } from './RenderScheduler'
import { ShaderProgram } from './ShaderProgram'
import { TextureManager } from './TextureManager'
import { captureDomSnapshot, onAssetsReady, SnapshotManager } from '../snapshot'

/** 设备像素比上限：移动端 3x 屏按 3x 渲染会把像素量翻倍，玻璃的收益却很小 */
const MAX_DPR = 2

/** 离屏画布的最大边长：没有单个玻璃表面需要超过这个尺寸 */
const MAX_TARGET_SIZE = 4096

/** 滚动停止后多久把快照恢复为完整 DPR */
const SCROLL_SETTLE_MS = 140

export interface RendererStats {
  available: boolean
  contextLost: boolean
  surfaces: number
  /** 空闲时为 0，尚未产生任何帧时为 null */
  fps: number | null
  dpr: number
  /** 当前正在观察的背景根数量 */
  snapshotRoots: number
  /** 已完成快照捕获次数 */
  snapshotCaptures: number
  /** 快照失败次数（跨域图片、Canvas 污染等） */
  snapshotFailures: number
  /** 当前可见但仍待重拍的表面数量 */
  pendingSnapshots: number
  /** 最近一条快照告警，便于 Playground 显示失败原因 */
  lastSnapshotWarning: string | null
}

let instance: Renderer | null = null

/** 判断当前是否处于可以创建 WebGL 的浏览器环境。SSR 导入时不应触发 */
export function canUseRenderer(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined'
}

/**
 * 浏览器环境安全入口：服务端返回 null，不创建任何浏览器对象。
 * 组件库内部使用这个入口，Playground 才直接使用 getRenderer()。
 */
export function getRendererIfAvailable(): Renderer | null {
  if (!canUseRenderer()) return null
  instance ??= new Renderer()
  return instance
}

/** 整个页面唯一的渲染器入口；第一次调用时创建共享 WebGL2 上下文 */
export function getRenderer(): Renderer {
  const renderer = getRendererIfAvailable()
  if (!renderer) {
    throw new Error('[vue-liquid-glass] Renderer 只能在浏览器环境中创建')
  }
  return renderer
}

/** 释放单例（热更新与页面卸载时使用），避免重复创建上下文耗尽配额 */
export function disposeRenderer(): void {
  instance?.dispose()
  instance = null
}

/**
 * 共享 WebGL2 渲染器。
 *
 * 渲染流程：
 * 1. 离屏画布只创建一次，所有表面共用；
 * 2. 每个表面在离屏画布顶部渲染自己的一块区域（viewport + scissor 限定）；
 * 3. 立刻把该区域 drawImage 到表面自己的 2D Canvas。
 *
 * 为什么用「局部呈现」而不是一个覆盖全屏的展示 Canvas：
 * 玻璃表面之间会重叠，组件的文字、图标、下拉菜单在 DOM 里处于不同层级。
 * 如果只有一个全屏 Canvas，层级与裁剪都要靠引擎模拟；而每个表面一块
 * 独立 Canvas 直接交给浏览器合成，DOM 层级天然正确，Canvas 也不会拦截事件。
 */
export class Renderer {
  /** WebGL2 与着色器都可用时为 true；否则所有表面走 CSS 降级 */
  available: boolean

  private readonly canvas: HTMLCanvasElement
  private readonly gl: WebGL2RenderingContext | null
  private program: ShaderProgram | null = null
  private quad: QuadGeometry | null = null
  private textures: TextureManager | null = null
  private scheduler: RenderScheduler | null = null
  private snapshotManager: SnapshotManager | null = null
  private stopAssets: (() => void) | null = null
  private resizeObserver: ResizeObserver | null = null
  private intersectionObserver: IntersectionObserver | null = null
  private readonly surfaceByHost = new Map<HTMLElement, GlassSurface>()
  private readonly snapshotWarnings = new Set<string>()
  private snapshotCaptures = 0
  private snapshotFailures = 0
  private lastSnapshotWarning: string | null = null

  private readonly surfaces = new Map<number, GlassSurface>()
  private readonly listeners = new Set<(stats: RendererStats) => void>()
  private scrolling = false
  private scrollEndTimer = 0

  private pixelRatio = 1
  private targetWidth = 0
  private targetHeight = 0
  private contextLost = false
  private fps: number | null = null
  private loseContextExt: WEBGL_lose_context | null = null
  private nextId = 1
  private disposed = false

  constructor() {
    if (!canUseRenderer()) {
      throw new Error('[vue-liquid-glass] Renderer 不能在服务端初始化')
    }
    this.canvas = document.createElement('canvas')
    this.canvas.width = 1
    this.canvas.height = 1
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_DPR)

    let gl: WebGL2RenderingContext | null = null
    try {
      gl = this.canvas.getContext('webgl2', {
        alpha: true,
        // 直接从画布复制像素；关闭预乘可以让 Shader 输出直通 alpha，边缘不会发白
        premultipliedAlpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        // 保证 drawImage 读取时绘制缓冲仍然有效，不依赖浏览器合成时机
        preserveDrawingBuffer: true,
      })
    } catch {
      gl = null
    }

    this.gl = gl
    this.available = gl !== null

    if (!gl) {
      // WebGL2 不可用：保留实例，组件仍可注册并拿到降级回调
      return
    }

    this.loseContextExt = gl.getExtension('WEBGL_lose_context')
    this.setupContext()

    this.scheduler = new RenderScheduler(
      (dt) => this.renderFrame(dt),
      (fps) => {
        this.fps = fps
        this.emit()
      },
    )

    // 快照失效 → 只把拥有 snapshotRoot 的表面标脏，下一帧重新捕获
    this.snapshotManager = new SnapshotManager()
    this.snapshotManager.subscribe(() => {
      // 离屏表面不重拍；进入视口时 IntersectionObserver 会补一次
      for (const surface of this.surfaces.values()) {
        if (surface.visible) surface.markSnapshotDirty()
      }
    })
    // 图片 / 内联 SVG 是异步解码的，就绪后要再快照一次
    this.stopAssets = onAssetsReady(() => this.snapshotManager?.invalidate())

    // 观察器全局共享：Playground 有 60+ 表面，按表面各建一个会放大回调与内存开销
    this.resizeObserver = new ResizeObserver(this.handleSurfaceResize)
    this.intersectionObserver = new IntersectionObserver(this.handleSurfaceIntersection, {
      rootMargin: '80px',
    })
    document.addEventListener('scroll', this.handleScroll, { capture: true, passive: true })

    this.canvas.addEventListener('webglcontextlost', this.handleContextLost)
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored)
    window.addEventListener('resize', this.handleResize)
  }

  /** 组件注册一个玻璃表面；销毁时必须调用 unregisterSurface */
  registerSurface(options: GlassSurfaceOptions): GlassSurface {
    const surface = new GlassSurface(this.nextId++, options, () => this.scheduler?.wake())
    this.surfaces.set(surface.id, surface)
    this.surfaceByHost.set(surface.host, surface)
    const usableRoot = this.resolveBackgroundRoot(surface, options.snapshotRoot ?? null)
    if (usableRoot) {
      surface.snapshotRoot = usableRoot
      this.snapshotManager?.watch(usableRoot)
    }

    if (this.available) {
      this.measure(surface)
      this.observe(surface)
      if (!usableRoot || this.contextLost) surface.setFallback(true)
    } else {
      surface.setFallback(true)
    }

    this.emit()
    this.scheduler?.wake()
    return surface
  }

  /**
   * 动态切换表面背景根。
   * 旧根会从 SnapshotManager 注销，新根注册；没有根时进入明确的 CSS 降级状态。
   */
  setSurfaceSnapshotRoot(surface: GlassSurface, root: HTMLElement | null): void {
    const usableRoot = this.resolveBackgroundRoot(surface, root)
    if (surface.snapshotRoot === usableRoot) {
      surface.markSnapshotDirty()
      return
    }

    if (surface.snapshotRoot) this.snapshotManager?.unwatch(surface.snapshotRoot)
    surface.snapshotRoot = usableRoot

    if (usableRoot) {
      this.snapshotManager?.watch(usableRoot)
      surface.setFallback(this.contextLost || !this.available)
      surface.markSnapshotDirty()
    } else {
      // 没有背景来源时不继续采样旧纹理，直接走 CSS 降级
      surface.textureSource = null
      surface.textureDirty = false
      surface.setFallback(true)
      surface.markDirty()
    }
  }

  /** 更新表面的快照排除规则；会影响下一帧快照 */
  setSurfaceExclude(surface: GlassSurface, exclude: ((element: Element) => boolean) | null): void {
    surface.setExclude(exclude)
  }

  unregisterSurface(surface: GlassSurface): void {
    if (!this.surfaces.delete(surface.id)) return
    if (surface.snapshotRoot) this.snapshotManager?.unwatch(surface.snapshotRoot)
    this.surfaceByHost.delete(surface.host)
    this.resizeObserver?.unobserve(surface.host)
    this.intersectionObserver?.unobserve(surface.host)
    if (this.gl && surface.texture) {
      this.gl.deleteTexture(surface.texture)
    }
    surface.dispose()
    this.emit()
  }

  /** 手工更新背景纹理（测试或外部页面使用）；padding 为纹理四周留白（CSS px） */
  setSurfaceTexture(surface: GlassSurface, source: TexImageSource | null, padding = 0): void {
    surface.setTexture(source, padding)
  }

  /** 手动让所有快照失效：DPR 切换、Playground 的重绘按钮等 */
  invalidateSnapshots(): void {
    this.snapshotManager?.invalidate()
  }

  getStats(): RendererStats {
    let pendingSnapshots = 0
    for (const surface of this.surfaces.values()) {
      if (surface.visible && surface.dirty && surface.snapshotDirty) pendingSnapshots += 1
    }
    return {
      available: this.available,
      contextLost: this.contextLost,
      surfaces: this.surfaces.size,
      fps: this.fps,
      dpr: this.pixelRatio,
      snapshotRoots: this.snapshotManager?.rootCount ?? 0,
      snapshotCaptures: this.snapshotCaptures,
      snapshotFailures: this.snapshotFailures,
      pendingSnapshots,
      lastSnapshotWarning: this.lastSnapshotWarning,
    }
  }

  /** 订阅运行状态；注册时立即回调一次，返回取消函数 */
  subscribe(listener: (stats: RendererStats) => void): () => void {
    this.listeners.add(listener)
    listener(this.getStats())
    return () => {
      this.listeners.delete(listener)
    }
  }

  /** 仅用于 Playground 的故障演练：主动丢失上下文 */
  loseContextForTesting(): void {
    this.loseContextExt?.loseContext()
  }

  /** 仅用于 Playground 的故障演练：恢复上下文并重建全部 GPU 资源 */
  restoreContextForTesting(): void {
    this.loseContextExt?.restoreContext()
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true

    window.removeEventListener('resize', this.handleResize)
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored)
    document.removeEventListener('scroll', this.handleScroll, true)
    if (this.scrollEndTimer) {
      window.clearTimeout(this.scrollEndTimer)
      this.scrollEndTimer = 0
    }
    this.resizeObserver?.disconnect()
    this.intersectionObserver?.disconnect()
    this.resizeObserver = null
    this.intersectionObserver = null
    this.surfaceByHost.clear()

    this.scheduler?.dispose()
    this.scheduler = null

    this.stopAssets?.()
    this.stopAssets = null
    this.snapshotManager?.dispose()
    this.snapshotManager = null

    for (const surface of this.surfaces.values()) {
      if (this.gl && surface.texture) this.gl.deleteTexture(surface.texture)
      surface.dispose()
    }
    this.surfaces.clear()

    this.program?.dispose()
    this.quad?.dispose()
    this.program = null
    this.quad = null
    this.textures = null

    this.listeners.clear()

    // 显式释放上下文：热更新会反复创建单例，不主动释放会很快耗尽浏览器配额
    this.loseContextExt?.loseContext()
  }

  /**
   * 创建 / 重建 GL 资源。Context Lost 后旧对象全部失效，
   * 必须重新编译 program、重建几何缓冲与纹理管理器。
   */
  private setupContext(): boolean {
    const gl = this.gl
    if (!gl) return false

    try {
      this.program?.dispose()
      this.quad?.dispose()
      this.program = new ShaderProgram(
        gl,
        vertexSource,
        composeShader(fragmentSource),
        'liquid-glass',
      )
      this.quad = new QuadGeometry(gl)
      this.textures = new TextureManager(gl)
      this.available = true

      for (const surface of this.surfaces.values()) {
        surface.texture = null
        surface.textureDirty = surface.textureSource !== null
        // 没有背景根的表面仍然保持 CSS 降级，不能因为 GL 恢复就画出无背景玻璃
        surface.setFallback(!surface.snapshotRoot)
      }
      return true
    } catch (error) {
      // 着色器编译或链接失败：明确降级，而不是留下一个画不出东西的渲染器
      console.error('[liquid-glass] GLSL 初始化失败，已切换到 CSS 降级：', error)
      this.program = null
      this.quad = null
      this.textures = null
      this.available = false
      for (const surface of this.surfaces.values()) {
        surface.setFallback(true)
      }
      return false
    }
  }

  /** 用布局尺寸而不是 getBoundingClientRect：缩放动画不应改变玻璃的几何尺寸 */
  private measure(surface: GlassSurface): void {
    const width = Math.max(0, surface.host.clientWidth)
    const height = Math.max(0, surface.host.clientHeight)
    const pixelWidth = Math.max(1, Math.round(width * this.pixelRatio))
    const pixelHeight = Math.max(1, Math.round(height * this.pixelRatio))

    if (
      surface.width === width &&
      surface.height === height &&
      surface.pixelWidth === pixelWidth &&
      surface.pixelHeight === pixelHeight
    ) {
      return
    }

    surface.width = width
    surface.height = height
    surface.pixelWidth = pixelWidth
    surface.pixelHeight = pixelHeight
    surface.canvas.width = pixelWidth
    surface.canvas.height = pixelHeight
    surface.dirty = true
    // 尺寸变化意味着玻璃覆盖的背景区域变了；表面自身不在 snapshotRoot 内，
    // MutationObserver 看不到它，必须在这里主动让快照失效
    surface.markSnapshotDirty()
    this.scheduler?.wake()
  }

  private observe(surface: GlassSurface): void {
    this.resizeObserver?.observe(surface.host)
    this.intersectionObserver?.observe(surface.host)
  }

  /** 背景根必须有明确边界，禁止 body / 自身宿主 / 非 HTMLElement */
  private resolveBackgroundRoot(surface: GlassSurface, root: HTMLElement | null): HTMLElement | null {
    if (!root) return null
    if (!(root instanceof HTMLElement)) return null
    if (root === document.body || root === document.documentElement || root === surface.host) {
      this.warnSnapshot('背景根不能是 body、documentElement 或玻璃表面自身')
      return null
    }
    return root
  }

  private handleSurfaceResize = (entries: ResizeObserverEntry[]): void => {
    for (const entry of entries) {
      const surface = this.surfaceByHost.get(entry.target as HTMLElement)
      if (!surface) continue
      // measure 内部会判断尺寸是否真的变化，并唤醒调度器
      this.measure(surface)
    }
  }

  private handleSurfaceIntersection = (entries: IntersectionObserverEntry[]): void => {
    for (const entry of entries) {
      const surface = this.surfaceByHost.get(entry.target as HTMLElement)
      if (!surface) continue
      const wasVisible = surface.visible
      surface.visible = entry.isIntersecting
      if (wasVisible || !surface.visible) continue
      // 重新进入视口时背景可能已经变化，必须重拍而不是只复用旧纹理
      surface.markSnapshotDirty()
      surface.markDirty()
    }
  }

  private renderFrame(_dt: number): boolean {
    const gl = this.gl
    if (this.contextLost || !gl || !this.program) return false

    for (const surface of this.surfaces.values()) {
      if (!surface.dirty || !surface.visible) continue
      if (surface.fallback) {
        surface.dirty = false
        continue
      }
      if (surface.width < 1 || surface.height < 1) {
        surface.dirty = false
        continue
      }
      this.drawSurface(surface)
      surface.dirty = false
    }

    // 还有可见的脏表面才继续排帧；否则调度器停下
    for (const surface of this.surfaces.values()) {
      if (surface.dirty && surface.visible) return true
    }
    return false
  }

  private warnSnapshot = (message: string): void => {
    this.lastSnapshotWarning = message
    if (this.snapshotWarnings.has(message)) return
    this.snapshotWarnings.add(message)
    console.warn(`[liquid-glass snapshot] ${message}`)
  }

  private drawSurface(surface: GlassSurface): void {
    const gl = this.gl
    const program = this.program
    const quad = this.quad
    const textures = this.textures
    const ctx = surface.ctx
    if (!gl || !program || !quad || !textures || !ctx) return

    const width = surface.pixelWidth
    const height = surface.pixelHeight
    if (width < 1 || height < 1) return

    this.ensureTarget(width, height)

    // DOM 快照：只有标脏时才重新栅格化，滚动/结构变化由 SnapshotManager 触发
    if (surface.snapshotRoot && surface.snapshotDirty) {
      surface.snapshotDirty = false
      const snapshotDpr = this.scrolling ? 1 : this.pixelRatio
      try {
        const hostRect = surface.host.getBoundingClientRect()
        const snapshot = captureDomSnapshot({
          root: surface.snapshotRoot,
          rect: {
            left: hostRect.left,
            top: hostRect.top,
            width: surface.width,
            height: surface.height,
          },
          padding: Math.max(0, surface.texturePadding),
          dpr: snapshotDpr,
          onWarning: this.warnSnapshot,
          target: surface.snapshotCanvas ?? undefined,
          // 组件自身宿主与所有玻璃 Canvas 不能进入它自己的背景纹理
          ignore: (element) =>
            element === surface.host ||
            (element instanceof HTMLElement && element.hasAttribute('data-glass-surface')) ||
            (surface.exclude?.(element) ?? false),
        })
        surface.snapshotCanvas = snapshot
        surface.textureSource = snapshot
        surface.textureDirty = true
        this.snapshotCaptures += 1
        this.emit()
      } catch (error) {
        // 快照失败（例如画布被跨域图片污染）不能拖垮整个渲染循环
        this.snapshotFailures += 1
        this.warnSnapshot(`DOM 快照失败：${String(error)}`)
        this.emit()
      }
    }

    if (!surface.texture) {
      surface.texture = textures.create()
    }
    if (surface.textureDirty && surface.textureSource && surface.texture) {
      try {
        // 只有真正需要模糊的材质才生成 mipmap；Clear / Tinted 的每帧上传可以省掉
        textures.upload(surface.texture, surface.textureSource, surface.blur > 0.4)
      } catch (error) {
        this.warnSnapshot(`纹理上传失败：${String(error)}`)
        surface.textureSource = null
      }
    }
    surface.textureDirty = false

    // 把本表面的绘制区域放到画布顶部：WebGL 原点在左下，因此 viewport 的 y
    // 需要从顶部往下偏移 (targetHeight - height)，这样 drawImage 取左上角区域才对齐
    const offsetY = this.targetHeight - height
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, offsetY, width, height)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(0, offsetY, width, height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.disable(gl.BLEND)

    program.use()

    // 主体缺省填满画布，留出半像素避免边缘线被画布边界裁掉
    const body =
      surface.body ?? {
        x: 0,
        y: 0,
        halfWidth: Math.max(1, surface.width * 0.5 - 0.5),
        halfHeight: Math.max(1, surface.height * 0.5 - 0.5),
      }

    // 折射带宽度按控件高度换算：小按钮的棱边必须更窄，否则比例失真
    const bevel = Math.min(28, Math.max(5, surface.height * 0.16))

    // 纹理坐标映射：表面 uv 对应到「带留白纹理」中的实际位置
    const pad = Math.max(0, surface.texturePadding)
    const texWidth = Math.max(1, surface.width + pad * 2)
    const texHeight = Math.max(1, surface.height + pad * 2)
    const texScaleX = surface.width / texWidth
    const texScaleY = surface.height / texHeight
    const texOffsetX = pad / texWidth
    const texOffsetY = pad / texHeight

    // 磨砂半径换算成 mipmap 级别：级别 n 的纹素尺寸约为 2^n 像素。
    // 滚动期快照降到 1x 时纹素会覆盖更多输出像素，lod 必须按快照 DPR 计算，否则磨砂会变重。
    const snapshotDpr = surface.snapshotRoot && this.scrolling ? 1 : this.pixelRatio
    const blurPixels = surface.blur * snapshotDpr
    const blurLod = surface.blur > 0.4 ? Math.min(5, Math.log2(Math.max(2, blurPixels))) : 0

    const droplet = surface.droplet ?? { x: 0, y: 0, radius: 0, softness: 0 }

    program.uniform2f('uSize', surface.width, surface.height)
    program.uniform4f('uBody', body.x, body.y, body.halfWidth, body.halfHeight)
    program.uniform1f('uRadius', surface.radius)
    program.uniform1f('uBevel', bevel)
    program.uniform1f('uRefraction', surface.refraction)
    program.uniform1f('uBlurLod', blurLod)
    program.uniform3f('uTint', surface.tint[0], surface.tint[1], surface.tint[2])
    program.uniform1f('uTintAlpha', surface.tintAlpha)
    program.uniform1f('uFrost', surface.frost)
    program.uniform1f('uFresnel', surface.fresnelIntensity)
    program.uniform1f('uFresnelPower', surface.fresnelPower)
    program.uniform1f('uSpecular', surface.specularIntensity)
    program.uniform1f('uRim', surface.rimIntensity)
    program.uniform1f('uBorderAlpha', surface.borderAlpha)
    program.uniform1f('uBorderWidth', surface.borderWidth)
    program.uniform3f('uPointer', surface.pointer.x, surface.pointer.y, surface.pointer.active)
    program.uniform4f('uDroplet', droplet.x, droplet.y, droplet.radius, droplet.softness)
    program.uniform4f('uTexTransform', texScaleX, texScaleY, texOffsetX, texOffsetY)

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, surface.texture)
    program.uniform1i('uBackdrop', 0)

    quad.draw()
    gl.disable(gl.SCISSOR_TEST)

    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(this.canvas, 0, 0, width, height, 0, 0, width, height)
  }

  /** 离屏画布按需增长到当前最大表面；不随窗口缩小而收缩，避免频繁重建缓冲 */
  private ensureTarget(width: number, height: number): void {
    if (this.targetWidth >= width && this.targetHeight >= height && this.targetWidth > 0) return

    const nextWidth = Math.min(MAX_TARGET_SIZE, Math.max(this.targetWidth, width, 1))
    const nextHeight = Math.min(MAX_TARGET_SIZE, Math.max(this.targetHeight, height, 1))

    this.canvas.width = nextWidth
    this.canvas.height = nextHeight
    this.targetWidth = nextWidth
    this.targetHeight = nextHeight
  }

  private emit(): void {
    const stats = this.getStats()
    for (const listener of this.listeners) {
      listener(stats)
    }
  }

  private handleResize = (): void => {
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_DPR)
    for (const surface of this.surfaces.values()) {
      this.measure(surface)
    }
    this.emit()
  }

  private handleScroll = (): void => {
    this.scrolling = true
    if (this.scrollEndTimer) window.clearTimeout(this.scrollEndTimer)
    this.scrollEndTimer = window.setTimeout(() => {
      this.scrollEndTimer = 0
      if (this.disposed) return
      this.scrolling = false
      // 低分辨率快照只服务于滚动过程；停止后补拍完整 DPR
      for (const surface of this.surfaces.values()) {
        if (surface.visible) surface.markSnapshotDirty()
      }
    }, SCROLL_SETTLE_MS)
  }

  private handleContextLost = (event: Event): void => {
    // 必须阻止默认行为，否则浏览器不会尝试恢复上下文
    event.preventDefault()
    if (this.disposed) return

    this.contextLost = true
    this.scheduler?.stop()

    // 旧 GL 对象的句柄已失效，直接丢弃引用
    this.program = null
    this.quad = null
    this.textures = null

    for (const surface of this.surfaces.values()) {
      surface.texture = null
      surface.textureDirty = surface.textureSource !== null
      surface.setFallback(true)
    }
    this.emit()
  }

  private handleContextRestored = (): void => {
    if (this.disposed) return

    this.contextLost = false
    // setupContext 会重建 GL 资源，并把所有表面标记为待重新上传纹理
    const restored = this.setupContext()

    if (restored) {
      for (const surface of this.surfaces.values()) {
        surface.markDirty()
      }
      this.scheduler?.wake()
    }
    this.emit()
  }
}
