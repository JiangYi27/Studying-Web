<script setup>
import { iconHref } from '@/lib/uiIcon';
/**
 * 手机端底部导航（≤900px 才显示，桌面完全不渲染）
 *
 * 5 个 tab：主页 / 学习 / 拓展 / 任务 / 我的（全站统一）。
 * 2026-12-23：刷题相关功能已从项目彻底移除，原 C 站第 3 个「刷题」tab 一并撤掉。
 * ⚠️ 一个 tab 覆盖**一组**路由 —— 只按路径匹配的话，进到课程正文后
 *    当前 tab 就不高亮了，用户会以为"点掉了"。
 */
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { COURSE_ROUTE_NAMES } from '@/data/courseModules';

const route = useRoute();
const router = useRouter();

const TABS = [
  { key: 'home', path: '/home', label: '主页', icon: 'house' },
  { key: 'course', path: '/study', label: '学习', icon: 'book-open' },
  { key: 'ext', path: '/extension', label: '拓展', aria: '拓展知识', icon: 'layer-group' },
  // 任务清单已迁移为独立静态页 /tasks.html（external 走整页跳转，不再是 SPA 路由）
  { key: 'tasks', path: '/tasks.html', label: '任务', icon: 'list-check', external: true },
  { key: 'me', path: '/me', label: '我的', icon: 'user' },
];

// 路由名 → tab key（一个 tab 覆盖一组页面）
const GROUP = new Map([
  ['home', 'home'],
  ['tasks', 'tasks'],
  ['ctrain', 'course'],
  ['me', 'me'],
  ['settings', 'me'],
  ['mailbox', 'me'],
  ['dashboard', 'me'],
  ['ranking', 'me'],
  ['badges', 'me'],
]);
GROUP.set('extension', 'ext');
[
  ...COURSE_ROUTE_NAMES,
  'study', 'mindmap', 'kb', 'ds', 'co', 'cn', 'os', 'hub408',
].forEach((n) => GROUP.set(n, 'course'));

const activeKey = computed(() => GROUP.get(route.name) || '');

function go(tab) {
  if (activeKey.value === tab.key) return;   // 已在当前 tab 就不重复跳
  if (tab.external) { window.location.href = tab.path; return; }  // 静态页整页跳转
  router.push(tab.path);
}
</script>

<template>
  <nav class="mobile-tabbar" aria-label="主导航">
    <button
      v-for="t in TABS"
      :key="t.key"
      type="button"
      class="mtb-item"
      :data-key="t.key"
      :class="{ on: activeKey === t.key }"
      :aria-label="t.aria || t.label"
      :aria-current="activeKey === t.key ? 'page' : undefined"
      @click="go(t)"
    >
      <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(t.icon)"/></svg>
      <span>{{ t.label }}</span>
    </button>
  </nav>
</template>

<style scoped>
.mobile-tabbar { display: none; }

@media (max-width: 900px) {
  .mobile-tabbar {
    position: fixed;
    left: 0; right: 0; bottom: 0;
    z-index: 260;                 /* 高于内容与侧栏遮罩，低于顶栏弹层（120000） */
    display: flex;
    align-items: stretch;
    height: calc(56px + env(safe-area-inset-bottom, 0px));
    padding-bottom: env(safe-area-inset-bottom, 0px);
    background: var(--bg-secondary, #fff);
    border-top: 1px solid var(--border, rgba(226, 232, 240, .8));
    /* 不用 backdrop-filter：手机上滚动时每帧重采样，掉帧明显（项目性能铁律） */
  }

  .mtb-item {
    flex: 1 1 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-width: 0;
    padding: 0 2px;
    border: 0;
    background: transparent;
    font-family: inherit;
    color: var(--muted, #94a8b8);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition: color .18s ease;
  }.mtb-item .ui-svg { font-size: 18px; line-height: 1; }
  /* ⛔ 别去掉 nowrap：真机系统字体放大到 1.3 倍时，「拓展知识」这种 4 字标签
     会在 64px 宽的格子里折成两行，整条底栏看起来就"变成两排"了。
     现在五个标签统一 2 字 + nowrap，任何宽度都只有一行。 */
  .mtb-item span {
    font-size: clamp(10px, 2.75vw, 11px);
    line-height: 1.1;
    letter-spacing: .02em;
    white-space: nowrap;
    max-width: 100%;
    overflow: hidden;
  }

  .mtb-item.on { color: var(--accent, #4338ca); }
  .mtb-item.on span { font-weight: 600; }.mtb-item.on .ui-svg { transform: translateY(-1px); }

  /* 手指按下时给一点反馈，避免"点了没反应"的感觉 */
  .mtb-item:active { opacity: .65; }
}
</style>
