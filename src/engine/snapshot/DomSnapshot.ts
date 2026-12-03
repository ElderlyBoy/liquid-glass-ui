import {
  borderRadii,
  fitRect,
  isDrawableTransform,
  paintGradient,
  parseBackgroundLayers,
  parseCssLength,
  roundedRectPath,
  toRect,
  type SnapshotRect,
} from './css'
import { elementImage, imageForUrl, svgImageFor } from './assets'
import { drawTextNode } from './text'

/**
 * DOM → Canvas2D 快照。
 *
 * 只在表面外扩 padding 的区域内绘制，坐标全部来自 getBoundingClientRect
 * （视口坐标），因此页面滚动后重新快照自然得到正确结果。
 * 这是一个「忠实但不完整」的栅格化器：支持列表写在 README，
 * 遇到不支持的特性会跳过并告警，而不是画出错误的结果。
 */

export interface SnapshotOptions {
  root: Element
  /** 表面自身的视口矩形（不含 padding） */
  rect: SnapshotRect
  /** 四周留白，CSS px；给折射采样用 */
  padding: number
  dpr: number
  onWarning?: (message: string) => void
  /** 复用画布，避免每次快照都分配新 Canvas */
  target?: HTMLCanvasElement
  /** 排除规则：返回 true 的元素及其子树不进入快照 */
  ignore?: (element: Element) => boolean
}

const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEMPLATE',
  'IFRAME',
  'VIDEO',
  'AUDIO',
  'OBJECT',
  'EMBED',
  'HEAD',
  'META',
  'LINK',
])

const SKIP_TAGS_WARNED = new Set(['VIDEO', 'IFRAME'])
const canvasReadable = new WeakMap<HTMLCanvasElement, boolean>()

function createWarner(callback?: (message: string) => void) {
  const seen = new Set<string>()
  return (message: string) => {
    if (seen.has(message)) return
    seen.add(message)
    callback?.(message)
  }
}

/** 画布源如果被跨域内容污染，继续 drawImage 会污染整张快照，先做 1x1 探测 */
function canvasIsReadable(canvas: HTMLCanvasElement): boolean {
  const cached = canvasReadable.get(canvas)
  if (cached !== undefined) return cached
  let result = false
  try {
    const probe = document.createElement('canvas')
    probe.width = 1
    probe.height = 1
    const ctx = probe.getContext('2d')
    if (ctx) {
      ctx.drawImage(canvas, 0, 0, 1, 1)
      ctx.getImageData(0, 0, 1, 1)
      result = true
    }
  } catch {
    result = false
  }
  canvasReadable.set(canvas, result)
  return result
}

function clipToRadius(
  ctx: CanvasRenderingContext2D,
  rect: SnapshotRect,
  radii: [number, number, number, number],
): void {
  roundedRectPath(ctx, rect, radii)
  ctx.clip()
}

function paintBackground(
  ctx: CanvasRenderingContext2D,
  style: CSSStyleDeclaration,
  rect: SnapshotRect,
  radii: [number, number, number, number],
  warn: (message: string) => void,
): void {
  const color = style.backgroundColor
  const hasColor = color !== 'rgba(0, 0, 0, 0)' && color !== 'transparent'
  const layers = parseBackgroundLayers(style.backgroundImage)

  if (!hasColor && layers.length === 0) return

  ctx.save()
  clipToRadius(ctx, rect, radii)

  if (hasColor) {
    ctx.fillStyle = color
    ctx.fillRect(rect.left, rect.top, rect.width, rect.height)
  }

  // CSS 中先声明的背景层在上，绘制顺序要反过来
  for (let index = layers.length - 1; index >= 0; index -= 1) {
    const layer = layers[index]
    if (layer.kind === 'url') {
      const image = imageForUrl(layer.url)
      if (!image) continue
      const fit = fitRect(rect, image.naturalWidth, image.naturalHeight, 'cover')
      if (fit) ctx.drawImage(image, fit.left, fit.top, fit.width, fit.height)
    } else {
      paintGradient(ctx, rect, layer)
    }
  }

  ctx.restore()

  if (style.backgroundImage.includes('conic-gradient')) {
    warn('background-image: conic-gradient 不支持')
  }
}

function paintBorder(
  ctx: CanvasRenderingContext2D,
  style: CSSStyleDeclaration,
  rect: SnapshotRect,
  radii: [number, number, number, number],
  warn: (message: string) => void,
): void {
  const widths = [
    parseCssLength(style.borderTopWidth, rect.height),
    parseCssLength(style.borderRightWidth, rect.width),
    parseCssLength(style.borderBottomWidth, rect.height),
    parseCssLength(style.borderLeftWidth, rect.width),
  ]
  const width = Math.max(...widths)
  if (width <= 0.01) return

  if (Math.max(...widths) - Math.min(...widths) > 0.5) {
    warn('不等宽边框按最大宽度近似绘制')
  }

  const color = style.borderTopColor
  if (color === 'rgba(0, 0, 0, 0)' || color === 'transparent') return

  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = width
  const inset = width / 2
  const inner: SnapshotRect = {
    left: rect.left + inset,
    top: rect.top + inset,
    width: Math.max(0, rect.width - width),
    height: Math.max(0, rect.height - width),
  }
  const innerRadii = radii.map((radius) => Math.max(0, radius - inset)) as [
    number,
    number,
    number,
    number,
  ]
  roundedRectPath(ctx, inner, innerRadii)
  ctx.stroke()
  ctx.restore()
}

function paintReplaced(
  element: Element,
  ctx: CanvasRenderingContext2D,
  rect: SnapshotRect,
  radii: [number, number, number, number],
  alpha: number,
  objectFit: string,
): boolean {
  if (element instanceof HTMLImageElement) {
    const image = elementImage(element)
    if (!image) return true
    const fit = fitRect(rect, image.naturalWidth, image.naturalHeight, objectFit) ?? rect
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.imageSmoothingQuality = 'high'
    clipToRadius(ctx, rect, radii)
    ctx.drawImage(image, fit.left, fit.top, fit.width, fit.height)
    ctx.restore()
    return true
  }

  if (element instanceof HTMLCanvasElement) {
    if (element.width <= 0 || element.height <= 0 || !canvasIsReadable(element)) return true
    ctx.save()
    ctx.globalAlpha = alpha
    clipToRadius(ctx, rect, radii)
    ctx.drawImage(element, rect.left, rect.top, rect.width, rect.height)
    ctx.restore()
    return true
  }

  if (element instanceof SVGSVGElement) {
    const image = svgImageFor(element)
    if (!image) return true
    const fit =
      fitRect(rect, image.naturalWidth || rect.width, image.naturalHeight || rect.height, 'contain') ??
      rect
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, fit.left, fit.top, fit.width, fit.height)
    ctx.restore()
    return true
  }

  return false
}

function paintElement(
  element: Element,
  ctx: CanvasRenderingContext2D,
  parentAlpha: number,
  warn: (message: string) => void,
  ignore?: (element: Element) => boolean,
): void {
  // data-glass-ignore 覆盖整个子树；玻璃组件宿主与呈现 Canvas 默认带此标记
  if (element.hasAttribute('data-glass-ignore')) return
  // 引擎/组件自己的呈现 Canvas 不能重新采回背景纹理，避免递归反馈
  if (element instanceof HTMLCanvasElement && element.hasAttribute('data-glass-surface')) return
  if (ignore?.(element)) return

  if (SKIP_TAGS.has(element.tagName)) {
    if (SKIP_TAGS_WARNED.has(element.tagName)) warn(`<${element.tagName.toLowerCase()}> 不参与快照`)
    return
  }
  if (element instanceof SVGElement && !(element instanceof SVGSVGElement)) {
    // 内联 SVG 的子节点由根 <svg> 序列化后整体绘制
    return
  }

  const style = getComputedStyle(element)
  if (style.display === 'none') return
  if (style.visibility !== 'visible') return

  const alpha = parentAlpha * Number.parseFloat(style.opacity || '1')
  if (!Number.isFinite(alpha) || alpha <= 0.001) return

  if (style.display === 'contents') {
    paintChildren(element, ctx, alpha, warn, style, ignore)
    return
  }

  const rawRect = element.getBoundingClientRect()
  const rect = toRect(rawRect)
  if (rect.width < 0.5 || rect.height < 0.5) return

  if (!isDrawableTransform(style.transform)) {
    warn(`transform 含旋转/缩放，跳过 <${element.tagName.toLowerCase()}>`)
    return
  }
  if (style.filter !== 'none') warn('filter 被忽略')
  if (style.mixBlendMode !== 'normal') warn('mix-blend-mode 被忽略')
  if (style.boxShadow !== 'none') warn('box-shadow 被忽略')

  const radii = borderRadii(style, rect)

  ctx.save()
  ctx.globalAlpha = alpha
  paintBackground(ctx, style, rect, radii, warn)
  paintBorder(ctx, style, rect, radii, warn)

  if (paintReplaced(element, ctx, rect, radii, alpha, style.objectFit || 'fill')) {
    ctx.restore()
    return
  }

  const clipped = style.overflowX !== 'visible' || style.overflowY !== 'visible'

  if (clipped && element !== element.ownerDocument.documentElement) {
    ctx.save()
    clipToRadius(ctx, rect, radii)
    paintChildren(element, ctx, alpha, warn, style, ignore)
    ctx.restore()
  } else {
    paintChildren(element, ctx, alpha, warn, style, ignore)
  }

  ctx.restore()
}

function paintChildren(
  element: Element,
  ctx: CanvasRenderingContext2D,
  alpha: number,
  warn: (message: string) => void,
  style: CSSStyleDeclaration,
  ignore?: (element: Element) => boolean,
): void {
  for (const child of element.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      drawTextNode(child as Text, ctx, style, alpha)
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      paintElement(child as Element, ctx, alpha, warn, ignore)
    }
  }
}

/**
 * 生成一张「表面 + padding」的位图。
 * 坐标系：以表面矩形左上角减去 padding 为原点，CSS px；并叠加 dpr 缩放。
 */
export function captureDomSnapshot(options: SnapshotOptions): HTMLCanvasElement {
  const dpr = Math.min(2, Math.max(1, options.dpr))
  const pad = Math.max(0, options.padding)
  const cssWidth = Math.max(1, options.rect.width + pad * 2)
  const cssHeight = Math.max(1, options.rect.height + pad * 2)
  const pixelWidth = Math.max(1, Math.round(cssWidth * dpr))
  const pixelHeight = Math.max(1, Math.round(cssHeight * dpr))

  const canvas = options.target ?? document.createElement('canvas')
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth
    canvas.height = pixelHeight
  }

  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, pixelWidth, pixelHeight)
  ctx.setTransform(
    dpr,
    0,
    0,
    dpr,
    (pad - options.rect.left) * dpr,
    (pad - options.rect.top) * dpr,
  )
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  const warn = createWarner(options.onWarning)
  paintElement(options.root, ctx, 1, warn, options.ignore)

  return canvas
}
