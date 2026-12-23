/**
 * 站点与功能开关状态（Pinia）
 * 侧边栏、分组、排序全部来自后端 /api/site/config（统一功能注册表）。
 */
import { defineStore } from 'pinia';
import http from '@/api/http';

export const useSiteStore = defineStore('site', {
  state: () => ({
    loaded: false,
    loading: false,
    error: '',
    // 当前站点配置（含展开的 features，见 /api/site/config）
    site: null,
    // 当前用户可选站点列表
    sites: [],
    sidebarCollapsed: false,
  }),

  getters: {
    features: (s) => (s.site && s.site.features) || [],
    // 按 group 分组，供侧边栏分组渲染：[[group, items], ...]
    featureGroups: (s) => {
      const map = new Map();
      for (const f of (s.site && s.site.features) || []) {
        const g = f.group || '其他';
        if (!map.has(g)) map.set(g, []);
        map.get(g).push(f);
      }
      return [...map.entries()];
    },
    // 分组显示顺序（站点级 featureGroupOrder；缺省空数组，由侧边栏回退默认）
    groupOrder: (s) => (s.site && s.site.featureGroupOrder) || [],
    hasFeature: (s) => (key) => !!((s.site && s.site.features) || []).some((f) => f.key === key),
    themeColor: (s) => ((s.site && s.site.theme && s.site.theme.accent) || '#3b82f6'),
    // 站点默认外观（后台可配，见 config/site-defaults.js）。未配置时为 {}。
    // 由各壳层在调用 collectPrefs **之前**注入 theme.js（setSiteDefaults）。
    siteDefaults: (s) => (s.site && s.site.siteDefaults) || {},
    siteKey: (s) => (s.site ? s.site.key : ''),
    // 站点 Logo 与品牌文字（每个站点不同，见 /api/site/config）
    logo: (s) => ((s.site && s.site.logo) || '/image/logo/logo-english.png'),
    logoText: (s) => ((s.site && s.site.logoText) || 'lab研习室'),
  },

  actions: {
    toggleSidebar() {
      this.sidebarCollapsed = !this.sidebarCollapsed;
    },
    /**
     * 拉取当前站点配置 + 功能列表
     * 401 时 http 内部会自动跳转登录页
     */
    async loadSiteConfig() {
      if (this.loading) return this.site;
      this.loading = true;
      try {
        this.site = await http('/api/site/config');
        this.loaded = true;
        this.error = '';
      } catch (e) {
        if (e.message !== 'CSRF_NEEDS_RETRY') this.error = e.message;
      } finally {
        this.loading = false;
      }
      return this.site;
    },
    /**
     * 拉取当前用户可切换的站点列表（用于顶栏站点切换）
     */
    async loadUserSites() {
      try {
        const me = await http('/api/auth/me');
        this.sites = (me && me.sites) || [];
        return me;
      } catch (e) {
        return null;
      }
    },
    // 切换站点
    async selectSite(key) {
      await http('/api/auth/select', { method: 'POST', body: { site: key } });
    },
  },
});