/**
 * 悬浮背景音乐挂载函数
 *
 * 给独立功能页（不套全局 AppShell）追加一个悬浮音乐入口，
 * 复用 useNoise() 状态与 hud.css 样式，实现跨页续播。
 * 调用方式：import { mountMusicWidget } from '@/hud/musicWidget'; mountMusicWidget();
 */
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import MusicWidget from './MusicWidget.vue';

export function mountMusicWidget() {
  const pinia = createPinia();
  const el = document.createElement('div');
  el.id = 'music-widget-root';
  document.body.appendChild(el);
  const app = createApp(MusicWidget);
  app.use(pinia);
  app.mount(el);
  return app;
}
