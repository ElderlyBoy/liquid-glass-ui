import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// Playground 开发与构建入口；GLSL 以 ?raw 文本导入，运行时编译
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    host: "0.0.0.0"
  },
  build: {
    target: 'es2022',
    outDir: 'dist/playground',
    emptyOutDir: true,
  },
})
