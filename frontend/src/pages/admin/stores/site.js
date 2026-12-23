/**
 * 全局站点上下文（Pinia，P1 基建）
 * 后台顶栏与各视图共享同一站点列表与当前站点，避免各视图各自硬编码 / 重复拉取。
 */
import { defineStore } from 'pinia';
import { fetchSites } from '../api.js';

const SITE_KEY = 'admin.siteKey'; // 后台顶栏与各视图共享的当前站点（持久化到本地）

export const useSiteStore = defineStore('site', {
  state: () => ({
    // 默认占位；接口返回后由 loadSites() 修正（单一数据源 /api/admin/sites）
    sites: [
      { key: 'grammar', name: '英语语法' },
    ],
    currentSite: 'grammar',
    loaded: false,
  }),
  getters: {
    siteName(state) {
      return state.sites.find(s => s.key === state.currentSite)?.name || state.currentSite;
    },
  },
  actions: {
    /** 拉取站点列表（一次缓存；删站后自动切到首个站点）；若本地记住的站点仍有效则沿用 */
    async loadSites() {
      const list = await fetchSites();
      if (list.length) {
        this.sites = list.map(s => ({ key: s.key, name: s.name }));
        let saved = null;
        try { saved = localStorage.getItem(SITE_KEY); } catch (_) {}
        if (saved && list.some(s => s.key === saved)) this.currentSite = saved;
        if (!list.some(s => s.key === this.currentSite)) this.currentSite = list[0].key;
        this.persist();
        this.loaded = true;
      }
      return this.sites;
    },
    /** 全局切站：只更新状态，各视图通过 watch(currentSite) 自行重载 */
    switchSite(key) {
      if (this.currentSite === key) return;
      this.currentSite = key;
      this.persist();
    },
    /** 把当前站点写入本地，供数据大屏等独立页面读取 */
    persist() {
      try { localStorage.setItem(SITE_KEY, this.currentSite); } catch (_) {}
    },
  },
});