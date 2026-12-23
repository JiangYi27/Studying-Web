<script setup>
import { iconHref } from '@/lib/uiIcon';
import { ref, computed, onMounted, onBeforeUnmount, nextTick, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import AppSidebar from './AppSidebar.vue';
import OnboardingTour from './OnboardingTour.vue';
import NoticeModal from '@/components/NoticeModal.vue';
import FeedbackModal from '@/components/FeedbackModal.vue';
import { fetchUnseenNotices, markNoticeSeen } from '@/api/notices';
import FocusClock from '@/hud/FocusClock.vue';
import { useSiteStore } from '@/stores/siteStore';
import { useUserStore } from '@/stores/userStore';
import { loadCsrfToken } from '@/api/http';
import http from '@/api/http';
import { initPrefs } from '@/lib/userPrefs';
import { collectPrefs, applyTheme, setVipAppearance, setAppearanceLock, setSiteDefaults } from '@/lib/theme';
import { applyBackground } from '@/lib/bgWallpaper';
import { useExp } from '@/hud/exp';
import TierBadge from '@/hud/TierBadge.vue';
import { useNoise } from '@/hud/noise';
import { startStudyReminder, stopStudyReminder } from '@/lib/reminder';
import { startHeartbeat, stopHeartbeat } from '@/api/heartbeat';
import MobileTabBar from './MobileTabBar.vue';
import NetworkBanner from '@/pages/network/NetworkBanner.vue';
import SaveFailureHost from '@/pages/network/SaveFailureHost.vue';
import { COURSE_ROUTE_NAMES } from '@/data/courseModules';
import '@/hud/hud.css';

const router = useRouter();
const route = useRoute();
const siteStore = useSiteStore();
const userStore = useUserStore();
const exp = useExp();
const noise = useNoise();
// 管理员判断（角色值为中文，与 AppSidebar 保持一致）
const isAdmin = computed(() => userStore.role === '管理员');

// 备案条只出现在主页（法规只要求主页底部）；根路径重定向到 /home，这里一并兜住。
// 手机端整块由 CSS 隐藏，备案信息集中在「我的」页。
const showIcp = computed(() => route.path === '/home' || route.path === '/');

// ===== 新手引导（聚光灯：登录后只自动展示 1 次；可在设置中手动重看） =====
// 步骤按「先认识全站，再认识顶部小工具，最后账号与设置」的顺序排；
// 聚光灯靠 selector 找目标，找不到时组件会退化为居中的说明卡（手机端常见）。
const TOUR_LIMIT = 1;
const TOUR_STEPS = [
  {
    selector: '.shell-sidebar',
    mobileSelector: '.mtb-item[data-key="course"]',
    title: '功能入口',
    text: '学习入口按「学习知识 / 专升本刷题 / 日常工具 / 成就与系统」分组：课程学习、拓展知识、背单词、真题实训、任务清单、学习记录都在里面。电脑端在左侧栏，手机端在底部导航，点一下就能切换。',
    placement: 'right',
  },
  {
    selector: '.hm-hero-cta',
    title: '继续学习',
    text: '首页这块会记住你上次看到哪一节，点一下直接接着学。旁边的连击天数、等级、考试倒计时和已学小节数，一打开首页就能看到。',
    placement: 'bottom',
  },
  {
    selector: '.shell-hud .focus-clock-btn',
    // 手机端顶栏已把时钟换成徽章（2026-11-30），引导目标跟着换，别指一个被藏掉的按钮
    mobileSelector: '.shell-hud .exp-inline',
    title: '等级徽章与专注时钟',
    text: '顶栏这枚徽章是你的当前等级，点开能看到经验进度；电脑端点它旁边的时钟可以开始专注计时，时长会自动记进「学习记录」和首页的「今日学习」。',
    placement: 'bottom',
  },
  {
    selector: '.shell-hud .fullscreen-btn',
    title: '沉浸学习',
    text: '全屏会把侧边栏和页面装饰收起来，看长讲义或刷题时更专注；再点一次或按 Esc 就能退出。设备不支持全屏时这个按钮会自动隐藏。',
    placement: 'bottom',
  },
  {
    selector: '.shell-hud .noise-container .noise-music-btn',
    title: '背景音乐',
    text: '音符按钮打开音乐面板：播放 / 暂停、上下一首、音量调节都在里面，还能切环境音当白噪音。每个站点会记住上次播放的歌和音量，下次打开接着用。',
    placement: 'bottom',
  },
  {
    selector: '.feedback-btn',
    title: '意见反馈',
    text: '遇到按钮不好用、内容写错，或想要加新栏目，点这里提交反馈。回复会发到你的站内收件箱，头像上有红点时就说明有新信。',
    placement: 'bottom',
  },
  {
    selector: '.user-dropdown-btn',
    title: '个人中心',
    text: '头像菜单里能看到你的等级和经验进度，打开「个人设置」可以改昵称头像和学习偏好，收件箱有未读信会显示红点；退出登录也在这里。有多个站点时，还能在菜单下方直接切换。',
    placement: 'bottom',
  },
  {
    selector: '.nav-footer a[href="/settings"]',
    mobileSelector: '.mtb-item[data-key="me"]',
    title: '设置与个人中心',
    text: '主题配色、背景效果、字号等个性化选项都在设置里：电脑端在左下角，手机端从底部「我的」进入。想再看一遍这份引导，去「帮助 → 新手引导」点查看。',
    placement: 'right',
  },
];
const tourVisible = ref(false);
const tourManual = ref(false);
const tourPrefs = { count: 0, disabled: false };

// 本地键按登录账号隔离入口前缀，避免多个账号共用同一份引导次数/禁用标记
const tourStoragePrefix = () => {
  const u = userStore.user && userStore.user.username;
  return u ? `__${u}` : '';
};

async function loadTourPref() {
  const pre = tourStoragePrefix();
  let localSeen = 0;
  let localDisabled = false;
  try {
    localSeen = Number(localStorage.getItem('c_tour_seen' + pre)) || 0;
    localDisabled = localStorage.getItem('c_tour_disabled' + pre) === '1';
  } catch (_) { /* 隐私模式等场景忽略 */ }
  let cloud = { showCount: 0, disabled: false };
  try { cloud = (await http('/api/tour')) || cloud; } catch (_) { /* 离线也允许本地引导 */ }
  return {
    count: Math.max(localSeen, Number(cloud.showCount) || 0),
    disabled: localDisabled || !!cloud.disabled,
  };
}
async function saveTourPref(count, disabled) {
  const pre = tourStoragePrefix();
  try {
    localStorage.setItem('c_tour_seen' + pre, String(count));
    localStorage.setItem('c_tour_disabled' + pre, disabled ? '1' : '0');
  } catch (_) { /* ignore */ }
  try {
    await http('/api/tour', { method: 'POST', body: { showCount: count, disabled } });
  } catch (_) { /* 云端失败不影响本地 */ }
}

// 返回本次是否真的弹出了引导，供调用方决定后续动作（如接上更新公告）
async function maybeStartTour(manual = false) {
  if (tourVisible.value) return false;
  tourPrefs.count = 0;
  tourPrefs.disabled = false;
  const prefs = await loadTourPref();
  tourPrefs.count = prefs.count;
  tourPrefs.disabled = prefs.disabled;
  if (!manual) {
    if (prefs.disabled || prefs.count >= TOUR_LIMIT) return false;
    if (route.path !== '/home') return false; // 自动引导只在主页弹出
  }
  tourManual.value = manual;
  tourVisible.value = true;
  return true;
}

async function onTourFinish({ disabled }) {
  tourVisible.value = false;
  const nextCount = tourManual.value ? tourPrefs.count : tourPrefs.count + 1;
  const nextDisabled = tourManual.value ? (disabled ? true : tourPrefs.disabled) : disabled;
  await saveTourPref(nextCount, nextDisabled);
  if (disabled) showToast('已关闭自动引导，可在「设置 → 帮助 → 新手引导」中重新查看');
  openNoticeIfAny();
}

function onTourClose() {
  tourVisible.value = false;
  if (!tourManual.value) saveTourPref(tourPrefs.count + 1, tourPrefs.disabled);
  openNoticeIfAny();
}

// ===== 功能更新公告（管理后台下发，同一条只弹一次；见 @/api/notices.js） =====
const noticeOpen = ref(false);
const activeNotice = ref(null);
const noticeQueue = ref([]);
const noticeTotal = ref(0);
const noticeIndex = computed(() => Math.max(1, noticeTotal.value - noticeQueue.value.length + 1));

async function openNoticeIfAny() {
  if (noticeOpen.value) return;
  const list = await fetchUnseenNotices();
  if (!list.length) return;
  noticeQueue.value = list;
  noticeTotal.value = list.length;
  activeNotice.value = list[0];
  noticeOpen.value = true;
}

// 关闭当前这条：标记已读，若还有未读就接着展示下一条
function closeNotice() {
  markNoticeSeen(activeNotice.value);
  const rest = noticeQueue.value.slice(1);
  noticeQueue.value = rest;
  if (rest.length) {
    activeNotice.value = rest[0];
    return;
  }
  noticeOpen.value = false;
  activeNotice.value = null;
  noticeTotal.value = 0;
}

function onNoticeGo(to) {
  markNoticeSeen(activeNotice.value);
  noticeOpen.value = false;
  activeNotice.value = null;
  noticeQueue.value = [];
  noticeTotal.value = 0;
  if (to) router.push(to);
}

// 设置页手动触发：dispatch 'app:tour' 事件
function onTourRequest() {
  if (route.path !== '/home') {
    router.push('/home');
    const unwatch = watch(() => route.path, (p) => {
      if (p === '/home') {
        unwatch();
        setTimeout(() => maybeStartTour(true), 400);
      }
    });
  } else {
    maybeStartTour(true);
  }
}

// 简易 toast（提示：可在设置中找回引导）
const toastMsg = ref('');
let toastTimer = null;
function showToast(msg) {
  toastMsg.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastMsg.value = ''; }, 2600);
}

// 有独立侧边栏的页面：隐藏 AppShell 侧边栏，让内容区全宽
// ⚠️ 课程模块的所有路由都要列上（从 courseModules.js 取，别再手写死）——
//    漏一条的话翻译页会**带着外壳侧边栏**渲染，和语法页布局不一致。
const FULL_WIDTH_ROUTES = ['vocabulary', ...COURSE_ROUTE_NAMES, 'extension', 'mindmap', 'settings', 'ctrain', 'wordflash'];
const isFullWidthPage = computed(() => FULL_WIDTH_ROUTES.includes(route.name));

/* ===== 手机端骨架（≤900px） =====
 * 桌面用左侧边栏常驻；手机**没有侧边栏**（用户明确说用不上）——
 * 入口在底部 5 个 tab + 「我的」页的列表里（照搬小程序的信息架构）。
 * ⚠️ 断点与 AppShell 现有的 @media (max-width: 900px) 保持一致，别另起一个值。
 */
const MOBILE_BP = 900;
const isMobile = ref(typeof window !== 'undefined' && window.innerWidth <= MOBILE_BP);
function onResize() {
  isMobile.value = window.innerWidth <= MOBILE_BP;
}

// 学习提醒：页面存活期间，到点触发系统通知
let reminderPrefs = null;

// 点击 Logo / 品牌文字返回主页
function goHome() {
  router.push('/home');
}
// Logo 加载失败时隐藏图片（保留品牌文字）
function onLogoError(e) {
  e.target.style.display = 'none';
}

const focusRef = ref(null);
const noiseContainerRef = ref(null);
const focusOpen = () => focusRef.value && focusRef.value.open();

// 用户头像下拉菜单开合
// ⚠️ 面板 Teleport 到 body：.shell-header 自己带 backdrop-filter，会成为
// 「背景包含块」（backdrop root），面板若留在里面，它的 backdrop-filter 采样到的
// 只有顶栏那层半透明白底 —— 背后的彩色光斑一点都透不进来，玻璃直接退化成白板。
// 挪到 body 下采样到的才是真背景，才有 Day03 那种"能折射"的玻璃。
// 代价是要自己算位置（fixed + getBoundingClientRect），见 menuPos。
const userMenuOpen = ref(false);
const userBtnEl = ref(null);
const userMenuEl = ref(null);
const menuPos = ref({ top: 0, left: 0, width: 300 });
function toggleUserMenu() {
  if (userMenuOpen.value) { closeUserMenu(); return; }
  positionUserMenu();
  userMenuOpen.value = true;
  // 每次打开顺手刷新私信未读角标（管理员刚发完信，对方下次开菜单就能看到）
  userStore.loadUnreadMessages();
}
function openInbox() {
  userMenuOpen.value = false;
  router.push('/inbox');
}
function closeUserMenu() { userMenuOpen.value = false; }
function onDocClick() { if (userMenuOpen.value) closeUserMenu(); }
// 按压头像按钮的实际位置摆面板：右对齐按钮右缘，顶部留 10px 缝
function positionUserMenu() {
  const btn = userBtnEl.value;
  if (!btn) return;
  const r = btn.getBoundingClientRect();
  const w = Math.min(300, window.innerWidth - 24);
  menuPos.value = {
    top: r.bottom + 10,
    left: Math.max(12, r.right - w),
    width: w,
  };
}
// 页面滚动 / 缩放 / 顶栏高度变化时重新贴合（开着的时候才做，避免无谓的布局计算）
// 音乐面板开合 + 定位（Teleport 到 body 后必须自己算位置）
// ⚠️ 与头像面板同源的坑：面板若留在 .shell-header 里，顶栏的 backdrop-filter
// 会把它圈进同一个 backdrop root，它采样到的只是顶栏那层半透明白底，
// 背后的彩色光斑一点透不进来，玻璃就成了一块白板。
// 挪到 body 后要自己按按钮实际位置摆，并跟随滚动/缩放重新贴合。
const noisePanelRef = ref(null);
const noisePos = ref({ top: 0, left: 0 });
const PANEL_W = 320;
function positionNoisePanel() {
  const btn = noiseContainerRef.value;
  if (!btn) return;
  const r = btn.getBoundingClientRect();
  // 窄屏时按钮可能贴右边缘，面板要整体收进视口
  const w = Math.min(PANEL_W, window.innerWidth - 24);
  noisePos.value = {
    top: r.bottom + 8,
    left: Math.max(12, r.right - w),
  };
}
// 面板 Teleport 后不在 container 里，注册给 noise.js 让"点内部不关闭"能识别
watch(noisePanelRef, (el) => noise.registerNoisePanel(el), { immediate: true });
// 面板展开时（面板刚挂载/尺寸变化完）校正一次位置
watch(() => noise.state.showPanel, async (open) => {
  if (!open) return;
  await nextTick();
  positionNoisePanel();
});
function onViewportChange() {
  if (!userMenuOpen.value) positionNoisePanel();
}

// ===== 意见反馈（顶栏入口 + 全局弹窗） =====
const feedbackOpen = ref(false);
function openFeedback() { userMenuOpen.value = false; feedbackOpen.value = true; }
function onFeedbackSubmitted() { showToast('反馈已提交，感谢你的意见！'); }

// 退出登录
async function handleLogout() {
  try { await http('/api/auth/logout', { method: 'POST' }); } catch (_) { /* ignore */ }
  // SPA 不刷新，必须清掉 userStore 缓存（loaded/角色），
  // 否则换账号登录后 loadMe 短路返回旧角色，误触发管理员专属请求被 401 踢回登录页
  userStore.$reset();
  router.push('/login');
}

// 音乐按钮音符图标
const musicIconPath = 'M400-120q-66 0-113-47t-47-113q0-66 47-113t113-47q23 0 42.5 5.5T480-418v-422h240v160H560v400q0 66-47 113t-113 47Z';

// ===== 全屏按钮 =====
// 能力检测：仅当浏览器支持"对普通网页元素全屏"时才显示按钮。
// iOS Safari（iPhone/iPad）的 Fullscreen API 只对 video 生效，这里统一判定不支持并隐藏。
const fsSupported = (() =>
  typeof document !== 'undefined' &&
  (document.documentElement.requestFullscreen ||
    document.documentElement.webkitRequestFullscreen ||
    document.documentElement.mozRequestFullScreen))
();
const isFullscreen = ref(false);
async function toggleFullscreen() {
  const el = document.documentElement;
  const fsEl =
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.mozFullScreenElement ||
    null;
  try {
    if (fsEl) {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) await document.webkitExitFullscreen();
      else if (document.mozCancelFullScreen) await document.mozCancelFullScreen();
      return;
    }
    if (el.requestFullscreen) await el.requestFullscreen();
    else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
    else if (el.mozRequestFullScreen) await el.mozRequestFullScreen();
  } catch (_) { /* 用户拒绝或平台不支持：忽略，保持状态 */ }
}
// 监听系统级全屏状态（含按 Esc / F11 退出），同步按钮图标与 tooltip
function syncFullscreenState() {
  isFullscreen.value = !!(
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.mozFullScreenElement
  );
}
onMounted(() => document.addEventListener('fullscreenchange', syncFullscreenState));
onBeforeUnmount(() => document.removeEventListener('fullscreenchange', syncFullscreenState));

// ===== 经验详情弹窗 =====
const expDetailOpen = ref(false);
function openExpDetail() { expDetailOpen.value = true; }
function closeExpDetail() { expDetailOpen.value = false; }

// 进阶之路：一次只看一枚。打开面板时定位到当前等级，可用 ← → 或按钮/圆点切换。
const roadIndex = ref(0);
const roadTouched = ref(false); // 用户翻过页后，等级数据晚到就不再抢着跳回当前级
const roadCur = computed(() => exp.TIERS[roadIndex.value] || exp.TIERS[0]);
function goRoad(i) {
  roadTouched.value = true;
  roadIndex.value = Math.max(0, Math.min(exp.TIERS.length - 1, i));
}
function roadStep(d) { goRoad(roadIndex.value + d); }
// 数据可能在打开面板后才返回（网络慢时点徽章会先看到 1 级），此时仍未手动翻页就跟上真实等级
watch(() => exp.state.level, (lv) => {
  if (expDetailOpen.value && !roadTouched.value) {
    roadIndex.value = Math.max(0, Math.min(exp.TIERS.length - 1, lv - 1));
  }
});
function onExpKeydown(e) {
  if (e.key === 'Escape') closeExpDetail();
  else if (e.key === 'ArrowLeft') { e.preventDefault(); roadStep(-1); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); roadStep(1); }
}
watch(expDetailOpen, (v) => {
  if (v) {
    roadTouched.value = false;
    roadIndex.value = Math.max(0, Math.min(exp.TIERS.length - 1, exp.state.level - 1));
    document.addEventListener('keydown', onExpKeydown);
  } else {
    document.removeEventListener('keydown', onExpKeydown);
  }
});
onBeforeUnmount(() => document.removeEventListener('keydown', onExpKeydown));

// 距下一段位提示
const nextTier = computed(() => exp.TIERS.find((t) => t.min > exp.state.level) || null);

// 经验规则速查（与服务端 expModel 规则一致）
const EXP_RULES = [
  { icon: 'circle-check', label: '完成小节', amount: '+20' },
  { icon: 'sun', label: '每日首次学习', amount: '+12' },
  { icon: 'pen-nib', label: '每日首篇笔记', amount: '+8' },
  { icon: 'fire', label: '连续打卡加成', amount: '最高+45' },
];
// 流水来源 → 文案
function logLabel(e) {
  const map = { section: '完成小节', daily: '每日首次', streak: '打卡加成', note: '每日笔记' };
  return (e && e.label) || map[e && e.source] || '学习行为';
}
function fmtLogTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) {
    return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  }
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

const audioPlaying = computed(() => noise.state.isPlaying && !noise.state.muted);

// 按曲库分组过滤（音乐 / 环境音）
function tracksOf(group) {
  return noise.tracks.filter((t) => t.group === group);
}

async function applyUserTheme() {
  try {
    const data = await http('/api/user-data');
    const prefs = collectPrefs(data, siteStore.themeColor);
    applyTheme(prefs);
    applyBackground(prefs);
    exp.loadExp(data);
    // 学习提醒在页面存活期间生效
    stopStudyReminder();
    startStudyReminder(prefs.reminderTime, prefs.studyReminder);
  } catch (_) {
    const prefs = collectPrefs(null, siteStore.themeColor);
    applyTheme(prefs);
    applyBackground(prefs);
  }
}

async function bootstrapAll() {
  await loadCsrfToken();
  await Promise.all([userStore.loadMe(), siteStore.loadSiteConfig()]);
  // 未登录 → 跳转登录页
  if (!userStore.user) {
    router.replace('/login');
    return;
  }
  // 管理员：拉取反馈未读数（侧边栏信箱角标）
  if (userStore.role === '管理员') userStore.loadUnreadFeedbacks();
  // 站内私信未读角标（所有账号）
  userStore.loadUnreadMessages();
  // 段位文案跟随站点
  exp.setSite(siteStore.siteKey);
  // 每日经验上限的**初值**来自服务端 VIP 判定（/me 的 vip.dailyExpCap）。
  // 不设的话要等第一次获得经验才会被 expInfo 更新 —— 顶栏会先显示默认值（普通档）。
  if (userStore.vip && typeof userStore.vip.dailyExpCap === 'number') {
    exp.state.dailyCap = userStore.vip.dailyExpCap;
  }
  // VIP 专属外观的可用性也要在**应用主题之前**注入，否则普通账号会被渲染出 VIP 配色。
  // ⚠️ 用具体权益（appearancePro）而不是"是不是会员" —— 后台关掉这条权益就必须立刻失效
  //    （2026-10-10 修：以前只判 hasVipBenefits，开关关掉仍然开放）。
  setVipAppearance(userStore.hasBenefit('appearancePro'));
  // 普通档外观锁定（颜色类强制全白 + 中性灰蓝）也要在 applyUserTheme **之前**注入。
  // 服务端下发锁对象时（entitlements.appearanceLock），collectPrefs 会把这三类颜色偏好
  // 直接覆盖掉 —— 普通用户即便手动改过背景/欢迎区/主题色，渲染出来的仍是全白。
  setAppearanceLock(userStore.appearanceLock);
  // 站点默认外观（后台「外观设置」配的）同理，也必须在 applyUserTheme **之前**注入 ——
  // 否则还没自定义过的用户吃不到后台配的默认主题（会看到 theme.js 的代码默认）。
  // ⚠️ userStore / siteStore 都已在上面 await 完了，siteDefaults 一定就位。
  setSiteDefaults(siteStore.siteDefaults);
  // 站点 key 供音乐本地存储隔离；恢复上次播放、绑定首次手势恢复与点外关闭
  noise.init(siteStore.siteKey || 'grammar');
  noise.attachOutsideClose(noiseContainerRef.value);
  await applyUserTheme();
  // 新手引导：登录后首次进入主页自动展示（次数/禁用/路由判断在 maybeStartTour 内处理）
  // 引导没弹时才直接弹更新公告，避免两个浮层叠在一起
  setTimeout(async () => {
    const started = await maybeStartTour(false);
    if (!started) openNoticeIfAny();
  }, 900);
}

// 切换站点过渡动画
const showSiteTransition = ref(false);
async function switchSite(key) {
  showSiteTransition.value = true;
  try {
    await http('/api/auth/select', { method: 'POST', body: { site: key } });
    // 重新加载站点配置（主题色、logo、功能列表等全部刷新）
    await siteStore.loadSiteConfig();
    // 段位文案切换到新站点
    exp.setSite(siteStore.siteKey);
  } catch (_) {
    // 即使失败也尝试导航
  }
  setTimeout(() => {
    router.push('/home');
    showSiteTransition.value = false;
  }, 1500);
}

onMounted(() => {
  document.addEventListener('click', onDocClick);
  window.addEventListener('app:tour', onTourRequest);
  // 面板 Teleport 到 body 后脱离文档流，滚动态必须手动跟随按钮
  window.addEventListener('resize', onViewportChange);
  window.addEventListener('scroll', onViewportChange, true);
  // 手机/桌面骨架切换（侧栏抽屉 ↔ 常驻侧栏）
  window.addEventListener('resize', onResize);
  bootstrapAll();
  // 跨设备偏好：启动时从云端补齐本地（换设备后「上次看的模块 / 拓展读到哪篇 /
  // 背单词版式 / 白噪音设置 / 公告已读」能接着用）。
  // 不在 —— 它不影响首屏；内部已 try/catch，失败就继续用本地那份。
  initPrefs();
  // 在线心跳：只要用户在应用里（已登录），每 60 秒向后端打一次点。
  // 后台「当前在线」读它 —— 与学习行为解耦，开着站点就算在线。
  startHeartbeat();
});
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick);
  window.removeEventListener('app:tour', onTourRequest);
  window.removeEventListener('resize', onViewportChange);
  window.removeEventListener('scroll', onViewportChange, true);
  window.removeEventListener('resize', onResize);
  // 面板 el 还给 noise.js，避免残留指向已卸载的节点
  noise.registerNoisePanel(null);
  stopStudyReminder();
  stopHeartbeat();
});
</script>

<template>
  <div class="app-shell">
    <!-- 粒子动态背景由 bgWallpaper.js 创建并常驻 body：登录过渡视频期间就会预热，
         进主页直接复用同一个 iframe，在这里不要再渲染一份（同 id 会重复且丢掉预热）。 -->
    <!-- 背景彩色光斑：给玻璃提供可折射的细节。没有它，backdrop-filter 模糊一块
         纯色等于没模糊，玻璃就退化成「半透明白板」。由 html.has-blob-bg 控制显隐，
         颜色取自各 bg-* 板声明的 --bg-blob-1/2/3。 -->
    <div id="shellBgBlobs" aria-hidden="true"><i></i><i></i><i></i></div>

    <!-- 顶栏：全宽横条，横跨侧边栏与内容区，不随内容变化 -->
    <header class="shell-header">
      <div class="top-left">
        <img class="shell-logo" :src="siteStore.logo" alt="Logo" width="36" height="36"
          @click="goHome" style="cursor:pointer"
          @error="onLogoError">
        <span class="shell-brand" @click="goHome" style="cursor:pointer">{{ siteStore.logoText }}</span>
      </div>

        <div class="shell-hud">
          <!-- 顶栏只留一枚徽章：无底色、无经验条。悬停会有专属光环效果 -->
          <button
            class="exp-inline"
            :style="{ '--lv-glow': exp.tier.color, '--lv-center': exp.tier.center }"
            :title="`Lv.${exp.state.level} · ${exp.tier.name} — 点击查看等级详情`"
            @click="openExpDetail"
          >
            <TierBadge :level="exp.state.level" :size="48" class="exp-tier-badge" :class="{ 'level-up-pulse': exp.state.pulsing }" />
          </button>

          <!-- +N 经验浮条 -->
          <Transition name="exp-gain-fade">
            <div v-if="exp.state.gain" class="exp-gain-pop">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-bolt"/></svg> +{{ exp.state.gain.amount }}
              <span v-if="exp.state.gain.label" class="exp-gain-label">{{ exp.state.gain.label }}</span>
            </div>
          </Transition>

          <!-- 专注时钟 -->
          <button class="noise-music-btn focus-clock-btn" title="专注时钟" @click="focusOpen">
            <svg class="ui-svg" style="position:relative;z-index:2;" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clock"/></svg>
          </button>

          <!-- 全屏切换（不支持 Fullscreen API 的环境自动隐藏，如 iOS Safari） -->
          <button
            v-if="fsSupported"
            class="noise-music-btn fullscreen-btn"
            :class="{ 'is-in-fullscreen': isFullscreen }"
            :title="isFullscreen ? '退出全屏' : '全屏'"
            @click="toggleFullscreen"
          >
            <svg class="ui-svg" style="position:relative;z-index:2;" aria-hidden="true"><use :href="iconHref(isFullscreen ? 'compress' : 'expand')"/></svg>
          </button>

          <!-- 背景音乐 -->
          <div ref="noiseContainerRef" class="noise-container">
            <button
              class="noise-music-btn"
              :class="{ playing: audioPlaying }"
              title="背景音乐"
              @click="noise.toggle()"
            >
              <svg class="noise-music-icon" xmlns="http://www.w3.org/2000/svg" height="20px"
                viewBox="0 -960 960 960" width="20px" fill="currentColor">
                <path :d="musicIconPath" />
              </svg>
              <div class="noise-music-ring"></div>
            </button>
          </div>

          <!-- 音乐面板：Teleport 到 body，理由同头像个人中心面板 ——
               顶栏自带 backdrop-filter，面板留在里面就成了嵌套 backdrop root，
               采样不到背后的彩色光斑，玻璃会退化成一块白板。 -->
          <Teleport to="body">
            <div
              v-if="noise.state.showPanel"
              ref="noisePanelRef"
              class="noise-panel"
              :style="{ top: noisePos.top + 'px', left: noisePos.left + 'px' }"
            >
              <div class="noise-panel-header">
                <span>背景音乐</span>
                <div class="noise-panel-actions">
                  <button class="noise-hd-btn" :class="{ 'is-active': audioPlaying }" title="播放 / 暂停"
                    @click="noise.togglePlay()">
                    <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(audioPlaying ? 'pause' : 'play')"/></svg>
                  </button>
                  <button class="noise-hd-btn" :class="{ 'is-active': noise.state.muted }" title="静音"
                    @click="noise.toggleMute()">
                    <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(noise.state.muted ? 'volume-xmark' : 'volume-high')"/></svg>
                  </button>
                  <button class="noise-hd-btn" title="关闭音乐" @click="noise.stopTrack()">
                    <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-stop"/></svg>
                  </button>
                </div>
              </div>

              <!-- 进度条 -->
              <div class="noise-progress">
                <span class="noise-time">{{ noise.fmtTime(noise.state.currentTime) }}</span>
                <input type="range" class="noise-progress-bar" min="0" step="0.5"
                  :max="noise.state.duration || 0" :value="noise.state.currentTime"
                  :disabled="!noise.state.type"
                  @input="noise.seek($event.target.value)">
                <span class="noise-time">{{ noise.fmtTime(noise.state.duration) }}</span>
              </div>

              <!-- 曲库（音乐 / 环境音分组） -->
              <div class="noise-song-list">
                <template v-for="g in noise.groups" :key="g.key">
                  <div v-if="tracksOf(g.key).length" class="noise-song-group">{{ g.label }}</div>
                  <button
                    v-for="t in tracksOf(g.key)"
                    :key="t.id"
                    type="button"
                    class="noise-song-item"
                    :class="{
                      active: noise.state.type === t.id,
                      'playing-now': noise.state.type === t.id && audioPlaying,
                    }"
                    @click="noise.selectSetting(t.id)"
                  >
                    <span class="song-state">
                      <svg class="ui-svg" v-if="noise.state.type === t.id && audioPlaying" aria-hidden="true"><use href="/icons/nav-icons.svg#i-volume-high"/></svg>
                    </span>
                    <span>{{ t.name }}</span>
                  </button>
                </template>
              </div>

              <!-- 控制行 -->
              <div class="noise-controls-row">
                <button class="noise-ctrl-btn" title="上一首" @click="noise.prevTrack()">
                  <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-backward-step"/></svg>
                </button>
                <button class="noise-ctrl-btn" :class="{ 'is-playing': audioPlaying }" title="播放 / 暂停"
                  @click="noise.togglePlay()">
                  <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(audioPlaying ? 'pause' : 'play')"/></svg>
                </button>
                <button class="noise-ctrl-btn" title="下一首" @click="noise.nextTrack()">
                  <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-forward-step"/></svg>
                </button>
                <button
                  class="noise-ctrl-btn"
                  :class="{ 'loop-on': noise.state.loopMode !== 'off', 'loop-one': noise.state.loopMode === 'one' }"
                  :title="noise.loopLabel()" @click="noise.cycleLoop()">
                  <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-repeat"/></svg>
                  <span v-if="noise.state.loopMode === 'one'" class="loop-one-badge">1</span>
                </button>
                <div class="noise-volume-row">
                  <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(noise.state.muted ? 'volume-xmark' : 'volume-high')"/></svg>
                  <input type="range" min="0" max="1" step="0.05"
                    :value="noise.state.volume"
                    @input="noise.setVolume($event.target.value)">
                </div>
              </div>
              <div class="noise-status" :class="{ playing: audioPlaying }">{{ noise.state.status }}</div>
            </div>
          </Teleport>

          <!-- 意见反馈 -->
          <button type="button" class="feedback-btn" title="意见反馈" aria-label="意见反馈" @click="openFeedback">
            <svg class="feedback-ic" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" aria-hidden="true">
              <path d="M5 3h14a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-4.6L9 21.6V18H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm5.7 3h2.6v5.4h-2.6V6Zm0 6.8h2.6v2.4h-2.6v-2.4Z"/>
            </svg>
            <span class="feedback-tx">反馈</span>
          </button>

          <!-- 用户头像下拉菜单（个人中心） -->
          <div class="user-dropdown" @click.stop>
            <button
              ref="userBtnEl"
              class="user-dropdown-btn"
              :class="{ 'menu-open': userMenuOpen, vip: userStore.isVip }"
              :title="userStore.isVip ? (userStore.vipLabel === '管理员' ? '管理员（豁免会员限制）' : 'VIP 会员') : '个人中心'"
              aria-expanded="false"
              @click="toggleUserMenu"
            >
              <!-- 没上传头像时用默认图（userStore.avatarSrc）；图片挂了才退回图标。
                   :key 绑定 avatarSrc：onerror 会把 display 写成 none，不重建元素的话
                   换头像后 style 还在，新图永远不显示（要刷新页面才恢复）。 -->
              <img :key="userStore.avatarSrc" :src="userStore.avatarSrc" alt="头像" class="user-avatar"
                onerror="this.style.display='none'; this.nextElementSibling.style.display='flex'">
              <svg class="ui-svg user-avatar-fallback" style="display:none" aria-hidden="true"><use href="/icons/nav-icons.svg#i-user"/></svg>
              <span class="user-online-dot"></span>
            </button>
          </div>
        </div>
    </header>

    <!-- 全局网络状态横幅：固定在顶栏下方，断网时告诉用户「正在自动重试」并给出刷新入口。
         不参与 shell-body 布局，所以不会挤压内容，也不会盖住手机底部 tab bar。 -->
    <NetworkBanner />

    <!-- 保存失败汇总提示：任一页面云端保存失败都会在这里汇总并可一键重试 -->
    <SaveFailureHost />

    <!-- 个人中心面板：Teleport 到 body，脱离顶栏的 backdrop-filter 包含块，
         backdrop-filter 才采样得到真正的页面背景（否则玻璃退化成白板）。 -->
    <Teleport to="body">
      <div
        v-if="userMenuOpen"
        ref="userMenuEl"
        class="user-dropdown-menu show"
        :style="{ top: menuPos.top + 'px', left: menuPos.left + 'px', width: menuPos.width + 'px' }"
        @click.stop
      >
              <!-- 身份卡 -->
              <div class="udm-profile">
                <div class="udm-avatar-wrap">
                  <img :key="userStore.avatarSrc" :src="userStore.avatarSrc" alt="头像" class="udm-avatar"
                    onerror="this.style.display='none'; this.nextElementSibling.style.display='flex'">
                  <svg class="ui-svg udm-avatar-fallback" style="display:none" aria-hidden="true"><use href="/icons/nav-icons.svg#i-user"/></svg>
                  <span class="udm-level-badge">Lv.{{ exp.state.level }}</span>
                </div>
                <div class="udm-meta">
                  <span class="udm-name">
                    {{ userStore.username || '学习者' }}
                    <em v-if="userStore.isVip" class="udm-vip-tag">
                      <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-crown"/></svg>{{ userStore.vipLabel }}
                    </em>
                  </span>
                  <span class="udm-mail"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-mail"/></svg>{{ userStore.email || '未绑定邮箱' }}</span>
                </div>
              </div>

              <!-- 经验进度（点击查看详情） -->
              <div class="udm-exp" title="点击查看经验详情" @click="openExpDetail">
                <div class="udm-exp-head">
                  <span class="udm-exp-label"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-bolt"/></svg> 当前经验</span>
                  <span class="udm-exp-num">{{ exp.isMax ? 'MAX' : `${exp.state.exp} / ${exp.expNeed}` }}</span>
                </div>
                <div class="udm-exp-track"><div class="udm-exp-fill" :style="{ width: exp.expPct + '%' }"></div></div>
              </div>

              <!-- 功能项 -->
              <div class="udm-body">
                <!-- 手机端顶栏的时钟换成了徽章，专注时钟入口挪到这里，避免功能静默消失 -->
                <button v-if="isMobile" class="udm-item" @click="closeUserMenu(); focusOpen()">
                  <span class="udm-ic"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clock"/></svg></span>
                  <span class="udm-tx"><b>专注时钟</b><small>开始计时，自动记进学习时长</small></span>
                  <svg class="ui-svg udm-arrow" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg>
                </button>
                <button class="udm-item" @click="router.push('/settings')">
                  <span class="udm-ic"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-settings"/></svg></span>
                  <span class="udm-tx"><b>个人设置</b><small>账号、外观、学习偏好</small></span>
                  <svg class="ui-svg udm-arrow" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg>
                </button>
                <button class="udm-item" @click="openInbox">
                  <span class="udm-ic accent"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-mail"/></svg></span>
                  <span class="udm-tx"><b>收件箱</b><small>查看管理员发来的信件</small></span>
                  <em v-if="userStore.unreadMessages > 0" class="udm-badge">{{ userStore.unreadMessages > 99 ? '99+' : userStore.unreadMessages }}</em>
                  <svg class="ui-svg udm-arrow" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg>
                </button>
                <button v-if="isAdmin" class="udm-item" @click="router.push('/mailbox')">
                  <span class="udm-ic admin"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-inbox"/></svg></span>
                  <span class="udm-tx"><b>反馈信箱</b><small>查看用户意见与反馈</small></span>
                  <em v-if="userStore.unreadFeedbacks > 0" class="udm-badge">{{ userStore.unreadFeedbacks > 99 ? '99+' : userStore.unreadFeedbacks }}</em>
                  <svg class="ui-svg udm-arrow" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg>
                </button>
              </div>

              <!-- 切换站点（仅多个站点可选时显示） -->
              <div v-if="siteStore.sites.length > 1" class="udm-section">
                <div class="udm-section-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-globe"/></svg> 切换站点</div>
                <button
                  v-for="s in siteStore.sites"
                  :key="s.key"
                  class="udm-site"
                  :class="{ active: s.key === siteStore.siteKey }"
                  @click="switchSite(s.key)"
                >
                  <svg class="ui-svg site-dot" aria-hidden="true"><use :href="iconHref('site-dot-' + s.key)"/></svg>
                  <span class="site-name">{{ s.name }}</span>
                  <svg class="ui-svg site-check" v-if="s.key === siteStore.siteKey" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg>
                </button>
              </div>

              <!-- 退出登录 -->
              <button class="udm-logout" @click="handleLogout">
                <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-right-from-bracket"/></svg>退出登录
              </button>
      </div>
    </Teleport>

    <!-- 主体：左侧边栏 + 右侧内容 -->
    <div class="shell-body">
      <!-- 手机端不再有侧边栏（用户明确说用不上）：入口全在底部 tab 与「我的」页 -->
      <aside
        v-if="!isMobile && !isFullWidthPage"
        class="shell-sidebar"
        :class="{ collapsed: siteStore.sidebarCollapsed }"
      >
        <AppSidebar :collapsed="siteStore.sidebarCollapsed" />
        <button
          class="sidebar-collapse-btn"
          :title="siteStore.sidebarCollapsed ? '展开侧边栏' : '收起侧边栏'"
          @click="siteStore.toggleSidebar()"
        >
          <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(siteStore.sidebarCollapsed ? 'chevron-right' : 'chevron-left')"/></svg>
        </button>
      </aside>

      <main class="shell-content" :class="{ 'shell-content-full': isFullWidthPage }">
        <router-view />
        <!-- 备案条放进滚动内容末尾：桌面全站每页都有，但不再 fixed 常驻占视口。
             法规要求「主页底部中央 + 可查询链接」，这些要素原样保留。 -->
        <div v-if="showIcp" class="app-icp">
          <img class="app-icp-icon" src="/image/beian/icp.png" alt="ICP备案图标" />
          <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener">赣ICP备2026020554号</a>
          <!-- 公安备案徽标自托管：外链在 no-referrer 策略下会被 ORB 拦截（破图） -->
          <img class="app-icp-icon" src="/image/beian/mps.png" alt="公安备案图标" />
          <a href="https://beian.mps.gov.cn/#/query/webSearch?code=36073102000247" target="_blank" rel="noopener">赣公网安备36073102000247号</a>
        </div>
      </main>
    </div>

    <!-- 手机端底部导航（桌面 display:none，不占位） -->
    <MobileTabBar />

    <!-- 右下角音乐可视化 -->
    <div v-if="audioPlaying" class="music-visualizer">
      <svg width="100" height="100" viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <mask id="clipping">
            <polygon points="0,0 100,0 100,100 0,100" fill="black"></polygon>
            <polygon points="25,25 75,25 50,75" fill="white"></polygon>
            <polygon points="50,25 75,75 25,75" fill="white"></polygon>
            <polygon points="35,35 65,35 50,65" fill="white"></polygon>
            <polygon points="35,35 65,35 50,65" fill="white"></polygon>
            <polygon points="35,35 65,35 50,65" fill="white"></polygon>
            <polygon points="35,35 65,35 50,65" fill="white"></polygon>
          </mask>
        </defs>
      </svg>
      <div class="box"></div>
    </div>

    <FocusClock ref="focusRef" />

    <!-- 新手引导（聚光灯 + 箭头；自动仅 1 次，设置里可手动重看） -->
    <OnboardingTour
      :visible="tourVisible"
      :steps="TOUR_STEPS"
      @finish="onTourFinish"
      @close="onTourClose"
    />

    <!-- 功能更新公告弹窗（后台下发，多条未读依次展示） -->
    <NoticeModal
      :visible="noticeOpen"
      :notice="activeNotice"
      :index="noticeIndex"
      :total="noticeTotal"
      @close="closeNotice"
      @go="onNoticeGo"
    />

    <!-- 意见反馈弹窗 -->
    <FeedbackModal
      :visible="feedbackOpen"
      @close="feedbackOpen = false"
      @submitted="onFeedbackSubmitted"
    />
  </div>

  <!-- 全局提示 toast -->
  <Teleport to="body">
    <Transition name="tour-toast">
      <div v-if="toastMsg" class="app-toast">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check-circle"/></svg>{{ toastMsg }}
      </div>
    </Transition>
  </Teleport>

  <!-- 切换站点过渡动画 -->
  <div v-if="showSiteTransition" class="site-transition-mask">
    <div class="boxes">
      <div class="box">
        <div></div><div></div><div></div><div></div>
      </div>
      <div class="box">
        <div></div><div></div><div></div><div></div>
      </div>
      <div class="box">
        <div></div><div></div><div></div><div></div>
      </div>
      <div class="box">
        <div></div><div></div><div></div><div></div>
      </div>
    </div>
  </div>

  <!-- 经验详情弹窗（Teleport 到 body，脱离壳层 backdrop-filter 包含块） -->
  <Teleport to="body">
    <div v-if="expDetailOpen" class="exp-modal-mask" @click.self="closeExpDetail">
      <div class="exp-modal">
        <button class="exp-modal-close" @click="closeExpDetail"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>

        <!-- 英雄区：左上角大徽章（160px，数字按 .lg 档放大到 35px）+ 称号与寓意 -->
        <div class="exp-hero" :style="{ '--lv-color': exp.tier.color, '--lv-center': exp.tier.center }">
          <div class="exp-hero-halo"></div>
          <TierBadge :level="exp.state.level" :size="160" class="exp-hero-badge" />
          <div class="exp-hero-info">
            <div class="exp-hero-eyebrow">LV.{{ String(exp.state.level).padStart(2, '0') }} <span>/ 10</span></div>
            <div class="exp-hero-title">{{ exp.tier.name }}</div>
            <div class="exp-hero-meaning">{{ exp.tier.meaning }}</div>
            <div class="exp-hero-foot">
              <span class="exp-hero-chip">Lv.{{ exp.state.level }}</span>
              <span v-if="exp.isMax" class="exp-hero-max">已达最高等级</span>
              <span v-else class="exp-hero-next">下一阶 · {{ nextTier.name }}</span>
            </div>
          </div>
        </div>

        <!-- 当前等级进度 -->
        <div class="exp-modal-sec">
          <div class="exp-modal-sec-title">
            <span>当前等级进度</span>
            <span class="exp-modal-sec-val">{{ exp.isMax ? 'MAX' : `${exp.state.exp} / ${exp.expNeed}` }}</span>
          </div>
          <div class="exp-modal-track"><div class="exp-modal-fill" :style="{ width: exp.expPct + '%' }"></div></div>
          <div class="exp-level-ticks">
            <span v-for="n in exp.TIERS.length" :key="n" :class="{ on: n <= exp.state.level, cur: n === exp.state.level }"></span>
          </div>
          <div v-if="nextTier" class="exp-modal-next">
            距离下一等级 <b>Lv.{{ nextTier.min }} · {{ nextTier.name }}</b> 还需 {{ exp.expNeed - exp.state.exp }} 经验
          </div>
          <div v-else class="exp-modal-next">已站在最顶端 · {{ exp.TIERS[exp.TIERS.length - 1].name }}</div>
        </div>

        <!-- 进阶之路：一次只显示一枚，可前后翻看，全部保留原本颜色 -->
        <div class="exp-modal-sec exp-road-sec">
          <div class="exp-modal-sec-title">
            <span>进阶之路</span>
            <span class="exp-modal-sec-val">{{ String(roadIndex + 1).padStart(2, '0') }} / {{ String(exp.TIERS.length).padStart(2, '0') }}</span>
          </div>
          <div class="exp-road" :style="{ '--road-color': roadCur.color, '--road-center': roadCur.center }">
            <button class="exp-road-nav" :disabled="roadIndex === 0" title="上一个（←）" @click="roadStep(-1)">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-left"/></svg>
            </button>
            <div :key="roadCur.level" class="exp-road-stage">
              <TierBadge :level="roadCur.level" :size="96" class="exp-road-badge" />
              <div class="exp-road-info">
                <div class="exp-road-name">Lv.{{ String(roadCur.level).padStart(2, '0') }} · {{ roadCur.name }}</div>
                <div class="exp-road-meaning">{{ roadCur.meaning }}</div>
                <div class="exp-road-tags">
                  <span>{{ roadCur.mat }}</span>
                  <span>{{ roadCur.gem }}</span>
                </div>
              </div>
            </div>
            <button class="exp-road-nav" :disabled="roadIndex === exp.TIERS.length - 1" title="下一个（→）" @click="roadStep(1)">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg>
            </button>
          </div>
          <div class="exp-road-dots">
            <button
              v-for="(t, i) in exp.TIERS"
              :key="t.level"
              class="exp-road-dot"
              :class="{ on: i === roadIndex, mine: t.level === exp.state.level }"
              :style="{ '--dot-color': t.color }"
              :title="`Lv.${t.level} · ${t.name}`"
              @click="goRoad(i)"
            ></button>
          </div>
        </div>

        <!-- 今日获得 + 经验规则 -->
        <div class="exp-modal-sec">
          <div class="exp-modal-sec-title">
            <span>今日经验</span>
            <span class="exp-modal-sec-val">{{ exp.state.todayGained }} / {{ exp.state.dailyCap }}</span>
          </div>
          <div class="exp-rules">
            <div v-for="r in EXP_RULES" :key="r.label" class="exp-rule">
              <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(r.icon)"/></svg>
              <span class="exp-rule-lbl">{{ r.label }}</span>
              <span class="exp-rule-amt">{{ r.amount }}</span>
            </div>
          </div>
        </div>

        <!-- 最近流水 -->
        <div v-if="exp.state.expLog.length" class="exp-modal-sec">
          <div class="exp-modal-sec-title"><span>最近记录</span></div>
          <div class="exp-log">
            <div v-for="(e, i) in exp.state.expLog.slice(0, 6)" :key="i" class="exp-log-item">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-bolt"/></svg>
              <span class="exp-log-lbl">{{ logLabel(e) }}</span>
              <span class="exp-log-time">{{ fmtLogTime(e.ts) }}</span>
              <span class="exp-log-amt">+{{ e.amount }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>

  <!-- 升级庆祝浮层 -->
  <Teleport to="body">
    <Transition name="lvlup-fade">
      <div v-if="exp.state.levelUpInfo" class="lvlup-mask" @click="exp.state.levelUpInfo = null">
        <div class="lvlup-card">
          <div class="lvlup-rays"></div>
          <TierBadge :level="exp.state.levelUpInfo.to" :size="160" class="lvlup-badge" />
          <div class="lvlup-title">等级提升！</div>
          <div class="lvlup-sub">
            Lv.{{ exp.state.levelUpInfo.from }} <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-right"/></svg> Lv.{{ exp.state.levelUpInfo.to }}
          </div>
          <div class="lvlup-tier">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-crown"/></svg> {{ exp.state.levelUpInfo.tier.name }}
          </div>
          <div class="lvlup-hint">点击任意处继续</div>
        </div>
      </div>
    </Transition>
  </Teleport>

  <!-- 全局「回到顶部」按钮 -->
  <BackToTop />
</template>

<style scoped>
.app-shell {
  display: flex;
  flex-direction: column; /* 顶栏在上，主体在下 */
  height: 100vh;
  width: 100%;
  overflow: hidden;
  font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
}
.shell-body {
  flex: 1;
  display: flex;
  min-height: 0;
  overflow: hidden;
}
.shell-sidebar {
  flex: 0 0 auto;
  width: var(--sidebar-width, 240px);
  transition: width var(--transition-smooth, 0.35s);
  /* 与顶栏同一套「真玻璃」锁定组（--fz-*），保证两片的模糊/底色完全一致，
   * 拼在一起才像一整块玻璃被切成两块，而不是两种材质。 */
  background: var(--fz-bg);
  backdrop-filter: var(--fz-blur);
  -webkit-backdrop-filter: var(--fz-blur);
  border-right: 1px solid var(--fz-border);
  box-shadow: var(--fz-inset), 1px 0 24px rgba(120, 130, 200, 0.06);
  position: relative;
  z-index: 50;
  overflow: visible;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
}
.shell-sidebar.collapsed { width: var(--sidebar-collapsed-width, 60px); }

/* 侧边栏折叠按钮（复刻原版） */
.site-transition-mask {
  position: fixed;
  inset: 0;
  z-index: 99999;
  background: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
}

.sidebar-collapse-btn {
  position: absolute;
  top: 519px;
  right: -14px;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 1.5px solid var(--glass-border);
  background: var(--glass-bg-strong);
  backdrop-filter: var(--glass-blur);
  -webkit-backdrop-filter: var(--glass-blur);
  color: var(--text-secondary);
  cursor: pointer;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.7rem;
  transition: all var(--transition-fast, 0.15s);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}
.sidebar-collapse-btn:hover {
  background: var(--accent);
  color: #fff;
  border-color: var(--accent);
  transform: scale(1.1);
  box-shadow: 0 4px 12px rgba(var(--accent-rgb), 0.3);
}
.shell-sidebar.collapsed .sidebar-collapse-btn {
  right: 50%;
  transform: translateX(50%);
}
.shell-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: var(--topbar-height, 56px);
  padding: 0 20px;
  border-bottom: 1px solid var(--fz-border);
  /* 顶栏自身也是 Day03 的 .glass：底色低 alpha + 厚模糊。
   * 它同时是**整条顶栏的 backdrop root** —— 里面那些按钮的 backdrop-filter
   * 采样的是顶栏这层半透明底色，透不到背后的色斑。所以顶栏底色压得越实，
   * 按钮的玻璃就越像白板；这层也用 0.55 是刻意的，别看"不够白"就调高。 */
  background: var(--fz-bg);
  backdrop-filter: var(--fz-blur);
  -webkit-backdrop-filter: var(--fz-blur);
  box-shadow: var(--fz-inset), 0 1px 12px rgba(120, 130, 200, 0.08);
  z-index: 100;
  flex-shrink: 0;
}
.top-left { display: flex; align-items: center; gap: 12px; flex-shrink: 0; }
.shell-logo {
  width: 36px; height: 36px;
  border-radius: var(--radius-sm, 10px);
  object-fit: cover;
}
.shell-brand {
  font-weight: 700;
  font-size: 26px;
  line-height: 1;
  color: var(--text-primary);
  letter-spacing: -0.3px;
  white-space: nowrap;
}
.shell-hud { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
/* 顶栏意见反馈：玻璃胶囊（图标 + 文字），比纯图标更容易认出用途。
   与右侧那批按钮同一套「真玻璃」锁定组（--fz-*），全站顶栏质感统一，
   且不被「界面透明度 / 磨砂质感」两个滑块改写。 */
.feedback-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 38px;
  padding: 0 14px;
  border-radius: 19px;
  background: var(--fz-bg);
  border: 1px solid transparent;
  color: var(--text-secondary, #3a4454);
  box-shadow: var(--fz-inset), var(--fz-shadow);
  backdrop-filter: var(--fz-blur);
  -webkit-backdrop-filter: var(--fz-blur);
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  flex-shrink: 0;
  transition: transform 0.2s, box-shadow 0.2s, color 0.2s, background 0.2s, backdrop-filter 0.2s;
}
/* 与圆形按钮同一套玻璃语言：不描边，靠模糊/高光/阴影抬起 */
.feedback-btn:hover {
  transform: translateY(-2px);
  color: var(--text-primary, #1f2329);
  background: var(--fz-bg-glass-hover);
  backdrop-filter: var(--fz-blur-glass-hover);
  -webkit-backdrop-filter: var(--fz-blur-glass-hover);
  box-shadow: var(--fz-inset-glass-hover), var(--fz-shadow-glass-hover);
}
.feedback-btn:active { transform: scale(0.97); }
.feedback-ic { width: 17px; height: 17px; flex-shrink: 0; }
@media (max-width: 900px) {
  .feedback-tx { display: none; }
  .feedback-btn { width: 38px; padding: 0; }

  /* ===== 手机端骨架：**没有侧边栏**，只有底部 5 个 tab（对齐小程序） =====
   * 用户明确说侧边栏用不上 —— 原来侧栏里的入口全部落到「我的」页的列表里，
   * 所以这里不再需要抽屉、遮罩、汉堡，`aside` 在手机端直接不渲染。 */
  .app-shell { padding-bottom: calc(56px + env(safe-area-inset-bottom, 0px)); }

  /* 顶栏腾位置：藏「全屏」（iOS 本来就不支持）。
   * 2026-11-30 按小江同学要求：**手机端顶栏的专注时钟换成等级徽章** ——
   * 时钟在手机上只占位不常点，徽章是每天都要看的身份标识；徽章缩到 38px 与其它按钮齐平。
   * ⚠️ 背景音乐保留（带播放状态，藏掉等于功能静默消失）。 */
  .fullscreen-btn, .focus-clock-btn { display: none; }
  .exp-inline {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 38px; height: 38px;
    padding: 0; border: 0; background: transparent;
  }
  .exp-inline .exp-tier-badge { width: 38px; height: 38px; }
  .exp-inline :deep(.rank-num) { font-size: 16px; }
  .exp-inline :deep(.rank-num.two) { font-size: 12px; }

  /* ⚠️ 这两条必须带 .app-shell 前缀提高特异性：
   *    .shell-content / .app-icp 的原规则写在下面（媒体查询之后），
   *    同优先级的话后者胜出，覆盖会静默失效（踩过一次：ICP 仍 fixed，被 tab 盖住）。 */
  .app-shell .shell-content { padding: 14px 14px 18px; --shell-pad: 14px; }
  .app-shell .shell-content.shell-content-full { padding: 0; --shell-pad: 0px; }

  /* 备案不再逐页常驻（小江同学：非常占位置）。手机端统一收进「我的」页底部，
     设置 → 关于里也保留完整号码；桌面端仍保留原来的底部一行。 */
  .app-shell .app-icp { display: none; }

  /* 右下角音乐可视化 100×100、z-index 1000，会压在底部 tab 上 → 上移到 tab 之上 */
  .music-visualizer {
    right: 12px;
    bottom: calc(70px + env(safe-area-inset-bottom, 0px));
  }
}
.shell-hud .user-dropdown { position: relative; }
.shell-content {
  flex: 1;
  overflow-y: auto;
  padding: 20px;
  /* 暴露给页面自己用：sticky 元素只能贴在滚动容器的内边距盒以内，
     页面想「贴到最顶」必须知道自己头顶被垫了多厚（详见 KbView 的 .kb-bar）。 */
  --shell-pad: 20px;
}
.shell-content.shell-content-full { padding: 0; --shell-pad: 0px; }

/* ===== 页面底部备案信息（工信部 / 公安） =====
   作为滚动内容的最后一块，跟着页面走：不再 fixed 常驻占视口，也不会盖住内容。
   手机端由上面的媒体查询整块隐藏（备案收进「我的」页）。 */
.app-icp {
  position: static;
  margin-top: 20px;
  padding: 10px 12px 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  color: var(--muted, #94a8b8);
}
.app-icp-icon {
  width: 14px;
  height: 14px;
  object-fit: contain;
  opacity: 0.95;
}
.app-icp a {
  color: var(--muted, #94a8b8);
  text-decoration: none;
  transition: color 0.2s;
}
.app-icp a:hover {
  color: var(--text-secondary, #283241);
  text-decoration: underline;
}

/* ===== 顶栏头像下拉菜单（手法对齐参考文件 Day03 的 .glass） ===== */
/* 头像按钮：磨砂玻璃圆钮。引用「真玻璃」锁定组 --fz-*（写死值，theme.js 不碰）——
   底色压太实就变成"白瓷钮"，玻璃感来自背后色斑透上来 + 厚模糊。
   ⚠️ 之前这里写的是 var(--glass-btn-bg, …) 走兜底，而 theme.js 会内联覆写
   --glass-btn-blur 那一族，「磨砂质感」拖到"无"就 blur(0)，玻璃消失。 */
.user-dropdown-btn {
  width: 40px; height: 40px;
  border-radius: 12px;
  border: 1px solid var(--fz-border);
  background: var(--fz-bg);
  backdrop-filter: var(--fz-blur);
  -webkit-backdrop-filter: var(--fz-blur);
  box-shadow: var(--fz-inset), var(--fz-shadow);
  cursor: pointer;
  padding: 0;
  overflow: visible;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 200ms ease;
}
.user-dropdown-btn:hover, .user-dropdown-btn.menu-open {
  background: var(--fz-bg-hover);
  border-color: color-mix(in srgb, var(--fz-border) 45%, var(--accent, #4338ca));
  transform: scale(1.02);
  box-shadow: var(--fz-inset), var(--fz-shadow-hover);
}
.user-avatar { width: 100%; height: 100%; object-fit: cover; border-radius: 10px; }
.user-avatar-fallback { font-size: 18px; color: var(--text-secondary); }

/* VIP：头像按钮金色描边（刻意不给顶栏加绝对定位元素 —— 在线小绿点已占用角标位，
   再塞一个绝对定位的皇冠，万一定位上下文不是这个按钮就会移位） */
.user-dropdown-btn.vip {
  border-color: #d9b45a;
  box-shadow: 0 0 0 2px rgba(217, 180, 90, 0.35), var(--fz-inset), var(--fz-shadow);
}
/* 身份卡里的 VIP 标签 */
.udm-vip-tag {
  display: inline-flex; align-items: center; gap: 3px;
  margin-left: 6px; padding: 1px 7px; border-radius: 999px;
  background: #f3e3b8; color: #7a5606;
  font-size: 11px; font-weight: 500; font-style: normal; vertical-align: middle;
}.udm-vip-tag .ui-svg { font-size: 9px; }
/* 在线状态点：完全显示在按钮右下角外侧 */
.user-online-dot {
  position: absolute; right: -3px; bottom: -3px;
  width: 12px; height: 12px; border-radius: 50%;
  background: #22c55e;
  border: 2px solid #fff;
  animation: user-dot-pulse 2.4s ease-in-out infinite;
}
@keyframes user-dot-pulse {
  0%, 100% { box-shadow: 0 0 0 2px rgba(34, 197, 94, 0.22); }
  50% { box-shadow: 0 0 0 4px rgba(34, 197, 94, 0.08); }
}
/* 下拉面板：磨砂玻璃，配方**逐条照抄**参考文件 Day03 的 .glass：
 *   background: rgba(255,255,255,.55);
 *   backdrop-filter: blur(20px) saturate(1.4);
 *   border: 1px solid rgba(255,255,255,.7);
 *   box-shadow: 0 8px 32px rgba(120,130,200,.12);
 * 差别只在底色 0.55 → 0.66：面板压着正文、里面全是小字（13.5px），
 * 照抄 .55 会让底下内容透上来糊掉字。玻璃感靠厚模糊 + 亮描边补回来。
 * 用 --fz-* 锁定组（写死值，theme.js 不覆写）→ 「界面透明度」「磨砂质感」
 * 两个滑块怎么拖，这块玻璃都是这副样子。 */
.user-dropdown-menu {
  position: fixed;
  padding: 10px; margin: 0;
  background: var(--fz-panel-bg);
  backdrop-filter: var(--fz-panel-blur);
  -webkit-backdrop-filter: var(--fz-panel-blur);
  border: 1px solid var(--fz-border);
  border-radius: 18px;
  box-shadow: var(--fz-panel-shadow), var(--fz-inset);
  transform-origin: top right;
  z-index: 1000;
  isolation: isolate;
  overflow: hidden;
  /* 面板是 Teleport 到 body 的，不再受 .shell-header 的 transform/动画影响 */
  animation: udm-in 200ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
@keyframes udm-in {
  from { opacity: 0; transform: translateY(-8px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
/* 顶部受光高光：让玻璃有"上亮下暗"的体积感
 * ⚠️ content 必须用双引号：esbuild 不认 content:''（单引号空串），判为无效值 →
 * 整条 ::before 连带选择器被丢掉且构建不报错。表现为"源码有、产物没有"。 */
.user-dropdown-menu::before {
  content: ""; position: absolute; inset: 0;
  background: linear-gradient(180deg,
    rgba(255, 255, 255, 0.55) 0%,
    rgba(255, 255, 255, 0.16) 34%,
    rgba(255, 255, 255, 0) 62%);
  pointer-events: none;
  z-index: 0;
}
/* 顶部高光在 ::before（z-index:0）、内描边在 ::after（同为 0 但后声明盖在上面），
   内容区靠下面的 .user-dropdown-menu > * 提到 z-index:1 压在两者之上。
   ⚠️ content 同样必须双引号，理由见 ::before 处的注释。 */
.user-dropdown-menu::after {
  content: ""; position: absolute; inset: 0;
  border-radius: inherit;
  border: 1px solid rgba(255, 255, 255, 0.55);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.18);
  pointer-events: none;
  z-index: 0;
}
/* 面板内容提层，压在内描边之上 */
.user-dropdown-menu > * { position: relative; z-index: 1; }

/* 身份卡：accent 渐变横幅 + 大头像 + 等级角标 */
.udm-profile {
  display: flex; align-items: center; gap: 12px;
  padding: 14px 12px;
  margin: 0 -6px;
  border-radius: 14px;
  background: linear-gradient(135deg, color-mix(in srgb, var(--accent) 16%, transparent), color-mix(in srgb, var(--accent) 4%, transparent));
  border-bottom: 1px solid rgba(0, 0, 0, 0.05);
}
.udm-avatar-wrap { position: relative; flex-shrink: 0; }
.udm-avatar {
  width: 54px; height: 54px; border-radius: 50%; object-fit: cover; display: block;
  border: 2.5px solid rgba(255, 255, 255, 0.95);
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.14);
}
.udm-avatar-fallback {
  width: 54px; height: 54px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  font-size: 22px; color: #fff;
  background: linear-gradient(135deg, var(--accent), var(--accent-dark));
  border: 2.5px solid rgba(255, 255, 255, 0.95);
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.14);
}
.udm-level-badge {
  position: absolute; right: -6px; bottom: -4px;
  min-width: 26px; height: 20px; padding: 0 6px;
  display: flex; align-items: center; justify-content: center;
  border-radius: 999px;
  background: linear-gradient(135deg, var(--accent), var(--accent-dark));
  color: #fff; font-size: 11px; font-weight: 800;
  /* 描边取面板同款底色，否则角标边缘会和面板脱开一道缝 */
  border: 2px solid var(--fz-panel-bg, #fff);  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.18);
}
.udm-meta { display: flex; flex-direction: column; min-width: 0; gap: 3px; }
.udm-name { font-size: 15.5px; font-weight: 700; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.udm-mail { font-size: 12px; color: var(--text-muted); display: flex; align-items: center; gap: 5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }.udm-mail .ui-svg { font-size: 10px; color: var(--accent); }

/* 经验进度条（点击查看详情） */
.udm-exp { padding: 12px 12px 6px; cursor: pointer; }
.udm-exp-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 7px; }
.udm-exp-label { font-size: 12px; font-weight: 600; color: var(--text-muted); display: flex; align-items: center; gap: 5px; }.udm-exp-label .ui-svg { color: var(--warning, #f59e0b); }
.udm-exp-num { font-size: 12px; font-weight: 700; color: var(--text-secondary); }
.udm-exp-track { height: 7px; border-radius: 999px; background: rgba(0, 0, 0, 0.07); overflow: hidden; }
.udm-exp-fill {
  height: 100%; border-radius: 999px;
  background: linear-gradient(90deg, var(--accent), var(--accent-light, #8b5cf6));
  transition: width 0.3s ease;
}

/* 功能项 */
.udm-body { display: flex; flex-direction: column; gap: 2px; margin-top: 8px; }
.udm-item {
  display: flex; align-items: center; gap: 11px;
  width: 100%; box-sizing: border-box;
  padding: 9px 10px; border: none; background: transparent; border-radius: 12px;
  text-align: left; font-family: inherit; cursor: pointer;
  transition: background 150ms ease;
}
.udm-item:hover { background: rgba(var(--accent-rgb), 0.08); }
.udm-ic {
  width: 34px; height: 34px; border-radius: 10px; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  font-size: 14px; color: var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, transparent);
}
.udm-ic.accent { background: linear-gradient(135deg, var(--accent), var(--accent-dark)); color: #fff; }
.udm-ic.admin { background: color-mix(in srgb, var(--warning, #f59e0b) 14%, transparent); color: var(--warning, #f59e0b); }
.udm-tx { flex: 1; display: flex; flex-direction: column; min-width: 0; gap: 1px; }
.udm-tx b { font-size: 13.5px; font-weight: 600; color: var(--text-primary); }
.udm-tx small { font-size: 11.5px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.udm-arrow { font-size: 10px; color: var(--text-secondary); opacity: 0.5; transition: opacity 150ms ease, transform 150ms ease; }
.udm-item:hover .udm-arrow { opacity: 1; transform: translateX(2px); }
.udm-badge {
  min-width: 20px; height: 20px; padding: 0 6px;
  display: inline-flex; align-items: center; justify-content: center;
  border-radius: 999px; background: var(--danger, #ef4444); color: #fff;
  font-size: 11px; font-weight: 700; font-style: normal;
}

/* 站点切换 */
.udm-section { margin-top: 8px; padding: 10px 10px 4px; border-top: 1px solid rgba(0, 0, 0, 0.06); }
.udm-section-title { padding: 0 2px 8px; font-size: 11px; font-weight: 700; color: var(--text-muted); letter-spacing: 0.05em; display: flex; align-items: center; gap: 6px; }.udm-section-title .ui-svg { color: var(--accent); }
.udm-site {
  display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; box-sizing: border-box;
  padding: 9px 10px; border: none; background: transparent; border-radius: 10px;
  font-size: 14px; font-family: inherit; font-weight: 500; color: var(--text-primary);
  cursor: pointer; transition: background 150ms ease, color 150ms ease; position: relative;
}
.udm-site:hover { background: rgba(var(--accent-rgb), 0.08); }
.udm-site.active { background: rgba(var(--accent-rgb), 0.12); color: var(--accent); font-weight: 600; }
.udm-site.active::before {
  content: ""; position: absolute; left: 0; top: 20%; bottom: 20%; width: 3px; border-radius: 3px;
  background: var(--accent);
}
/* 站点彩色圆点 */
.site-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; box-shadow: 0 0 0 3px color-mix(in srgb, currentColor 14%, transparent); }
.site-dot-grammar { background: #10b981; color: #10b981; }
.site-dot-english { background: #10b981; color: #10b981; }
.site-dot { background: #8b5cf6; color: #8b5cf6; } /* 未知站点兜底 */
.site-name { flex: 1; }
.site-check { font-size: 12px; color: var(--accent); }

/* 退出登录 */
.udm-logout {
  display: flex; align-items: center; justify-content: center; gap: 8px;
  width: 100%; box-sizing: border-box;
  margin-top: 8px; padding: 10px;
  border: 1px solid rgba(0, 0, 0, 0.06); border-radius: 12px;
  background: rgba(239, 68, 68, 0.05); color: var(--text-secondary);
  font-size: 13.5px; font-weight: 600; font-family: inherit; cursor: pointer;
  transition: all 150ms ease;
}
.udm-logout:hover { background: rgba(239, 68, 68, 0.12); color: var(--danger, #ef4444); border-color: rgba(239, 68, 68, 0.2); }

/* 深色模式适配（深色已停用，保留以防恢复） */
/* 深色下顶部高光/内描边那层白光要压掉，否则整块面板发灰 */

@media (max-width: 820px) {
  .shell-brand { display: none; }
  .exp-num { display: none; }
}

/* ===== 全局提示 toast ===== */
.app-toast {
  position: fixed;
  top: 76px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 120000;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 11px 20px;
  border-radius: 999px;
  background: #1f2937;
  color: #f8fafc;
  font-size: 13.5px;
  font-weight: 500;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.25);
  max-width: calc(100vw - 40px);
}.app-toast .ui-svg { color: #34d399; font-size: 14px; }
.tour-toast-enter-active, .tour-toast-leave-active { transition: all 0.3s ease; }
.tour-toast-enter-from, .tour-toast-leave-to { opacity: 0; transform: translateX(-50%) translateY(-10px); }
</style>

<style>
/* 切换站点 3D 方块动画（非 scoped，确保 keyframes 生效） */
.site-transition-mask .boxes {
  --size: 32px;
  --duration: 800ms;
  height: calc(var(--size) * 2);
  width: calc(var(--size) * 3);
  position: relative;
  transform-style: preserve-3d;
  transform-origin: 50% 50%;
  margin-top: calc(var(--size) * 1.5 * -1);
  transform: rotateX(60deg) rotateZ(45deg) rotateY(0deg) translateZ(0px);
}
.site-transition-mask .boxes .box {
  width: var(--size);
  height: var(--size);
  top: 0;
  left: 0;
  position: absolute;
  transform-style: preserve-3d;
}
.site-transition-mask .boxes .box:nth-child(1) {
  transform: translate(100%, 0);
  animation: siteBox1 var(--duration) linear infinite;
}
.site-transition-mask .boxes .box:nth-child(2) {
  transform: translate(0, 100%);
  animation: siteBox2 var(--duration) linear infinite;
}
.site-transition-mask .boxes .box:nth-child(3) {
  transform: translate(100%, 100%);
  animation: siteBox3 var(--duration) linear infinite;
}
.site-transition-mask .boxes .box:nth-child(4) {
  transform: translate(200%, 0);
  animation: siteBox4 var(--duration) linear infinite;
}
.site-transition-mask .boxes .box > div {
  --background: #5C8DF6;
  --top: auto;
  --right: auto;
  --bottom: auto;
  --left: auto;
  --translateZ: calc(var(--size) / 2);
  --rotateY: 0deg;
  --rotateX: 0deg;
  position: absolute;
  width: 100%;
  height: 100%;
  background: var(--background);
  top: var(--top);
  right: var(--right);
  bottom: var(--bottom);
  left: var(--left);
  transform: rotateY(var(--rotateY)) rotateX(var(--rotateX)) translateZ(var(--translateZ));
}
.site-transition-mask .boxes .box > div:nth-child(1) { --top: 0; --left: 0; }
.site-transition-mask .boxes .box > div:nth-child(2) { --background: #145af2; --right: 0; --rotateY: 90deg; }
.site-transition-mask .boxes .box > div:nth-child(3) { --background: #447cf5; --rotateX: -90deg; }
.site-transition-mask .boxes .box > div:nth-child(4) { --background: #DBE3F4; --top: 0; --left: 0; --translateZ: calc(var(--size) * 3 * -1); }

@keyframes siteBox1 {
  0%, 50% { transform: translate(100%, 0); }
  100% { transform: translate(200%, 0); }
}
@keyframes siteBox2 {
  0% { transform: translate(0, 100%); }
  50% { transform: translate(0, 0); }
  100% { transform: translate(100%, 0); }
}
@keyframes siteBox3 {
  0%, 50% { transform: translate(100%, 100%); }
  100% { transform: translate(0, 100%); }
}
@keyframes siteBox4 {
  0% { transform: translate(200%, 0); }
  50% { transform: translate(200%, 100%); }
  100% { transform: translate(100%, 100%); }
}
</style>