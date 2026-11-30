import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import fs from 'node:fs'
import { resolve } from 'path'
import path from 'path'

function readLibraryCount(filename: string, fallback: number): number {
  try {
    const raw = fs.readFileSync(resolve(__dirname, '../../library', filename), 'utf8')
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.length : fallback
  } catch {
    return fallback
  }
}

export default defineConfig({
  // Monorepo: load VITE_* from repo root .env(.local) so optional integrations
  // can be enabled for the built UI bundle used by the web dev server.
  envDir: resolve(__dirname, '../..'),
  define: {
    __GOPRMPT_PROMPT_COUNT__: JSON.stringify(readLibraryCount('prompts.json', 163)),
    __GOPRMPT_LESSON_COUNT__: JSON.stringify(readLibraryCount('learn.json', 27))
  },
  plugins: [vue()],
  resolve: {
    alias: {
      '@ui': path.resolve(__dirname, '../ui')
    }
  },
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      name: 'PromptOptimizerUI',
      fileName: (format) => `index.${format === 'es' ? 'js' : 'cjs'}`,
      formats: ['es', 'cjs']
    },
    watch: process.env.NODE_ENV === 'development' ? {
      // 更精确的监听配置
      include: ['src/**/*'],
      buildDelay: 100
    } : null,
    sourcemap: true,
    rollupOptions: {
      external: ['vue', 'vue-router', '@prompt-optimizer/core', 'uuid'],
      output: {
        globals: {
          vue: 'Vue',
          'vue-router': 'VueRouter',
          '@prompt-optimizer/core': 'PromptOptimizerCore',
          'uuid': 'uuid'
        },
        assetFileNames: 'style.css'
      }
    },
    cssCodeSplit: false,
    // UI types are emitted in a separate build step after Vite finishes.
    emptyOutDir: true
  },
  assetsInclude: ['**/*.jpg', '**/*.jpeg', '**/*.png', '**/*.svg']
}) 
