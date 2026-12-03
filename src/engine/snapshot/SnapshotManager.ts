/**
 * 快照失效管理。
 *
 * 哪些变化需要重新快照：
 * - 背景区域的结构/样式/文本变化（MutationObserver）
 * - 背景区域及其可见后代的尺寸变化（ResizeObserver）
 * - 页面或内部容器滚动（scroll 不冒泡，用 capture 监听 document）
 * - 字体加载完成、窗口尺寸、visualViewport 变化
 *
 * 同一个根元素可能被多个表面共用，用引用计数管理观察器。
 */

interface WatchEntry {
  mutation: MutationObserver
  resize: ResizeObserver
  count: number
  /** 当前被 ResizeObserver 观察的目标，避免每次结构变化重复 observe */
  targets: Set<Element>
}

type InvalidateListener = () => void

/** 一个背景根最多额外观察多少个后代；防止把整个 document 全部纳入观察 */
const MAX_RESIZE_TARGETS = 240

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

    // 字体加载会改变文本换行与尺寸，完成后补一次失效
    document.fonts?.ready.then(() => this.invalidate()).catch(() => undefined)
  }

  subscribe(listener: InvalidateListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** 当前正在观察的背景根数量，供 Playground 状态栏显示 */
  get rootCount(): number {
    return this.entries.size
  }

  watch(root: Element): void {
    const existing = this.entries.get(root)
    if (existing) {
      existing.count += 1
      return
    }

    const entry: WatchEntry = {
      mutation: new MutationObserver(() => undefined),
      resize: new ResizeObserver(() => this.invalidate()),
      count: 1,
      targets: new Set(),
    }

    entry.mutation = new MutationObserver((records) => {
      if (records.some((record) => record.type === 'childList')) {
        this.refreshTargets(root, entry)
      }
      this.invalidate()
    })
    entry.mutation.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    })

    this.refreshTargets(root, entry)
    this.entries.set(root, entry)
  }

  unwatch(root: Element): void {
    const entry = this.entries.get(root)
    if (!entry) return
    entry.count -= 1
    if (entry.count > 0) return
    entry.mutation.disconnect()
    entry.resize.disconnect()
    entry.targets.clear()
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
      entry.targets.clear()
    }
    this.entries.clear()
    this.listeners.clear()
    document.removeEventListener('scroll', this.handleViewportChange, true)
    window.removeEventListener('resize', this.handleViewportChange)
    window.visualViewport?.removeEventListener('resize', this.handleViewportChange)
  }

  /** 同步根与后代观察目标；结构变化时只增删差异，不重建整个观察器 */
  private refreshTargets(root: Element, entry: WatchEntry): void {
    const next = new Set<Element>([root])
    if (root.childElementCount > 0) {
      for (const element of root.querySelectorAll('*')) {
        if (next.size >= MAX_RESIZE_TARGETS) break
        next.add(element)
      }
    }

    for (const element of entry.targets) {
      if (!next.has(element)) entry.resize.unobserve(element)
    }
    for (const element of next) {
      if (!entry.targets.has(element)) entry.resize.observe(element)
    }
    entry.targets = next
  }
}
