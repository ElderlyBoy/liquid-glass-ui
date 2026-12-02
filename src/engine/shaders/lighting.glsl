// ── 光照 ────────────────────────────────────────────────────
// 视角固定为垂直屏幕（0,0,1），玻璃的立体感来自 SDF 法线在边缘的倾斜。
// 所有高光都只出现在边缘带内，中心保持通透。

/**
 * Schlick 近似 Fresnel。
 * 边缘处法线越倾斜，cos(theta) 越小，反射越强。
 * 返回值含 0.04 的基础反射率（空气-玻璃界面）。
 */
float fresnelSchlick(vec3 normal, float power) {
  float cosTheta = clamp(normal.z, 0.0, 1.0);
  float f = pow(1.0 - cosTheta, max(power, 0.5));
  return 0.04 + 0.96 * f;
}

/**
 * Blinn-Phong 高光。
 * 光源固定在左上方，形成一条沿边缘移动的细高光。
 */
float specularHighlight(vec3 normal, float shininess) {
  vec3 lightDir = normalize(vec3(-0.45, -0.72, 0.55));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 halfDir = normalize(lightDir + viewDir);
  return pow(max(dot(normal, halfDir), 0.0), shininess);
}

/**
 * 指针光照：以一个高斯衰减的光斑提亮玻璃。
 * 半径限制在 42px 内：早期版本按半个控件尺寸取半径，导致整个表面被提亮成白色。
 */
float pointerGlow(vec2 p, vec2 halfSize) {
  if (uPointer.z <= 0.0) return 0.0;
  float radius = clamp(min(halfSize.x, halfSize.y) * 0.55, 16.0, 42.0);
  vec2 delta = p - uPointer.xy;
  return exp(-dot(delta, delta) / (2.0 * radius * radius));
}

/**
 * 边缘光的方向性：朝向光源的一侧更亮，背光侧保留一点环境光。
 */
float rimDirection(vec2 normal2d) {
  vec2 lightDir = normalize(vec2(-0.45, -0.75));
  return 0.3 + 0.7 * clamp(dot(normal2d, lightDir), 0.0, 1.0);
}
