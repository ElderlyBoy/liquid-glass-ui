/**
 * 共享几何体：一个覆盖 0..1 区域的全屏四边形。
 *
 * 所有玻璃表面共用同一个 VAO / VBO：形状差异来自 Shader 内的 SDF 与 uniform，
 * 而不是不同的顶点数据，这样注册任意数量的表面都不会增加几何缓冲。
 */
export class QuadGeometry {
  private readonly gl: WebGL2RenderingContext
  private vao: WebGLVertexArrayObject | null
  private buffer: WebGLBuffer | null

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    this.vao = gl.createVertexArray()
    this.buffer = gl.createBuffer()

    if (!this.vao || !this.buffer) {
      throw new Error('无法创建四边形几何缓冲')
    }

    // 两个三角形组成四边形；坐标 y 向下，与 Canvas2D 图像坐标一致
    const vertices = new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1])

    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
    gl.bindBuffer(gl.ARRAY_BUFFER, null)
  }

  /** 绑定并绘制，调用方负责设置 program、uniform 与纹理 */
  draw(): void {
    const gl = this.gl
    if (!this.vao) return
    gl.bindVertexArray(this.vao)
    gl.drawArrays(gl.TRIANGLES, 0, 6)
    gl.bindVertexArray(null)
  }

  dispose(): void {
    const gl = this.gl
    if (this.vao) {
      gl.deleteVertexArray(this.vao)
      this.vao = null
    }
    if (this.buffer) {
      gl.deleteBuffer(this.buffer)
      this.buffer = null
    }
  }
}
