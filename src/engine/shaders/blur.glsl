// ── 背景采样与磨砂 ──────────────────────────────────────────
// 纹理覆盖的是「表面 + 四周留白」的区域，因此要先做一层坐标映射：
// 表面 uv(0..1) → 纹理 uv。留白的作用是让边缘折射可以采到形状之外的背景，
// 否则越界采样会被 CLAMP_TO_EDGE 拉成条纹。

/** 表面 uv 映射到纹理 uv */
vec2 backdropUv(vec2 surfaceUv) {
  return uTexTransform.zw + surfaceUv * uTexTransform.xy;
}

/**
 * 采样背景。
 * 磨砂不在这里做多次高斯采样，而是依赖上传时生成的 mipmap，
 * 用 textureLod 一次取到对应模糊级别：采样次数恒定为 1，移动端更稳。
 */
vec3 sampleBackdrop(vec2 surfaceUv) {
  return textureLod(uBackdrop, backdropUv(surfaceUv), uBlurLod).rgb;
}
