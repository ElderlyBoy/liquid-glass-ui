/**
 * 指针跟踪单例。
 *
 * 每个玻璃表面只需 attach 一次；内部把 pointermove 合并到一帧一次，
 * 避免 120Hz 鼠标事件触发同频率的 Shader 重绘。
 * 坐标以元素中心为原点、Y 轴向下，和着色器里的 p 坐标一致。
 */

export interface PointerState {
  /** 相对元素中心，CSS px */
  x: number
  y: number
  /** 速度，CSS px / s */
  vx: number
  vy: number
  active: number
}

interface Entry {
  target: HTMLElement
  listener: (state: PointerState) => void
  state: PointerState
  last: { x: number; y: number; time: number } | null
  dirty: boolean
  handlers: {
    move: (event: PointerEvent) => void
    enter: () => void
    leave: () => void
  }
}

class PointerTracker {
  private readonly entries = new Map<HTMLElement, Entry>()
  private frame: number | null = null

  attach(target: HTMLElement, listener: (state: PointerState) => void): () => void {
    const entry: Entry = {
      target,
      listener,
      state: { x: 0, y: 0, vx: 0, vy: 0, active: 0 },
      last: null,
      dirty: false,
      handlers: {
        move: (event) => this.handleMove(entry, event),
        enter: () => {
          entry.state.active = 1
          entry.dirty = true
          this.schedule()
        },
        leave: () => {
          entry.state.active = 0
          entry.state.vx = 0
          entry.state.vy = 0
          entry.state.x = 0
          entry.state.y = 0
          entry.last = null
          entry.dirty = true
          this.schedule()
        },
      },
    }

    target.addEventListener('pointermove', entry.handlers.move)
    target.addEventListener('pointerenter', entry.handlers.enter)
    target.addEventListener('pointerleave', entry.handlers.leave)
    this.entries.set(target, entry)

    return () => {
      target.removeEventListener('pointermove', entry.handlers.move)
      target.removeEventListener('pointerenter', entry.handlers.enter)
      target.removeEventListener('pointerleave', entry.handlers.leave)
      this.entries.delete(target)
      if (this.entries.size === 0) this.cancel()
    }
  }

  private handleMove(entry: Entry, event: PointerEvent): void {
    const rect = entry.target.getBoundingClientRect()
    if (rect.width < 1 || rect.height < 1) return

    const x = event.clientX - rect.left - rect.width / 2
    const y = event.clientY - rect.top - rect.height / 2
    const time = performance.now()

    if (entry.last) {
      const dt = (time - entry.last.time) / 1000
      if (dt > 0.0001) {
        entry.state.vx = (x - entry.last.x) / dt
        entry.state.vy = (y - entry.last.y) / dt
      }
    }

    entry.state.x = x
    entry.state.y = y
    entry.state.active = 1
    entry.last = { x, y, time }
    entry.dirty = true
    this.schedule()
  }

  private schedule(): void {
    if (this.frame !== null) return
    this.frame = requestAnimationFrame(() => {
      this.frame = null
      for (const entry of this.entries.values()) {
        if (!entry.dirty) continue
        entry.dirty = false
        // 复制一份，避免监听者直接修改内部状态
        entry.listener({ ...entry.state })
      }
    })
  }

  private cancel(): void {
    if (this.frame !== null) cancelAnimationFrame(this.frame)
    this.frame = null
  }

  dispose(): void {
    for (const entry of this.entries.values()) {
      entry.target.removeEventListener('pointermove', entry.handlers.move)
      entry.target.removeEventListener('pointerenter', entry.handlers.enter)
      entry.target.removeEventListener('pointerleave', entry.handlers.leave)
    }
    this.entries.clear()
    this.cancel()
  }
}

let tracker: PointerTracker | null = null

export function getPointerTracker(): PointerTracker {
  tracker ??= new PointerTracker()
  return tracker
}

export function disposePointerTracker(): void {
  tracker?.dispose()
  tracker = null
}
