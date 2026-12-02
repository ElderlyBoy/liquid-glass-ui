/**
 * Shader 编译与 Program 管理。
 *
 * 设计要点：
 * - 编译失败时抛出带行号的异常，而不是留下一个“半可用”的 program，
 *   让 Renderer 能明确切换到 CSS 降级。
 * - uniform 位置做缓存：每帧逐个 getUniformLocation 是同步查询，成本不低。
 * - 只负责单个 program 的生命周期，不持有全局上下文。
 */
export class ShaderCompileError extends Error {
  readonly stage: 'vertex' | 'fragment'

  constructor(stage: 'vertex' | 'fragment', log: string, source: string) {
    super(`GLSL ${stage} 编译失败：\n${log}\n${numberLines(source)}`)
    this.name = 'ShaderCompileError'
    this.stage = stage
  }
}

/** 给源码加行号，便于对照浏览器给出的 "ERROR: 0:12" 定位 */
function numberLines(source: string): string {
  return source
    .split('\n')
    .map((line, index) => `${String(index + 1).padStart(3, ' ')} | ${line}`)
    .join('\n')
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
  stage: 'vertex' | 'fragment',
): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader) {
    throw new Error(`无法创建 ${stage} shader 对象`)
  }

  gl.shaderSource(shader, source)
  gl.compileShader(shader)

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? '（浏览器未返回编译日志）'
    gl.deleteShader(shader)
    throw new ShaderCompileError(stage, log, source)
  }

  return shader
}

export class ShaderProgram {
  private readonly gl: WebGL2RenderingContext
  private program: WebGLProgram | null
  private readonly locations = new Map<string, WebGLUniformLocation | null>()

  constructor(gl: WebGL2RenderingContext, vertexSource: string, fragmentSource: string, label: string) {
    this.gl = gl

    const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource, 'vertex')
    let fragment: WebGLShader | null = null

    try {
      fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource, 'fragment')
      const program = gl.createProgram()
      if (!program) throw new Error('无法创建 WebGLProgram')

      gl.attachShader(program, vertex)
      gl.attachShader(program, fragment)
      gl.linkProgram(program)

      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const log = gl.getProgramInfoLog(program) ?? '（浏览器未返回链接日志）'
        gl.deleteProgram(program)
        throw new Error(`[${label}] program 链接失败：\n${log}`)
      }

      this.program = program
    } finally {
      // shader 对象链接完成后即可删除，program 会保留其编译结果
      gl.deleteShader(vertex)
      if (fragment) gl.deleteShader(fragment)
    }
  }

  use(): void {
    if (this.program) this.gl.useProgram(this.program)
  }

  /** 查询并缓存 uniform 位置；不存在（被优化掉）时缓存 null，避免每次重复查询 */
  private location(name: string): WebGLUniformLocation | null {
    if (this.locations.has(name)) {
      return this.locations.get(name) ?? null
    }
    const location = this.program ? this.gl.getUniformLocation(this.program, name) : null
    this.locations.set(name, location)
    return location
  }

  uniform1f(name: string, value: number): void {
    const location = this.location(name)
    if (location) this.gl.uniform1f(location, value)
  }

  uniform2f(name: string, x: number, y: number): void {
    const location = this.location(name)
    if (location) this.gl.uniform2f(location, x, y)
  }

  uniform3f(name: string, x: number, y: number, z: number): void {
    const location = this.location(name)
    if (location) this.gl.uniform3f(location, x, y, z)
  }

  uniform4f(name: string, x: number, y: number, z: number, w: number): void {
    const location = this.location(name)
    if (location) this.gl.uniform4f(location, x, y, z, w)
  }

  uniform1i(name: string, value: number): void {
    const location = this.location(name)
    if (location) this.gl.uniform1i(location, value)
  }

  dispose(): void {
    if (!this.program) return
    this.gl.deleteProgram(this.program)
    this.program = null
    this.locations.clear()
  }
}
