import { clamp } from '../physics/Easing'

/**
 * 拖拽控制器。
 *
 * 只做手势状态机：指针捕获、阈值、轴向与边界、速度采样。
 * 位移如何回弹、是否提交由调用方决定（Phase 6 的 SlideToConfirm 会用到）。
 */

export interface DragDelta {
  deltaX: number
  deltaY: number
  velocityX: number
  velocityY: number
}

export interface DragEnd extends DragDelta {
  canceled: boolean
}

export interface DragOptions {
  axis?: 'x' | 'y' | 'both'
  /** 超过该距离才算拖拽，避免和点击冲突 */
  threshold?: number
  bounds?: {
    minX?: number
    maxX?: number
    minY?: number
    maxY?: number
  }
  onStart?: () => void
  onMove?: (state: DragDelta) => void
  onEnd?: (state: DragEnd) => void
}

interface Sample {
  x: number
  y: number
  time: number
}

export class DragController {
  private readonly target: HTMLElement
  private readonly options: DragOptions

  private pointerId: number | null = null
  private startX = 0
  private startY = 0
  private dragging = false
  private samples: Sample[] = []
  private lastDelta: DragDelta = { deltaX: 0, deltaY: 0, velocityX: 0, velocityY: 0 }

  constructor(target: HTMLElement, options: DragOptions = {}) {
    this.target = target
    this.options = options
    target.addEventListener('pointerdown', this.handleDown)
  }

  get isDragging(): boolean {
    return this.dragging
  }

  private handleDown = (event: PointerEvent): void => {
    if (!event.isPrimary || event.button !== 0 || this.pointerId !== null) return

    this.pointerId = event.pointerId
    this.startX = event.clientX
    this.startY = event.clientY
    this.dragging = false
    this.samples = [{ x: event.clientX, y: event.clientY, time: performance.now() }]

    try {
      this.target.setPointerCapture(event.pointerId)
    } catch {
      // 某些环境（合成事件）不支持捕获；仍然可以继续监听
    }

    this.target.addEventListener('pointermove', this.handleMove)
    this.target.addEventListener('pointerup', this.handleUp)
    this.target.addEventListener('pointercancel', this.handleCancel)
  }

  private handleMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) return

    const rawX = event.clientX - this.startX
    const rawY = event.clientY - this.startY

    if (!this.dragging) {
      const threshold = this.options.threshold ?? 4
      if (Math.hypot(rawX, rawY) < threshold) return
      this.dragging = true
      this.options.onStart?.()
    }

    const axis = this.options.axis ?? 'both'
    const bounds = this.options.bounds ?? {}
    const deltaX =
      axis === 'y'
        ? 0
        : clamp(rawX, bounds.minX ?? -Infinity, bounds.maxX ?? Infinity)
    const deltaY =
      axis === 'x'
        ? 0
        : clamp(rawY, bounds.minY ?? -Infinity, bounds.maxY ?? Infinity)

    const time = performance.now()
    this.samples.push({ x: event.clientX, y: event.clientY, time })
    if (this.samples.length > 4) this.samples.shift()

    const velocity = this.velocity()
    const state: DragDelta = { deltaX, deltaY, velocityX: velocity.x, velocityY: velocity.y }
    this.lastDelta = state
    this.options.onMove?.(state)

    if (this.dragging) event.preventDefault()
  }

  private velocity(): { x: number; y: number } {
    const first = this.samples[0]
    const last = this.samples[this.samples.length - 1]
    if (!first || !last) return { x: 0, y: 0 }
    const dt = (last.time - first.time) / 1000
    if (dt <= 0.0001) return { x: 0, y: 0 }
    return { x: (last.x - first.x) / dt, y: (last.y - first.y) / dt }
  }

  private handleUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) return

    const wasDragging = this.dragging
    const axis = this.options.axis ?? 'both'
    const bounds = this.options.bounds ?? {}
    const rawX = event.clientX - this.startX
    const rawY = event.clientY - this.startY
    const deltaX =
      axis === 'y'
        ? 0
        : clamp(rawX, bounds.minX ?? -Infinity, bounds.maxX ?? Infinity)
    const deltaY =
      axis === 'x'
        ? 0
        : clamp(rawY, bounds.minY ?? -Infinity, bounds.maxY ?? Infinity)

    // 松开前如果已经停顿，速度应为 0，避免“迟滞甩出”
    const lastSample = this.samples[this.samples.length - 1]
    const stalled = lastSample ? performance.now() - lastSample.time > 100 : true
    const velocity = stalled ? { x: 0, y: 0 } : this.velocity()

    this.cleanup()

    if (wasDragging) {
      this.options.onEnd?.({ deltaX, deltaY, velocityX: velocity.x, velocityY: velocity.y, canceled: false })
    }
  }

  private handleCancel = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) return
    const wasDragging = this.dragging
    this.cleanup()
    if (wasDragging) {
      this.options.onEnd?.({ ...this.lastDelta, velocityX: 0, velocityY: 0, canceled: true })
    }
  }

  private cleanup(): void {
    if (this.pointerId !== null) {
      try {
        if (this.target.hasPointerCapture(this.pointerId)) {
          this.target.releasePointerCapture(this.pointerId)
        }
      } catch {
        // 捕获已释放
      }
    }

    this.target.removeEventListener('pointermove', this.handleMove)
    this.target.removeEventListener('pointerup', this.handleUp)
    this.target.removeEventListener('pointercancel', this.handleCancel)
    this.pointerId = null
    this.dragging = false
    this.samples = []
  }

  dispose(): void {
    this.cleanup()
    this.target.removeEventListener('pointerdown', this.handleDown)
  }

  /** 外部取消（失焦、ESC、路由切换）：按 pointercancel 语义结束当前手势 */
  cancel(): void {
    if (this.pointerId === null) return
    const wasDragging = this.dragging
    this.cleanup()
    if (wasDragging) {
      this.options.onEnd?.({ ...this.lastDelta, velocityX: 0, velocityY: 0, canceled: true })
    }
  }
}
