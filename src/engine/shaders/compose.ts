import sdfSource from './sdf.glsl?raw'
import blurSource from './blur.glsl?raw'
import refractionSource from './refraction.glsl?raw'
import lightingSource from './lighting.glsl?raw'

/**
 * GLSL 没有 #include，但把整段 Shader 拆成多个文件的维护性更好。
 * 这里实现一个极简 include 解析：只处理独占一行的 `#include "文件"`，
 * 编译前展开为完整源码。循环依赖会直接抛错，而不是生成一份死循环文本。
 */
const LIBRARIES: Record<string, string> = {
  'sdf.glsl': sdfSource,
  'blur.glsl': blurSource,
  'refraction.glsl': refractionSource,
  'lighting.glsl': lightingSource,
}

export function composeShader(source: string): string {
  const stack: string[] = []

  const expand = (text: string): string =>
    text.replace(/^[ \t]*#include[ \t]+"([^"]+)"[ \t]*$/gm, (_match, name: string) => {
      const library = LIBRARIES[name]
      if (!library) {
        throw new Error(`未知的 GLSL 依赖：${name}`)
      }
      if (stack.includes(name)) {
        throw new Error(`GLSL 依赖出现循环：${[...stack, name].join(' → ')}`)
      }
      stack.push(name)
      const expanded = expand(library)
      stack.pop()
      return expanded
    })

  return expand(source)
}
