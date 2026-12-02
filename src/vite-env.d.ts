/// <reference types="vite/client" />

/**
 * GLSL 以字符串形式引入：着色器在运行时编译，不依赖任何第三方 shader 插件。
 * 声明 `?raw` 后缀让 TypeScript 知道它是一个字符串模块。
 */
declare module '*.glsl?raw' {
  const source: string
  export default source
}
