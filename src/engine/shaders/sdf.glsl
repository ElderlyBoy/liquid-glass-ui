// ── SDF 几何库 ───────────────────────────────────────────────
// 所有形状的符号距离场。约定：内部为负、边界为 0、外部为正。

/**
 * 圆角矩形 SDF。
 * p：相对矩形中心的坐标；halfSize：半宽半高；radius：圆角半径。
 * 做法是把矩形的四个角“收进去” r，再减去 r，等价于 Minkowski 和。
 */
float sdRoundBox(vec2 p, vec2 halfSize, float radius) {
  vec2 q = abs(p) - halfSize + radius;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - radius;
}

/** 圆形 SDF */
float sdCircle(vec2 p, float radius) {
  return length(p) - radius;
}

/**
 * 椭圆 SDF 的近似解。
 * 精确椭圆距离需要解四次方程，对实时渲染不划算；
 * 这里用梯度归一化的近似，误差在玻璃边缘的视觉尺度下可以忽略。
 */
float sdEllipse(vec2 p, vec2 radii) {
  vec2 r = max(radii, vec2(0.0001));
  vec2 q = p / r;
  float k0 = length(q);
  float k1 = length(q / r);
  return k0 * (k0 - 1.0) / max(k1, 0.0001);
}

/**
 * 平滑并集（smooth minimum）。
 * 两个距离场在 k 范围内会互相“拉扯”出一条平滑的颈部，
 * 这就是液滴与按钮主体融合时看到的液态桥接。
 * 标准的二次混合保证结果仍然是连续的距离场，法线不会在接缝处断裂。
 */
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
