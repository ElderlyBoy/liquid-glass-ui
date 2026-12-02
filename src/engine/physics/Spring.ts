/**
 * 单值阻尼弹簧。
 *
 * 使用解析解而不是逐帧欧拉积分：给定向目标值与初始速度，任意时刻的位置
 * 都能直接算出，不会因为帧率波动改变轨迹。目标在运动途中改变时，从当前
 * 位置与速度重新起算，仍然保持连续。
 *
 * 阻尼分三种情况：欠阻尼（会过冲）、临界阻尼、过阻尼。
 */

export interface SpringConfig {
  stiffness: number
  damping: number
  mass: number
  /** 位移小于该值且速度足够低时吸附到目标 */
  restDelta: number
  restSpeed: number
}

export type SpringOptions = Partial<SpringConfig>

const DEFAULT_OPTIONS: SpringConfig = {
  stiffness: 320,
  damping: 30,
  mass: 1,
  restDelta: 0.01,
  restSpeed: 0.01,
}

export class Spring {
  value: number
  target: number
  velocity = 0
  active = false

  readonly config: SpringConfig

  private readonly baseStiffness: number
  private readonly baseDamping: number
  private from: number
  private fromVelocity = 0
  private startedAt = 0

  private omega0: number
  private zeta: number
  private omegaD: number

  constructor(value = 0, options: SpringOptions = {}) {
    this.config = { ...DEFAULT_OPTIONS, ...options }
    this.value = value
    this.target = value
    this.from = value
    this.baseStiffness = this.config.stiffness
    this.baseDamping = this.config.damping

    this.omega0 = Math.sqrt(this.config.stiffness / Math.max(0.0001, this.config.mass))
    this.zeta = this.config.damping / (2 * Math.sqrt(this.config.stiffness * this.config.mass))
    this.omegaD = this.omega0 * Math.sqrt(Math.max(0, 1 - this.zeta * this.zeta))
  }

  /**
   * 运行时调整刚度/阻尼倍率。
   *
   * 解析解依赖 ω0、ζ、ωD，不能在 config 上改完就继续用旧值；
   * 这里先重建这些派生量，再把当前位置与速度作为新的起算点，
   * 避免拖动滑杆时轨迹跳变。
   */
  setTuning(stiffnessScale = 1, dampingScale = 1, now = performance.now() / 1000): void {
    const stiffness = this.baseStiffness * Math.min(6, Math.max(0.1, stiffnessScale))
    const damping = this.baseDamping * Math.min(6, Math.max(0.1, dampingScale))
    if (
      Math.abs(stiffness - this.config.stiffness) < 1e-9 &&
      Math.abs(damping - this.config.damping) < 1e-9
    ) {
      return
    }

    this.config.stiffness = stiffness
    this.config.damping = damping
    this.omega0 = Math.sqrt(stiffness / Math.max(0.0001, this.config.mass))
    this.zeta = damping / (2 * Math.sqrt(stiffness * this.config.mass))
    this.omegaD = this.omega0 * Math.sqrt(Math.max(0, 1 - this.zeta * this.zeta))

    if (this.active) {
      this.from = this.value
      this.fromVelocity = this.velocity
      this.startedAt = now
    }
  }

  /** 设置新目标；途中改目标会从当前位置与速度重新起算，轨迹连续 */
  setTarget(target: number, now: number): void {
    if (Math.abs(target - this.target) < 1e-9 && !this.active) return

    this.target = target
    this.from = this.value
    this.fromVelocity = this.velocity
    this.startedAt = now

    const resting =
      Math.abs(this.value - target) < this.config.restDelta &&
      Math.abs(this.velocity) < this.config.restSpeed

    if (resting) {
      this.value = target
      this.velocity = 0
      this.active = false
    } else {
      this.active = true
    }
  }

  /** 直接吸附到某个值，清空速度 */
  snapTo(value: number): void {
    this.value = value
    this.target = value
    this.velocity = 0
    this.from = value
    this.fromVelocity = 0
    this.active = false
  }

  /**
   * 推进到指定时间（秒），返回是否仍在运动。
   * 时间来自同一个 clock（performance.now / 1000），保证多个弹簧同步。
   */
  advance(now: number): boolean {
    if (!this.active) return false

    const elapsed = Math.max(0, now - this.startedAt)
    if (elapsed > 8) {
      this.settle()
      return false
    }

    const displacement = this.from - this.target
    let d: number
    let v: number

    if (this.zeta < 0.999) {
      const decay = Math.exp(-this.zeta * this.omega0 * elapsed)
      const cosine = Math.cos(this.omegaD * elapsed)
      const sine = Math.sin(this.omegaD * elapsed)
      const b = (this.fromVelocity + this.zeta * this.omega0 * displacement) / this.omegaD

      d = decay * (displacement * cosine + b * sine)
      v =
        decay *
        (-this.zeta * this.omega0 * (displacement * cosine + b * sine) +
          this.omegaD * (-displacement * sine + b * cosine))
    } else if (this.zeta < 1.001) {
      // 临界阻尼：d = (d0 + (v0 + ω0·d0)·t)·e^(-ω0·t)
      const decay = Math.exp(-this.omega0 * elapsed)
      const linear = displacement + (this.fromVelocity + this.omega0 * displacement) * elapsed
      d = linear * decay
      v = (this.fromVelocity - this.omega0 * linear) * decay
    } else {
      // 过阻尼：两个实指数项
      const spread = Math.sqrt(this.zeta * this.zeta - 1)
      const r1 = -this.omega0 * (this.zeta - spread)
      const r2 = -this.omega0 * (this.zeta + spread)
      const c2 = (this.fromVelocity - r1 * displacement) / (r2 - r1)
      const c1 = displacement - c2
      const e1 = Math.exp(r1 * elapsed)
      const e2 = Math.exp(r2 * elapsed)
      d = c1 * e1 + c2 * e2
      v = c1 * r1 * e1 + c2 * r2 * e2
    }

    if (!Number.isFinite(d) || !Number.isFinite(v)) {
      this.settle()
      return false
    }

    this.value = this.target + d
    this.velocity = v

    if (
      Math.abs(d) < this.config.restDelta &&
      Math.abs(v) < this.config.restSpeed
    ) {
      this.settle()
      return false
    }

    return true
  }

  private settle(): void {
    this.value = this.target
    this.velocity = 0
    this.active = false
  }
}
