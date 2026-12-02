/**
 * 快照失效管理。
 *
 * 哪些变化需要重新快照：
 * - 背景区域的结构/样式/文本变化（MutationObserver）
 * - 背景区域尺寸变化（ResizeObserver）
 * - 页面或内部容器滚动（scroll 不冒泡，用 capture 监听 document）
 * - 窗口尺寸与 DPR 变化
 *
 * 同一个根元素可能被多个表面共用，用引用计数管理观察器。
 */

interface WatchEntry {
  mutation: MutationObserver
  resize: ResizeObserver
  count: number
}

type InvalidateListener = () => void

export class SnapshotManager {
  private readonly entries = new Map<Element, WatchEntry>()
  private readonly listeners = new Set<InvalidateListener>()

  private readonly handleViewportChange = () => this.invalidate()

  constructor() {
    document.addEventListener('scroll', this.handleViewportChange, {
      capture: true,
      passive: true,
    })
    window.addEventListener('resize', this.handleViewportChange)
    window.visualViewport?.addEventListener('resize', this.handleViewportChange)
  }

  subscribe(listener: InvalidateListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  watch(root: Element): void {
    const existing = this.entries.get(root)
    if (existing) {
      existing.count += 1
      return
    }

    const mutation = new MutationObserver(() => this.invalidate())
    mutation.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    })

    const resize = new ResizeObserver(() => this.invalidate())
    resize.observe(root)

    this.entries.set(root, { mutation, resize, count: 1 })
  }

  unwatch(root: Element): void {
    const entry = this.entries.get(root)
    if (!entry) return
    entry.count -= 1
    if (entry.count > 0) return
    entry.mutation.disconnect()
    entry.resize.disconnect()
    this.entries.delete(root)
  }

  /** 手动失效：资源加载完成、按钮强制重绘、DPR 变化等 */
  invalidate(): void {
    for (const listener of this.listeners) listener()
  }

  dispose(): void {
    for (const entry of this.entries.values()) {
      entry.mutation.disconnect()
      entry.resize.disconnect()
    }
    this.entries.clear()
    this.listeners.clear()
    document.removeEventListener('scroll', this.handleViewportChange, true)
    window.removeEventListener('resize', this.handleViewportChange)
    window.visualViewport?.removeEventListener('resize', this.handleViewportChange)
  }
}
