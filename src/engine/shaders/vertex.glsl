#version 300 es
precision highp float;

// 顶点着色器：绘制覆盖整个目标区域的四边形。
// 输入坐标 aPosition 使用「0..1、y 向下」的区域坐标，与 Canvas2D 的图像坐标一致，
// 再映射到 WebGL 裁剪空间（y 向上），避免纹理上下颠倒。
layout(location = 0) in vec2 aPosition;

out vec2 vUv;

void main() {
  vUv = aPosition;
  gl_Position = vec4(aPosition.x * 2.0 - 1.0, 1.0 - aPosition.y * 2.0, 0.0, 1.0);
}
