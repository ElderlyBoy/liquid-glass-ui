import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'

/**
 * 组件库构建。
 *
 * - 入口只包含公开 API（src/index.ts），不把 Playground 打进 npm 包
 * - Vue 作为 peerDependency external，禁止把另一份运行时打进产物
 * - GLSL 仍以 ?raw 文本进入 JS，Shader 在运行时编译
 */
export default defineConfig({
  // 组件库不复制 Playground 的 public 资源
  publicDir: false,
  plugins: [
    vue(),
    dts({
      tsconfigPath: './tsconfig.app.json',
      include: ['src/**/*.ts', 'src/**/*.vue'],
      exclude: [
        'src/App.vue',
        'src/main.ts',
        'src/playground/**',
        'src/test/**',
        'src/ssr.spec.ts',
        'src/**/*.spec.ts',
        'src/**/*.test.ts',
      ],
      outDirs: ['dist/lib'],
      entryRoot: 'src',
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    target: 'es2022',
    outDir: 'dist/lib',
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry: fileURLToPath(new URL('./src/index.ts', import.meta.url)),
      name: 'VueLiquidGlass',
      formats: ['es'],
      fileName: () => 'vue-liquid-glass.js',
      cssFileName: 'style',
    },
    rollupOptions: {
      external: ['vue'],
      output: {
        assetFileNames: (assetInfo) => {
          if (assetInfo.name?.endsWith('.css')) return 'style.css'
          return 'assets/[name][extname]'
        },
      },
    },
  },
})
