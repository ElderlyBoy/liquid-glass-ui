// ── 快照用的 CSS 解析与几何工具 ─────────────────────────────
// 这里刻意只实现「能被 Canvas2D 忠实重绘」的子集：
// 纯色、线性/径向渐变、背景图片、圆角、边框、文本与替换元素。
// 复杂的 filter / mask / 混合模式不会进入这条路径。

export interface SnapshotRect {
  left: number
  top: number
  width: number
  height: number
}

export type CornerRadii = [number, number, number, number]

export function toRect(rect: DOMRect): SnapshotRect {
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
}

/** 把 "12px" / "50%" 换算成 CSS px；百分比基准由调用方给出 */
export function parseCssLength(value: string, base: number, fallback = 0): number {
  const numeric = Number.parseFloat(value)
  if (!Number.isFinite(numeric)) return fallback
  return value.trim().endsWith('%') ? (numeric / 100) * base : numeric
}

export function borderRadii(style: CSSStyleDeclaration, rect: SnapshotRect): CornerRadii {
  const basis = Math.min(rect.width, rect.height)
  return [
    parseCssLength(style.borderTopLeftRadius, basis),
    parseCssLength(style.borderTopRightRadius, basis),
    parseCssLength(style.borderBottomRightRadius, basis),
    parseCssLength(style.borderBottomLeftRadius, basis),
  ]
}

/** 手动绘制圆角矩形：不依赖 ctx.roundRect，避免旧版浏览器差异 */
export function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  rect: SnapshotRect,
  radii: CornerRadii,
): void {
  const [tl, tr, br, bl] = radii
  const right = rect.left + rect.width
  const bottom = rect.top + rect.height
  ctx.beginPath()
  ctx.moveTo(rect.left + tl, rect.top)
  ctx.lineTo(right - tr, rect.top)
  ctx.quadraticCurveTo(right, rect.top, right, rect.top + tr)
  ctx.lineTo(right, bottom - br)
  ctx.quadraticCurveTo(right, bottom, right - br, bottom)
  ctx.lineTo(rect.left + bl, bottom)
  ctx.quadraticCurveTo(rect.left, bottom, rect.left, bottom - bl)
  ctx.lineTo(rect.left, rect.top + tl)
  ctx.quadraticCurveTo(rect.left, rect.top, rect.left + tl, rect.top)
  ctx.closePath()
}

/** 顶层逗号分割：忽略括号内的逗号（rgba、渐变嵌套都会出现） */
export function splitTopLevel(input: string, separator = ','): string[] {
  const parts: string[] = []
  let depth = 0
  let quote = ''
  let start = 0
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index]
    if (quote) {
      if (char === quote && input[index - 1] !== '\\') quote = ''
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      continue
    }
    if (char === '(') depth += 1
    else if (char === ')') depth = Math.max(0, depth - 1)
    else if (char === separator && depth === 0) {
      parts.push(input.slice(start, index).trim())
      start = index + 1
    }
  }
  parts.push(input.slice(start).trim())
  return parts.filter((part) => part.length > 0)
}

/**
 * 判断 transform 是否可以按「视口矩形」直接重绘。
 * translate 只会移动位置，getBoundingClientRect 已经包含它；
 * rotate / scale / skew 会让子元素的轴与画布不一致，这里直接跳过并告警。
 */
export function isDrawableTransform(transform: string): boolean {
  if (!transform || transform === 'none') return true
  const match = /^matrix\(([^)]+)\)$/.exec(transform.trim())
  if (!match) return false
  const values = match[1].split(',').map((value) => Number.parseFloat(value))
  if (values.length !== 6) return false
  return (
    Math.abs(values[0] - 1) < 0.001 &&
    Math.abs(values[1]) < 0.001 &&
    Math.abs(values[2]) < 0.001 &&
    Math.abs(values[3] - 1) < 0.001
  )
}

/** 文本节点的 text-transform：布局宽度可能与原文字不同，先按渲染效果绘制 */
export function applyTextTransform(text: string, transform: string): string {
  switch (transform) {
    case 'uppercase':
      return text.toUpperCase()
    case 'lowercase':
      return text.toLowerCase()
    case 'capitalize':
      return text.replace(/\b\w/g, (char) => char.toUpperCase())
    default:
      return text
  }
}

/* ── 渐变解析 ─────────────────────────────────────────────── */

export interface GradientStop {
  color: string
  /** 0..1；未给出时由调用方均分 */
  position?: number
}

export interface LinearGradientLayer {
  kind: 'linear'
  /** 原始方向描述，例如 135deg、to bottom right；缺省为 to bottom */
  direction: string
  stops: GradientStop[]
}

export interface RadialGradientLayer {
  kind: 'radial'
  /** 形状 / 尺寸 / 位置描述，例如 circle at 20% 20% */
  geometry: string
  stops: GradientStop[]
}

export type GradientLayer = LinearGradientLayer | RadialGradientLayer

function parseStops(parts: string[]): GradientStop[] {
  const stops = parts.map<GradientStop>((part) => {
    const positionMatch = /\s+([-+]?\d*\.?\d+)(%|px)?$/.exec(part)
    if (!positionMatch) return { color: part.trim() }
    const color = part.slice(0, positionMatch.index).trim()
    const value = Number.parseFloat(positionMatch[1])
    // 百分比直接成为 0..1；px 需要渐变长度，暂不解析（由 resolveStopPositions 均分）
    return { color, position: positionMatch[2] === '%' ? value / 100 : undefined }
  })
  if (stops.length === 0) return []
  // 至少两个颜色停靠点，否则 createLinearGradient 无法成渐变
  if (stops.length === 1) stops.push({ ...stops[0] })
  return stops
}

export function parseGradientLayer(layer: string): GradientLayer | null {
  const match = /^(linear|radial)-gradient\(([\s\S]*)\)$/.exec(layer.trim())
  if (!match) return null
  const parts = splitTopLevel(match[2])
  if (parts.length === 0) return null

  if (match[1] === 'linear') {
    const first = parts[0]
    const isDirection =
      /^(to\s|[-+]?\d*\.?\d+(deg|turn|rad|grad)$)/.test(first.trim()) ||
      /^(in\s)/.test(first.trim())
    const direction = isDirection ? parts[0] : 'to bottom'
    return { kind: 'linear', direction, stops: parseStops(isDirection ? parts.slice(1) : parts) }
  }

  const first = parts[0]
  const isGeometry =
    /^(circle|ellipse|closest-|farthest-|at\s)/.test(first.trim()) ||
    /\sat\s/.test(first) ||
    /^[-+]?\d*\.?\d+(px|%|em|rem)\s+[-+]?\d*\.?\d+(px|%|em|rem)/.test(first.trim())
  return {
    kind: 'radial',
    geometry: isGeometry ? parts[0] : 'farthest-corner at 50% 50%',
    stops: parseStops(isGeometry ? parts.slice(1) : parts),
  }
}

/** 解析 background-image（支持多层，顺序与 CSS 相同：先列出的在上） */
export function parseBackgroundLayers(value: string): Array<GradientLayer | { kind: 'url'; url: string }> {
  if (!value || value === 'none') return []
  const layers: Array<GradientLayer | { kind: 'url'; url: string }> = []
  for (const part of splitTopLevel(value)) {
    const gradient = parseGradientLayer(part)
    if (gradient) {
      layers.push(gradient)
      continue
    }
    const urlMatch = /^url\((['"]?)(.*?)\1\)/.exec(part)
    if (urlMatch) layers.push({ kind: 'url', url: urlMatch[2] })
  }
  return layers
}

function angleOf(direction: string): number {
  const trimmed = direction.trim()
  if (trimmed.startsWith('to ')) {
    const words = trimmed.slice(3).trim().split(/\s+/)
    const horizontal = words.includes('right') ? 1 : words.includes('left') ? -1 : 0
    const vertical = words.includes('bottom') ? 1 : words.includes('top') ? -1 : 0
    if (horizontal === 1 && vertical === 0) return 90
    if (horizontal === -1 && vertical === 0) return 270
    if (horizontal === 0 && vertical === 1) return 180
    if (horizontal === 0 && vertical === -1) return 0
    if (horizontal === 1 && vertical === 1) return 135
    if (horizontal === -1 && vertical === 1) return 225
    if (horizontal === 1 && vertical === -1) return 45
    if (horizontal === -1 && vertical === -1) return 315
    return 180
  }
  const match = /^([-+]?\d*\.?\d+)(deg|turn|rad|grad)?$/.exec(trimmed)
  if (!match) return 180
  const value = Number.parseFloat(match[1])
  switch (match[2]) {
    case 'turn':
      return value * 360
    case 'rad':
      return (value * 180) / Math.PI
    case 'grad':
      return value * 0.9
    default:
      return value
  }
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

function resolveStopPositions(stops: GradientStop[]): GradientStop[] {
  if (stops.length <= 1) return stops
  const resolved = stops.map((stop) => ({ ...stop }))
  if (resolved[0].position === undefined) resolved[0].position = 0
  if (resolved[resolved.length - 1].position === undefined) resolved[resolved.length - 1].position = 1
  for (let index = 0; index < resolved.length; index += 1) {
    if (resolved[index].position !== undefined) continue
    let previous = index - 1
    while (previous >= 0 && resolved[previous].position === undefined) previous -= 1
    let next = index + 1
    while (next < resolved.length && resolved[next].position === undefined) next += 1
    const start = previous >= 0 ? (resolved[previous].position ?? 0) : 0
    const end = next < resolved.length ? (resolved[next].position ?? 1) : 1
    resolved[index].position = start + ((end - start) * (index - previous)) / (next - previous)
  }
  return resolved
}

function paintLinear(
  ctx: CanvasRenderingContext2D,
  rect: SnapshotRect,
  layer: LinearGradientLayer,
): void {
  const angle = (angleOf(layer.direction) * Math.PI) / 180
  const dirX = Math.sin(angle)
  const dirY = -Math.cos(angle)
  const length = Math.abs(rect.width * dirX) + Math.abs(rect.height * dirY)
  const centerX = rect.left + rect.width / 2
  const centerY = rect.top + rect.height / 2
  const gradient = ctx.createLinearGradient(
    centerX - (dirX * length) / 2,
    centerY - (dirY * length) / 2,
    centerX + (dirX * length) / 2,
    centerY + (dirY * length) / 2,
  )
  for (const stop of resolveStopPositions(layer.stops)) {
    gradient.addColorStop(clamp01(stop.position ?? 0), stop.color)
  }
  ctx.fillStyle = gradient
  ctx.fillRect(rect.left, rect.top, rect.width, rect.height)
}

function paintRadial(
  ctx: CanvasRenderingContext2D,
  rect: SnapshotRect,
  layer: RadialGradientLayer,
): void {
  const geometry = layer.geometry
  const centerMatch = /at\s+([^\s,]+)\s+([^\s,]+)/.exec(geometry)
  const centerX = centerMatch ? parseCssLength(centerMatch[1], rect.width, rect.width / 2) : rect.width / 2
  const centerY = centerMatch ? parseCssLength(centerMatch[2], rect.height, rect.height / 2) : rect.height / 2
  const x = rect.left + centerX
  const y = rect.top + centerY

  let radius: number
  const explicit = /([-+]?\d*\.?\d+)px/.exec(geometry)
  if (explicit) {
    radius = Number.parseFloat(explicit[1])
  } else if (geometry.includes('closest-side')) {
    radius = Math.min(
      Math.min(centerX, rect.width - centerX),
      Math.min(centerY, rect.height - centerY),
    )
  } else if (geometry.includes('farthest-side')) {
    radius = Math.max(centerX, rect.width - centerX, centerY, rect.height - centerY)
  } else {
    radius = Math.max(
      Math.hypot(centerX, centerY),
      Math.hypot(rect.width - centerX, centerY),
      Math.hypot(centerX, rect.height - centerY),
      Math.hypot(rect.width - centerX, rect.height - centerY),
    )
  }
  radius = Math.max(radius, 1)

  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
  for (const stop of resolveStopPositions(layer.stops)) {
    gradient.addColorStop(clamp01(stop.position ?? 0), stop.color)
  }
  ctx.fillStyle = gradient
  ctx.fillRect(rect.left, rect.top, rect.width, rect.height)
}

export function paintGradient(
  ctx: CanvasRenderingContext2D,
  rect: SnapshotRect,
  layer: GradientLayer,
): void {
  if (layer.kind === 'linear') paintLinear(ctx, rect, layer)
  else paintRadial(ctx, rect, layer)
}

/** 按 object-fit 语义计算图片的绘制区域 */
export function fitRect(
  rect: SnapshotRect,
  imageWidth: number,
  imageHeight: number,
  fit: string,
): SnapshotRect | null {
  if (imageWidth <= 0 || imageHeight <= 0) return null
  if (fit === 'fill' || fit === '') return { ...rect }

  const scale =
    fit === 'cover'
      ? Math.max(rect.width / imageWidth, rect.height / imageHeight)
      : Math.min(rect.width / imageWidth, rect.height / imageHeight)

  const width = imageWidth * scale
  const height = imageHeight * scale
  return {
    left: rect.left + (rect.width - width) / 2,
    top: rect.top + (rect.height - height) / 2,
    width,
    height,
  }
}
