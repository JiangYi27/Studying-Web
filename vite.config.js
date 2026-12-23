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
  // ⚠️ 不要改成 publicDir: false —— 那会连 dev server 的静态服务一起关掉，
  //    本地开发时 /audio/ /image/ /wordbooks/ /exam/ 全部 404
  //    （server.proxy 只代理了 /api、/app、/reset-password）。
  //    要停掉「构建时把 public/ 整份复制进 dist」用的是下面的 build.copyPublicDir。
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
    // 2026-12-23：构建时不再把 public/ 复制进 dist（dist 165M → 约 6M）。
    //
    // 为什么这些副本是纯冗余：server.js 用 express.static(public) 提供
    // /audio/ /image/ /wordbooks/ /exam/ /ds/ /cn/ /co/ /os/ /shared/ /fonts/ /icons/
    // 以及 tasks.html / mindmap.html / collocations.html；dist 顶层只有
    // index.html / admin.html / assets/ 会被读到（server.js 的 sendFile 与 app.use('/assets')）。
    // 所以 dist 里那 159M 副本线上**从未被访问**，却每次构建都要复制、
    // deploy:full 还要打包上传一遍。
    //
    // ⚠️ 代价：改了 public/ 下的文件必须单独推（node .deploy/push-dir.js public/xxx），
    //    光跑 push-front-dist.js 只换 dist/，线上 public/ 不会变。详见 docs/DEPLOY.md。
    copyPublicDir: false,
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