#version 300 es
precision highp float;

// ── 液态玻璃主着色器 ────────────────────────────────────────
// 处理顺序：
//   SDF 形状 → 边缘法线 → 折射采样（含色散）→ 染色 → 磨砂 → 内侧暗部
//   → Fresnel / Specular / 指针光 → Rim → 边缘线 → 输出
// 所有长度单位都是 CSS px；DPR 只影响像素密度，不改变视觉比例。

in vec2 vUv;
out vec4 outColor;

uniform vec2 uSize;          // 表面尺寸（CSS px）
uniform vec4 uBody;          // 主体：中心 x/y、半宽、半高（相对表面中心）
uniform float uRadius;       // 主体圆角（CSS px）
uniform float uBevel;        // 折射带宽度（CSS px）

uniform float uRefraction;   // 折射强度
uniform float uBlurLod;      // 磨砂对应的 mipmap 级别
uniform vec3 uTint;          // 染色颜色
uniform float uTintAlpha;    // 染色覆盖强度
uniform float uFrost;        // 磨砂质感强度

uniform float uFresnel;      // Fresnel 强度
uniform float uFresnelPower; // Fresnel 指数
uniform float uSpecular;     // 高光强度
uniform float uRim;          // 边缘光强度
uniform float uBorderAlpha;  // 边缘线不透明度
uniform float uBorderWidth;  // 边缘线宽度

uniform vec3 uPointer;       // 指针：x、y（CSS px）、是否激活
uniform vec4 uDroplet;       // 液滴：x、y、半径、融合柔软度
uniform vec4 uTexTransform;  // 纹理映射：scaleX、scaleY、offsetX、offsetY
uniform sampler2D uBackdrop;

#include "sdf.glsl"
#include "blur.glsl"
#include "refraction.glsl"
#include "lighting.glsl"

/**
 * 完整玻璃形状：主体圆角矩形 + 可选液滴，用平滑并集融合。
 * 液滴半径为 0 时完全跳过，不影响普通按钮。
 */
float glassField(vec2 p) {
  float radius = clamp(uRadius, 0.0, min(uBody.z, uBody.w));
  float body = sdRoundBox(p - uBody.xy, uBody.zw, radius);
  if (uDroplet.z <= 0.0) {
    return body;
  }
  // 液滴略微压扁，更像一滴液体而不是一个圆
  float droplet = sdEllipse(p - uDroplet.xy, vec2(uDroplet.z, uDroplet.z * 0.9));
  return smin(body, droplet, max(uDroplet.w, 0.01));
}

/**
 * 用中心差分求 SDF 梯度作为 2D 法线。
 * 距离场在内部为负，梯度指向外部，正好是玻璃表面的外法线。
 * 中心处梯度趋近于 0，此时返回零向量，避免归一化产生 NaN。
 */
vec2 fieldNormal(vec2 p) {
  float epsilon = 1.0;
  vec2 gradient = vec2(
    glassField(p + vec2(epsilon, 0.0)) - glassField(p - vec2(epsilon, 0.0)),
    glassField(p + vec2(0.0, epsilon)) - glassField(p - vec2(0.0, epsilon))
  );
  float lengthSq = dot(gradient, gradient);
  return lengthSq > 1e-8 ? gradient / sqrt(lengthSq) : vec2(0.0);
}

void main() {
  vec2 size = max(uSize, vec2(1.0));
  vec2 p = vUv * size - size * 0.5;

  float distance = glassField(p);

  // 1px 抗锯齿带；fwidth 是 SDF 在屏幕空间的变化率
  float aa = max(fwidth(distance), 0.0001);
  float coverage = 1.0 - smoothstep(-aa, aa, distance);
  if (coverage <= 0.0) {
    discard;
  }

  // 距边界的内侧距离，用于折射带、Rim 与边缘线
  float inside = max(-distance, 0.0);

  // 折射带参数 t：0 在边界，1 在带宽内缘；
  // 弯曲曲线 1 - sqrt((2-t)·t) 在边缘最陡、向内快速收敛，接近真实棱镜的渐变
  float edgeT = clamp(inside / max(uBevel, 1.0), 0.0, 1.0);
  float bend = 1.0 - sqrt(max(0.0, (2.0 - edgeT) * edgeT));

  vec2 normal2d = fieldNormal(p);

  // 沿法线向外采样：边缘看到的是形状之外的背景，形成压缩的折射带
  vec2 offsetPixels = normal2d * (bend * uRefraction * uBevel);
  vec3 color = sampleRefracted(vUv, offsetPixels);

  // 染色：目标颜色只覆盖一部分，保留背景的明暗与结构
  color = mix(color, uTint, clamp(uTintAlpha, 0.0, 1.0));

  // 磨砂质感：在已模糊的背景上再叠一层低饱和的乳白，避免看起来像“脏玻璃”
  if (uFrost > 0.001) {
    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    vec3 frostColor = mix(vec3(luma), vec3(1.0), 0.22);
    color = mix(color, frostColor, clamp(uFrost, 0.0, 1.0) * 0.42);
  }

  // 内侧暗部：极轻微地压暗边缘内侧，让玻璃有厚度感
  float innerShade = 1.0 - 0.04 * (1.0 - smoothstep(0.0, uBevel, inside));
  color *= innerShade;

  // 3D 法线：只在边缘带内倾斜（bend），中心保持正对视角
  vec3 normal3d = normalize(vec3(normal2d * (3.0 * bend), 1.0));
  float fresnel = fresnelSchlick(normal3d, uFresnelPower);
  float specular = specularHighlight(normal3d, 10.0) * bend;
  float pointer = pointerGlow(p, size * 0.5);

  // Fresnel 的柔光：冷白色，和边缘线区分开，不是一根硬描边。
  // 只取 bend 的高次幂：亮度集中在最外 2~3px，避免整条折射带发白。
  color += vec3(0.72, 0.84, 1.0) * (fresnel * pow(bend, 1.8) * uFresnel * 0.5);

  // 高光与指针光
  color += vec3(1.0) * (specular * uSpecular);
  color += vec3(1.0) * (pointer * uSpecular * 0.32);

  // Rim：贴着边缘、朝光源的一侧更亮，形成玻璃的“棱”
  float rimMask = pow(clamp(1.0 + distance / max(uBevel * 0.3, 1.0), 0.0, 1.0), 2.2);
  float rim = rimMask * rimDirection(normal2d) * uRim;
  color += vec3(1.0) * rim * (0.35 + 0.65 * fresnel);

  // 边缘线：1px 量级的实线，给形状一个清晰的收口
  float border = (1.0 - smoothstep(0.0, uBorderWidth + aa, inside)) * uBorderAlpha;
  color = mix(color, vec3(1.0), clamp(border, 0.0, 1.0));

  outColor = vec4(clamp(color, 0.0, 1.0), coverage);
}
