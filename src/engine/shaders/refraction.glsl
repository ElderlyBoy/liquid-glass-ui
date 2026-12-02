// ── 折射 ────────────────────────────────────────────────────
// 玻璃边缘的折射不是固定 UV 平移，而是：
// 1) 由 SDF 梯度求出边缘法线；
// 2) 在边缘带内按弯曲曲线计算偏移量，越靠边越强；
// 3) 三个颜色通道使用略有差异的偏移，模拟真实玻璃的色散。
//
// uvOffset 的单位是「表面 uv」，由调用方把像素偏移除以表面尺寸得到。

vec3 sampleRefracted(vec2 surfaceUv, vec2 offsetPixels) {
  // 无折射时退化为普通采样，避免三次无意义的纹理读取
  if (uRefraction <= 0.0001) {
    return sampleBackdrop(surfaceUv);
  }

  vec2 uvOffset = offsetPixels / max(uSize, vec2(1.0));

  vec3 result;
  result.r = sampleBackdrop(surfaceUv + uvOffset * 1.0).r;
  // 绿、蓝通道的偏移略小：边缘会出现 1px 量级的彩色分离
  result.g = sampleBackdrop(surfaceUv + uvOffset * 0.96).g;
  result.b = sampleBackdrop(surfaceUv + uvOffset * 0.92).b;
  return result;
}
