import { createApp } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import VocabularyView from './VocabularyView.vue';
import { loadCsrfToken } from '@/api/http';
import http from '@/api/http';
import { useSiteStore } from '@/stores/siteStore';
import { collectPrefs, applyTheme, setVipAppearance, setAppearanceLock, setSiteDefaults } from '@/lib/theme';
import { mountMusicWidget } from '@/hud/musicWidget';
import '@/base.css';
import './vocabulary.css';

// 背单词页是对原版 vocabulary.html 的还原：独立 App Shell（自带侧边栏 + 主区域），
// 不套用全局 AppShell，避免出现双侧边栏 / 重复顶栏。
//
// 🔴 但「不套 AppShell」不等于「不接主题」—— 主题一直是由 AppShell 的
//    applyUserTheme() 驱动的，这一页没有 AppShell，applyTheme() 就从没执行过：
//    <html> 上既没有 bg-* 也没有 has-blob-bg，用户选的主题色 / 背景 / 透明度
//    在这一页全部失效，玻璃也只能吃 base.css 的静态兜底。
//    这正是这一页长期「和主站不像一个网站」的根因。
//    先同步用默认档上一遍（避免首屏白闪），再异步取真实偏好覆盖。
const pinia = createPinia();
setActivePinia(pinia);

const siteStore = useSiteStore();
try { applyTheme(collectPrefs(null, siteStore.themeColor)); } catch (_) { /* 保持 base.css 兜底 */ }

(async () => {
  await loadCsrfToken();
  try {
    // 站点配置要先拉：里面有站点默认外观（后台可配），
    // 必须在 collectPrefs 之前注入，否则这一页吃不到后台配的默认主题。
    await siteStore.loadSiteConfig();
    setSiteDefaults(siteStore.siteDefaults);
    // VIP 专属外观 + 普通档颜色锁定：也要在 collectPrefs 之前注入。
    // ⛔ 这一页是独立 MPA（不套 AppShell），没有 userStore 可读 —— 直接拉 /me。
    //    漏了这里会出现"主页全白、背单词页彩色"。
    try {
      const me = await http('/api/auth/me');
      const e = (me && me.entitlements) || null;
      setVipAppearance(!!(e && e.appearancePro));
      setAppearanceLock(e ? e.appearanceLock : null);
    } catch (_) { /* 未登录：按最保守处理（不加锁，保持用户偏好） */ }
    const data = await http('/api/user-data');
    applyTheme(collectPrefs(data, siteStore.themeColor));
  } catch (_) { /* 未登录 / 离线：保持默认档 */ }
})();

// 手机访问时不再弹「去小程序」引导层（2026-11-27 按用户要求移除）。

createApp(VocabularyView).use(pinia).mount('#app');
mountMusicWidget();
