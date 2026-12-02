import { applyTextTransform } from './css'

/**
 * 绘制文本节点。
 *
 * Canvas 没有浏览器排版能力，这里利用 Range 拿到每个词（或每个汉字）在
 * 屏幕上的实际矩形，再按 computed style 逐个绘制。这样换行、居中、右对齐
 * 都由浏览器完成，快照只负责把字形放到正确位置。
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
    const start = match.index
    const end = start + match[0].length
    const range = document.createRange()
    range.setStart(node, start)
    range.setEnd(node, end)
    const rects = range.getClientRects()
    range.detach()
    if (rects.length === 0) continue

    // 一个词被断行时会返回多个矩形；取第一段足矣，剩余部分通常已在下一行
    const rect = rects[0]
    if (rect.width < 0.5 || rect.height < 0.5) continue
    const text = applyTextTransform(match[0], style.textTransform)
    ctx.fillText(text, rect.left, (rect.top + rect.bottom) / 2)
  }

  ctx.restore()
}
