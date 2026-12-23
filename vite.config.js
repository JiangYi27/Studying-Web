import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath, URL } from 'node:url';
import { readFileSync } from 'node:fs';

/**
 * Vite 配置 — 混合模式：
 * - index.html 为 SPA 入口（所有学习者页面）
 * - admin.html 为独立 MPA 入口（管理后台）
 */
const frontendRoot = fileURLToPath(new URL('frontend/', import.meta.url));

// 从 package.json 读取版本号，构建时注入到 __APP_VERSION__
const pkg = JSON.parse(readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf-8'));

export default defineConfig({
  root: frontendRoot,
  publicDir: fileURLToPath(new URL('public', import.meta.url)),
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version || '2.0.0'),
  },
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('frontend/src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://localhost:3200', changeOrigin: true },
      '/app': { target: 'http://localhost:3200', changeOrigin: true },
      '/reset-password': { target: 'http://localhost:3200', changeOrigin: true },
    },
  },
  build: {
    // 输出目录必须位于 publicDir 之外：否则 public/ 会被整份复制进 dist/
    // （出现 dist/video、dist/exam 等重复副本），且 emptyOutDir 清空时
    // 会连带删掉这些复制品，构建一旦中断站点即白屏。
    outDir: fileURLToPath(new URL('dist', import.meta.url)),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('frontend/index.html', import.meta.url)),
        admin: fileURLToPath(new URL('frontend/admin.html', import.meta.url)),
        // 背单词独立入口（features.js 里 page: '/vocabulary.html'）：
        // 不加入构建的话，full 部署 rm -rf dist 会把线上这份页面直接删没
        vocabulary: fileURLToPath(new URL('frontend/vocabulary.html', import.meta.url)),
      },
    },
  },
});