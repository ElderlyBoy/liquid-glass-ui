import { applyTextTransform } from './css'

/** 判断是否需要逐字符定位：多行断词或 letter-spacing 都会让整词 fillText 失真 */
function needsCharacterLayout(
  rects: DOMRectList,
  style: CSSStyleDeclaration,
): boolean {
  if (rects.length > 1) return true
  const spacing = style.letterSpacing
  return spacing !== 'normal' && Number.parseFloat(spacing) !== 0
}

function drawAtRect(
  ctx: CanvasRenderingContext2D,
  text: string,
  rect: DOMRect,
): void {
  if (rect.width < 0.5 || rect.height < 0.5) return
  ctx.fillText(text, rect.left, (rect.top + rect.bottom) / 2)
}

/**
 * 绘制文本节点。
 *
 * Canvas 没有浏览器排版能力，这里利用 Range 拿到每个词（或每个汉字）在
 * 屏幕上的实际矩形，再按 computed style 逐个绘制。这样换行、居中、右对齐
 * 都由浏览器完成，快照只负责把字形放到正确位置。
 *
 * 一个词被断行时会返回多个矩形：此时按字符拆分 Range，逐字符落到各自矩形，
 * 避免把同一段文字重复画到所有行。letter-spacing 非 0 时也走逐字符路径。
 */
export function drawTextNode(
  node: Text,
  ctx: CanvasRenderingContext2D,
  style: CSSStyleDeclaration,
  alpha: number,
): void {
  const raw = node.data
  if (!raw || !raw.trim()) return
  if (style.visibility !== 'visible') return

  const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  const color = style.color
  if (color === 'rgba(0, 0, 0, 0)' || color === 'transparent') return

  ctx.save()
  ctx.globalAlpha = alpha
  ctx.font = font
  ctx.fillStyle = color
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'

  const hasCjk = /[\u3400-\u9fff]/.test(raw)
  const pattern = hasCjk ? /\S/g : /\S+/g
  let match: RegExpExecArray | null

  while ((match = pattern.exec(raw)) !== null) {
    const token = match[0]
    const start = match.index
    const range = document.createRange()
    range.setStart(node, start)
    range.setEnd(node, start + token.length)
    const rects = range.getClientRects()
    range.detach()
    if (rects.length === 0) continue

    if (!needsCharacterLayout(rects, style)) {
      const rect = rects[0]
      if (!rect) continue
      drawAtRect(ctx, applyTextTransform(token, style.textTransform), rect)
      continue
    }

    // 按 Unicode 码点拆分，保证 emoji / 代理对不会被截断
    let offset = 0
    for (const char of Array.from(token)) {
      const charRange = document.createRange()
      charRange.setStart(node, start + offset)
      charRange.setEnd(node, start + offset + char.length)
      const charRects = charRange.getClientRects()
      charRange.detach()
      offset += char.length

      const rect = charRects[0]
      if (!rect) continue
      const transformed =
        style.textTransform === 'capitalize' && offset === char.length
          ? char.toUpperCase()
          : applyTextTransform(char, style.textTransform)
      drawAtRect(ctx, transformed, rect)
    }
  }

  ctx.restore()
}
