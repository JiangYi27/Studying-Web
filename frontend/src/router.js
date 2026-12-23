import { createRouter, createWebHistory } from 'vue-router';
import { useUserStore } from '@/stores/userStore';
import { useSiteStore } from '@/stores/siteStore';
import { COURSE_MODULES, modulesForSite } from '@/data/courseModules';

const LoginView = () => import('@/pages/login/LoginView.vue');
const HomeView = () => import('@/pages/home/HomeView.vue');
const CourseView = () => import('@/pages/course/CourseView.vue');
const DashboardView = () => import('@/pages/dashboard/DashboardView.vue');
const ExtensionView = () => import('@/pages/extension/ExtensionView.vue');
const VocabularyView = () => import('@/pages/vocabulary/VocabularyView.vue');
const AiqaView = () => import('@/pages/aiqa/AiqaView.vue');
const RankingView = () => import('@/pages/ranking/RankingView.vue');
const BadgesView = () => import('@/pages/badges/BadgesView.vue');
const SettingsView = () => import('@/pages/settings/SettingsView.vue');
const MailboxView = () => import('@/pages/mailbox/MailboxView.vue');
const InboxView = () => import('@/pages/inbox/InboxView.vue');

const routes = [
  {
    path: '/login',
    name: 'login',
    component: LoginView,
  },
  {
    path: '/',
    component: () => import('@/shell/AppShell.vue'),
    children: [
      { path: '', redirect: '/home' },
      { path: 'home', name: 'home', component: HomeView },
      // 课程学习 = 多个互相独立的模块（语法 / 翻译），同一个 CourseView 组件，
      // 靠 meta.courseModule 区分；侧边栏只有一个「课程学习」入口，
      // 模块切换走课程页目录标题旁的切换器。路由表由 courseModules.js 生成，
      // 别再手写一条 —— 加模块只改 courseModules.js。
      // ⚠️ courseModule 的值必须与 knowledge/<site>/*/_meta.md 的 `module:` 字段一致
      //    （也等于 models/contentModel.js 的 DEFAULT_MODULE），对不上会筛出 0 章。
      ...COURSE_MODULES.map((m) => ({
        path: m.path.replace(/^\//, ''),
        name: m.routeName,
        component: CourseView,
        meta: { courseModule: m.module },
      })),
      { path: 'dashboard', name: 'dashboard', component: DashboardView },
      { path: 'extension', name: 'extension', component: ExtensionView },
      // 一分钟单词：词缀串联的短片式记忆，纯 SPA，普通账号可见（不进 ADMIN_ONLY_PATHS）
      { path: 'wordflash', name: 'wordflash', component: () => import('@/pages/wordflash/WordFlashView.vue') },
      { path: 'vocabulary', name: 'vocabulary', component: VocabularyView },
      { path: 'aiqa', name: 'aiqa', component: AiqaView },
      { path: 'ranking', name: 'ranking', component: RankingView },
      { path: 'badges', name: 'badges', component: BadgesView },
      { path: 'settings', name: 'settings', component: SettingsView },
      // 「外观」独立页：复用 SettingsView 的 only 模式，只渲染外观段
      // （照搬小程序 pages/appearance；设置页里只留一行入口）
      {
        path: 'appearance',
        name: 'appearance',
        component: () => import('@/pages/settings/SettingsView.vue'),
        props: { only: 'appearance' },
      },
      // 「学习」首页：手机端底部 tab 的落地页（照搬小程序 pages/course 的课程首页）
      { path: 'study', name: 'study', component: () => import('@/pages/course/StudyView.vue') },
      // 「我的」：手机端底部第 5 个 tab（照搬小程序 pages/me）；桌面也能直接访问
      { path: 'me', name: 'me', component: () => import('@/pages/me/MeView.vue') },
      { path: 'mailbox', name: 'mailbox', component: MailboxView },
      { path: 'inbox', name: 'inbox', component: InboxView },
      { path: 'ds', name: 'ds', component: () => import('@/pages/ds/DsView.vue') },
      { path: 'co', name: 'co', component: () => import('@/pages/co/CoView.vue') },
      { path: 'cn', name: 'cn', component: () => import('@/pages/cn/CnView.vue') },
      { path: 'os', name: 'os', component: () => import('@/pages/os/OsView.vue') },
      { path: 'kb', name: 'kb', component: () => import('@/pages/kb/KbView.vue') },
      { path: 'ctrain', name: 'ctrain', component: () => import('@/pages/ctrain/CTrainView.vue') },
      // 408 总目录：跨四个专栏的搜索/索引页（只读 @/408-catalog，没有静态讲次页）
      { path: '408', name: 'hub408', component: () => import('@/pages/hub408/Hub408View.vue') },
    ],
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior() {
    return { top: 0 };
  },
});

// 管理员专属页面：反馈信箱 /mailbox
const ADMIN_ONLY_PATHS = new Set(['/mailbox']);
// C 语言站授权页面：数据结构 /ds、计算机组成原理 /co、计算机网络 /cn、操作系统 /os、
// 计算机基础知识 /kb、408 总目录 /408、C编程训练 /ctrain
// 2026-12-02 起：管理员 或 账号已授权 clang 站点的学习者可访问（与服务端静态页守卫同口径）。
const CLANG_SITE_PATHS = new Set(['/ds', '/co', '/cn', '/os', '/kb', '/408', '/ctrain']);
// 首次导航时用户信息可能尚未加载，等 loadMe 完成后再判断
router.beforeEach(async (to) => {
  const isAdminOnly = ADMIN_ONLY_PATHS.has(to.path);
  const isClangPath = CLANG_SITE_PATHS.has(to.path);
  // 课程模块路由带着 meta.courseModule（语法 / 翻译 / C语言…）
  const courseModule = to.meta && to.meta.courseModule;
  if (!isAdminOnly && !isClangPath && !courseModule) return true;

  const userStore = useUserStore();
  const siteStore = useSiteStore();

  if (isAdminOnly) {
    if (!userStore.loaded) await userStore.loadMe();
    if (userStore.role !== '管理员') return '/home';
  }
  if (isClangPath && userStore.role !== '管理员') {
    // /me 的顶层 sites 是该账号可见站点；含 clang 即视为已授权
    let sites = siteStore.sites;
    if (!sites || !sites.length) {
      const me = await siteStore.loadUserSites();
      sites = (me && me.sites) || [];
    }
    if (!sites.some((s) => s && s.key === 'clang')) return '/home';
  }

  // 课程模块**必须属于当前站点**（2026-10-17 加 C 语言站点后）：
  // 站点 A 的路由不能在站点 B 里打开 —— 否则课程页会去 B 的内容目录里按 A 的模块名筛章节，
  // 结果是 0 章（页面看起来像"加载失败"）。落回当前站点自己的课程入口。
  if (courseModule) {
    if (!siteStore.loaded) {
      try { await siteStore.loadSiteConfig(); } catch (_) { /* 失败就按未知站点处理 */ }
    }
    const key = siteStore.siteKey;
    if (key) {
      const owner = COURSE_MODULES.find((m) => m.module === courseModule);
      if (owner && owner.site && owner.site !== key) {
        // 只在当前站点确实有这个模块时才跳过去；否则回首页（防止两边对不上时来回重定向）
        const mine = modulesForSite(key).find((m) => m.site === key);
        if (mine && mine.path !== to.path) return mine.path;
        return '/home';
      }
    }
  }
  return true;
});

export default router;