/**
 * 当前登录用户状态（Pinia）
 * 依赖后端 /api/auth/me；登出、改密码等走 authRouter 已有接口。
 */
import { defineStore } from 'pinia';
import http from '@/api/http';
import { useSiteStore } from './siteStore';

/** 默认头像：用户没上传过头像时统一用这张（2026-11-27 用户提供的 public/image/ui/default-avatar.png） */
export const DEFAULT_AVATAR = '/image/ui/default-avatar.png';

export const useUserStore = defineStore('user', {
  state: () => ({
    loaded: false,
    user: null, // { username, displayName, role, avatar }
    // VIP 摘要（来自 /api/auth/me 的 vip 字段）。判定在服务端，前端只消费。
    // { enabled, isAdmin, isVip, level, expiresAt, permanent, benefits, dailyExpCap, source }
    vip: null,
    /**
     * 档位生效摘要（来自 /api/auth/me 的 entitlements）。**前端门控唯一该读的口径** ——
     * 服务端已经把"总闸 / 管理员 / 单条停用"三层算完，前端别再用 vip.benefits 自己拼。
     * { isAdmin, isVip, vipEnabled, level, extensionFull, extensionPreviewRatio,
     *   courseHighlight, extFavorite, translationCourse, appearancePro, expCap,
     *   appearanceLock }  appearanceLock: null = 不锁；对象 = 强制这些颜色键的值
     */
    entitlements: null,
    unreadFeedbacks: 0, // 管理员专属：反馈信箱未读数（侧边栏角标）
    unreadMessages: 0,  // 站内私信未读数（头像菜单角标，所有账号可见）
  }),
  getters: {
    username: (s) => (s.user ? s.user.displayName || s.user.username : ''),
    role: (s) => (s.user ? s.user.role : ''),
    avatar: (s) => (s.user ? s.user.avatar || '' : ''),
    /** 渲染用头像：没设过就用默认图（不要把默认图写回 user.avatar，否则"是否自定义"就判断不出来了） */
    avatarSrc: (s) => (s.user && s.user.avatar) || DEFAULT_AVATAR,
    signature: (s) => (s.user ? s.user.signature || '' : ''),
    email: (s) => (s.user ? s.user.email || '' : ''),
    // 是否展示 VIP 标识：总闸关 = 概念消失（管理员也不例外，与"一键关掉整个功能"一致）
    isVip: (s) => !!(s.vip && s.vip.isVip && s.vip.enabled),
    isVipAdmin: (s) => !!(s.vip && s.vip.isAdmin),
    vipLabel: (s) => (s.vip && s.vip.isAdmin ? '管理员' : 'VIP'),
    /**
     * **权益是否可用** —— 必须与后端 `vipModel.hasBenefit()` 同口径：
     *   ① 配置开关优先：`vip.benefits[key] === false` → 该权益全站停用，管理员也不给；
     *   ② 管理员恒真；总闸关闭 = **全站免费**（人人可用）；
     *   ③ 其余人 = 总闸开 且 有生效授予。
     * ⚠️ 别用 `isVip` 来做门控：`isVip` 只表示"画不画徽章"，与权益无关。
     *    （两者混用会出现"前端锁着、接口却放行"的错位 —— 2026-10-10 踩过。）
     */
    hasBenefit: (s) => (key) => {
      const v = s.vip;
      if (!v) return false;
      if (!v.benefits || !v.benefits[key]) return false;
      if (v.isAdmin) return true;
      if (!v.enabled) return true;   // 总闸关 = 全站免费（后端同口径）
      return !!(v.isVip && v.enabled);
    },
    /** 总闸是否关闭（= 全站免费）。用于展示"全站免费中"，不要拿它当门控 */
    freeForAll: (s) => !!(s.vip && s.vip.enabled === false),
    /** 是否拥有**任意** VIP 权益（管理员 / 全站免费 / 生效中的 VIP） */
    hasVipBenefits: (s) => {
      const v = s.vip;
      if (!v) return false;
      if (v.isAdmin) return true;
      if (!v.enabled) return true;
      return !!v.isVip;
    },
    /**
     * 档位生效值（读 entitlements，**优先于** hasBenefit）。
     * ⚠️ entitlements 缺失（如旧会话/接口异常）时**按最保守处理**（返回 false），
     *    宁可多锁不可漏放 —— 与后端"判定失败一律按未授权"同一原则。
     */
    entitlement: (s) => (key) => {
      const e = s.entitlements;
      if (!e) return false;
      return !!e[key];
    },
    /** 普通档外观锁定对象（null = 不锁） */
    appearanceLock: (s) => (s.entitlements && s.entitlements.appearanceLock) || null,
    /** 拓展试读比例（1 = 全文） */
    extensionPreviewRatio: (s) => {
      const e = s.entitlements;
      if (e && typeof e.extensionPreviewRatio === 'number') return e.extensionPreviewRatio;
      return 0.2; // 兜底：拿不到就按 20% 试读，宁少不多
    },
  },
  actions: {
    /**
     * /api/auth/me 返回 { user:{...}, sites:[...], site, hasSite, vip }
     * 这里拆出 user + vip，并把可切换站点喂给 siteStore（顶栏站点切换用），避免重复请求。
     */
    async loadMe() {
      if (this.loaded) return this.user;
      try {
        const data = await http('/api/auth/me');
        this.user = data.user;
        this.vip = data.vip || null;
        this.entitlements = data.entitlements || null;
        const siteStore = useSiteStore();
        siteStore.sites = data.sites || [];
        this.loaded = true;
      } catch (e) {
        this.user = null;
        this.vip = null;
        this.entitlements = null;
      }
      return this.user;
    },
    // 更新个人资料（头像/昵称/签名），成功后更新本地 user
    async updateProfile(payload = {}) {
      const data = await http('/api/auth/me', { method: 'PATCH', body: payload });
      this.user = { ...(this.user || {}), ...data.user };
      return data.user;
    },
    // 管理员拉取反馈未读数（侧边栏角标）
    // skipAuthRedirect：角标是后台刷新，401 时绝不能把用户踢回登录页
    async loadUnreadFeedbacks() {
      try {
        const data = await http('/api/admin/system/stats', { skipAuthRedirect: true });
        this.unreadFeedbacks = (data.stats && data.stats.unreadFeedbacks) || 0;
      } catch (_) {
        this.unreadFeedbacks = 0;
      }
    },
    setUnreadFeedbacks(n) {
      this.unreadFeedbacks = Math.max(0, n || 0);
    },
    // 站内私信未读数（角标刷新是辅助信息，401 时不把用户踢回登录页）
    async loadUnreadMessages() {
      try {
        const data = await http('/api/messages/unread', { skipAuthRedirect: true });
        this.unreadMessages = Math.max(0, (data && data.unread) || 0);
      } catch (_) {
        this.unreadMessages = 0;
      }
    },
    setUnreadMessages(n) {
      this.unreadMessages = Math.max(0, n || 0);
    },
    async logout() {
      try { await http('/api/auth/logout', { method: 'POST' }); } catch (e) { /* ignore */ }
    },
  },
});