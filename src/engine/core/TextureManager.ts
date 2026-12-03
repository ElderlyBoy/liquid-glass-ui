/**
 * 纹理管理。
 *
 * 负责创建、上传与销毁 2D 纹理。Phase 4 的 DOM 快照会作为 TexImageSource
 * 直接传进来；Phase 3 会在这里加入 mipmap 生成，用 textureLod 做磨砂模糊。
 */
export class TextureManager {
  private readonly gl: WebGL2RenderingContext

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    // 背景纹理来自 Canvas2D，像素原点在左上角，不需要额外翻转
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  }

  create(): WebGLTexture {
    const gl = this.gl
    const texture = gl.createTexture()
    if (!texture) throw new Error('无法创建 WebGLTexture')

    gl.bindTexture(gl.TEXTURE_2D, texture)
    // 夹紧到边缘，避免采样到区域外时出现镜像或重复
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    // 缩小采样使用 mipmap：磨砂模糊直接取对应级别，不需要逐像素多次采样
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.bindTexture(gl.TEXTURE_2D, null)
    return texture
  }

  /** 将 Canvas / Image / ImageBitmap 上传为 RGBA 纹理；只有模糊材质才重建 mipmap 链 */
  upload(texture: WebGLTexture, source: TexImageSource, mipmap: boolean): void {
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    if (mipmap) {
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    } else {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    }
    gl.bindTexture(gl.TEXTURE_2D, null)
  }

  dispose(texture: WebGLTexture | null): void {
    if (texture) this.gl.deleteTexture(texture)
  }
}
