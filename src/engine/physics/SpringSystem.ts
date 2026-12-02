import { prefersReducedMotion } from './Easing'
import type { Spring } from './Spring'

/**
 * 弹簧调度器。
 *
 * 所有绑定共享一个 RAF：有弹簧在运动才排帧，全部吸附后自动停。
 * 减少动态偏好开启时，setTarget 直接落到目标，不产生任何中间帧。
 */

interface Entry {
  spring: Spring
  listener: (value: number) => void
}

export interface SpringHandle {
  readonly spring: Spring
  setTarget(value: number): void
  snapTo(value: number): void
  dispose(): void
}

class SpringSystem {
  private readonly entries = new Set<Entry>()
  private frame: number | null = null

  /** 与 Spring.advance 使用同一个时钟（秒） */
  now(): number {
    return performance.now() / 1000
  }

  bind(spring: Spring, listener: (value: number) => void): SpringHandle {
    const entry: Entry = { spring, listener }
    this.entries.add(entry)
    // 立即同步一次，组件可以拿到初值
    listener(spring.value)

    return {
      spring,
      setTarget: (value: number) => this.setTarget(spring, value),
      snapTo: (value: number) => {
        spring.snapTo(value)
        listener(value)
      },
      dispose: () => {
        this.entries.delete(entry)
        if (this.entries.size === 0) this.stop()
      },
    }
  }

  /** 直接控制某根已绑定的弹簧（组件也可以只持有 Spring 引用） */
  setTarget(spring: Spring, value: number): void {
    let entry: Entry | undefined
    for (const candidate of this.entries) {
      if (candidate.spring === spring) {
        entry = candidate
        break
      }
    }
    if (!entry) return

    if (prefersReducedMotion()) {
      spring.snapTo(value)
      entry.listener(value)
      return
    }

    spring.setTarget(value, this.now())
    this.wake()
  }

  private wake(): void {
    if (this.frame !== null) return
    this.frame = requestAnimationFrame(this.tick)
  }

  private stop(): void {
    if (this.frame !== null) cancelAnimationFrame(this.frame)
    this.frame = null
  }

  private tick = (timestamp: number): void => {
    this.frame = null
    const now = timestamp / 1000
    let active = false

    // 复制一份：listener 里可能 dispose 自己
    for (const entry of [...this.entries]) {
      if (!entry.spring.active) continue
      const running = entry.spring.advance(now)
      entry.listener(entry.spring.value)
      if (running) active = true
    }

    if (active) this.frame = requestAnimationFrame(this.tick)
  }

  dispose(): void {
    this.stop()
    this.entries.clear()
  }
}

let system: SpringSystem | null = null

export function getSpringSystem(): SpringSystem {
  system ??= new SpringSystem()
  return system
}

export function disposeSpringSystem(): void {
  system?.dispose()
  system = null
}
