/**
 * 统一 RAF 调度器。
 *
 * 目标：没有动画时必须停下来，不能为了“看起来在运行”而保留永久 RAF。
 * - wake() 是幂等的：同一帧内多次调用只安排一次。
 * - frame 回调返回 true 表示还有后续帧（例如仍有脏表面），否则本次循环结束。
 * - dt 做上限截断：切后台、断点调试后回到前台会出现几百毫秒的巨大步长，
 *   直接喂给弹簧会导致数值爆炸。
 * - FPS 按 500ms 窗口统计；空闲时上报 0，供 Playground 如实显示。
 */
export class RenderScheduler {
  private handle = 0
  private lastTime = 0
  private fpsStart = 0
  private frameCount = 0
  private readonly frame: (dt: number) => boolean
  private readonly reportFps: (fps: number) => void

  constructor(frame: (dt: number) => boolean, reportFps: (fps: number) => void) {
    this.frame = frame
    this.reportFps = reportFps
  }

  get running(): boolean {
    return this.handle !== 0
  }

  wake(): void {
    if (this.handle) return
    this.handle = requestAnimationFrame(this.tick)
  }

  stop(): void {
    if (this.handle) {
      cancelAnimationFrame(this.handle)
      this.handle = 0
    }
    this.lastTime = 0
    this.fpsStart = 0
    this.frameCount = 0
  }

  dispose(): void {
    this.stop()
  }

  private tick = (now: number): void => {
    this.handle = 0

    // 首帧给一个 1/60 秒的名义步长；之后真实计时，最大 50ms
    const dt = this.lastTime ? Math.min(0.05, Math.max(0.0005, (now - this.lastTime) / 1000)) : 1 / 60
    this.lastTime = now

    if (!this.fpsStart) this.fpsStart = now
    this.frameCount += 1

    const needsMore = this.frame(dt)

    if (now - this.fpsStart >= 500) {
      const elapsed = now - this.fpsStart
      this.reportFps(Math.round((this.frameCount * 1000) / elapsed))
      this.fpsStart = now
      this.frameCount = 0
    }

    if (needsMore) {
      this.handle = requestAnimationFrame(this.tick)
    } else {
      this.reportFps(0)
      this.lastTime = 0
      this.fpsStart = 0
      this.frameCount = 0
    }
  }
}
