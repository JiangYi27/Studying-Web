<script setup>
import { iconHref } from '@/lib/uiIcon';
import { ref, reactive, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import http from '@/api/http';
import { useSiteStore } from '@/stores/siteStore';
import { useUserStore } from '@/stores/userStore';
import { DEFAULT_PREFS, collectPrefs, mergePrefs, applyTheme, GRADIENTS, HERO_THEMES, THEME_COLORS, DEFAULT_ACCENT, setVipAppearance, setAppearanceLock, setSiteDefaults } from '@/lib/theme';
import { PARTICLE_EFFECTS, applyBackground, postFxToFrame } from '@/lib/bgWallpaper';
import { useExp } from '@/hud/exp';
import TierBadge from '@/hud/TierBadge.vue';
import FeedbackModal from '@/components/FeedbackModal.vue';
import { FAQ_GROUPS } from './faq';

const siteStore = useSiteStore();
// 站点默认目标日：用户把倒计时日期清空时回落用它，界面上要显式说明回落到了哪天
const siteDefaultDate = computed(() => (siteStore.site && siteStore.site.targetDate) || '');
const userStore = useUserStore();
const router = useRouter();
const expHud = useExp();

// 版本号来自构建时注入（vite.config define），开发/未注入时回退为默认
const appVersion = ref(typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'v2.0.0');

// 返回：优先回上一页，无历史则回主页
function goBack() {
  if (window.history && window.history.length > 1) window.history.back();
  else router.push('/home');
}

const loaded = ref(false);
// 这个页面有两种用法：
//   ① 默认（only 为空）= 设置页，4 个分区
//   ② only='appearance' = /appearance 独立页，**只渲染外观段**
//      —— 复用同一份模板，避免把 300 多行外观逻辑抄成两份（抄完必有一份先腐坏）。
const props = defineProps({ only: { type: String, default: '' } });
const activeSection = ref(props.only || 'account');
const toast = ref('');

// 最近一次读取到的 user-data 全量对象：只用于取初始偏好、并同步本地缓存。
// ⚠️ **不再**用于整份写回 —— 偏好写回只提交 PREFS_FIELDS（见 persist）
let dataCache = {};

// 当前偏好（受数据驱动）
const prefs = reactive({ ...DEFAULT_PREFS });

// 主题色候选：统一由 theme.js 的 THEME_COLORS 提供（含名称与色值，便于设置页显示与提示）
// ⚠️ 不要再在本文件里另写一份色值数组 —— 那样改色板时会漏掉这里。

// 修改密码
const pwdOpen = ref(false);
const pwdForm = reactive({ currentPassword: '', newPassword: '', confirmPassword: '' });
const forceLogoutOthers = ref(false);

// 密码强度
const pwdStrength = computed(() => {
  const p = pwdForm.newPassword || '';
  if (!p) return { cls: '', label: '' };
  let s = 0;
  if (p.length >= 6) s++;
  if (p.length >= 10) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p)) s++;
  if (/[^A-Za-z0-9]/.test(p)) s++;
  if (s >= 4) return { cls: 'strong', label: '强' };
  if (s >= 2) return { cls: 'medium', label: '中' };
  return { cls: 'weak', label: '弱' };
});
// 两次新密码是否一致
const pwdMatch = computed(() => {
  if (!pwdForm.confirmPassword) return null;
  return pwdForm.newPassword === pwdForm.confirmPassword;
});

// 编辑资料
const editOpen = ref(false);
const editForm = reactive({ displayName: '', signature: '', avatar: '' });
const editAvatarFile = ref(null);
const editErr = ref('');

// 重新播放新手引导（AppShell 监听该事件，自动回到主页后播放）
function restartTour() {
  window.dispatchEvent(new CustomEvent('app:tour'));
}

// 提交反馈：复用全局 FeedbackModal 组件（顶栏入口同款）
const fbOpen = ref(false);
function onFeedbackSubmitted() {
  showToast('反馈已提交，感谢你的意见！');
}

// ---------- 帮助 · 常见问题（数据源在 ./faq.js，加条目只改那个文件） ----------
// 展开状态用稳定 id（组 key + 组内序号）：搜索过滤后序号不会错位
const FAQ_ALL = FAQ_GROUPS.map((g) => ({
  ...g,
  items: g.items.map((it, i) => ({ ...it, id: g.key + '#' + i })),
}));
const faqQuery = ref('');
const faqOpen = ref(new Set());
const faqTotal = computed(() => FAQ_ALL.reduce((n, g) => n + g.items.length, 0));

const faqGroups = computed(() => {
  const kw = faqQuery.value.trim().toLowerCase();
  if (!kw) return FAQ_ALL;
  return FAQ_ALL
    .map((g) => ({
      ...g,
      items: g.items.filter((it) => {
        const text = it.q + ' ' + (Array.isArray(it.a) ? it.a.join(' ') : it.a);
        return text.toLowerCase().includes(kw);
      }),
    }))
    .filter((g) => g.items.length);
});

// 搜索时命中项一律展开，否则用户搜完还得一条条点开
function isFaqOpen(id) {
  if (faqQuery.value.trim()) return true;
  return faqOpen.value.has(id);
}

function toggleFaq(id) {
  const next = new Set(faqOpen.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  faqOpen.value = next;
}

// 分区：桌面 6 个，只有手机才合并（小江同学只让改手机端）。
// 手机上原来 7 个挤成一行、最后一个「帮助」直接被裁掉，所以按小程序归成 3 组；
// 每组可以挂多段旧内容（secs），合并分组不用搬 DOM。
const MOBILE_BP = 900;
const isMobile = ref(typeof window !== 'undefined' && window.innerWidth <= MOBILE_BP);
function syncMobile() { isMobile.value = window.innerWidth <= MOBILE_BP; }

// icon = sprite id 去掉前缀（public/icons/nav-icons.svg#i-xxx）。
// 2026-12-10：跟着侧边栏一起换成自制线性图标，FA 实心心形太重、跟已改造的侧栏不搭。
const NAV_DESKTOP = [
  { key: 'account', label: '账号', icon: 'user' },
  { key: 'membership', label: '会员', icon: 'crown' },
  { key: 'appearance', label: '外观', icon: 'palette' },
  { key: 'learning', label: '学习', icon: 'cap' },
  { key: 'about', label: '关于', icon: 'info' },
  { key: 'help', label: '帮助', icon: 'help' },
];
const NAV_MOBILE = [
  { key: 'account', label: '账号', icon: 'user', secs: ['account', 'membership'] },
  { key: 'learning', label: '学习', icon: 'cap', secs: ['learning'] },
  { key: 'about', label: '关于', icon: 'info', secs: ['about', 'help'] },
];
const NAV = computed(() => (isMobile.value ? NAV_MOBILE : NAV_DESKTOP));
const activeSecs = computed(() => {
  if (props.only) return [props.only];
  const hit = NAV.value.find((n) => n.key === activeSection.value) || {};
  return hit.secs || [hit.key]; // 桌面每项只有自己一段；手机是合并后的多段
});
const isActive = (k) => activeSecs.value.includes(k);

// ---------- 账号展示 ----------
const displayName = computed(() => userStore.username);
const userAccount = computed(() => (userStore.user ? userStore.user.username : ''));
const avatarSrc = computed(() => userStore.avatarSrc);
const emailLabel = computed(() => userStore.email || '未绑定邮箱');
// 无头像时在 banner 显示昵称首字母
const avatarInitial = computed(() => (displayName.value || '?').trim().charAt(0).toUpperCase());
const hasCustomAvatar = computed(() => !!userStore.avatar);

// ---------- 会员（VIP）----------
// 判定全在服务端（/api/auth/me 的 vip 字段），这里只做展示。
const vipExpiry = computed(() => {
  const v = userStore.vip;
  if (!v) return { forever: false, text: '' };
  if (!v.expiresAt) return { forever: true, text: '' };
  const d = new Date(String(v.expiresAt).replace(' ', 'T'));
  if (isNaN(d.getTime())) return { forever: false, text: String(v.expiresAt) };
  const pad = (n) => String(n).padStart(2, '0');
  return { forever: false, text: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} 到期` };
});

const vipBenefitRows = computed(() => {
  // 清单来自服务端注册表（/me 的 vip.benefitDefs）—— 本页不再硬编码 label/desc/icon。
  // 加一条权益只改后端的 config/vip-benefits.js。
  const defs = (userStore.vip && userStore.vip.benefitDefs) || [];
  return defs.map((d) => ({
    key: d.key,
    label: d.label,
    desc: d.desc,
    icon: d.icon,
    on: userStore.hasBenefit(d.key),
  }));
});

// 头像加载失败时回退默认图
function onAvatarError(e) {
  if (e.target.src.indexOf('default.png') === -1) {
    e.target.src = '/image/ui/default-avatar.png';
  }
}

// ---------- 提示 ----------
let toastTimer = null;
function showToast(msg) {
  toast.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.value = ''; }, 2200);
}

// ---------- 持久化 ----------
async function loadData() {
  loaded.value = false;
  try {
    dataCache = (await http('/api/user-data')) || {};
  } catch (_) {
    dataCache = {};
  }
  expHud.loadExp(dataCache);
  loaded.value = true;
}

/**
 * 写回 user-data —— **只提交偏好字段**，不做整份回写。
 *
 * ⚠️ 原写法是「拿 dataCache 整份 POST」。看着安全（读取-合并-写回），
 * 其实 dataCache 是**页面打开那一刻**的快照：设置页开着的时候，另一端
 * （小程序）写入的错题本 / 任务 / 书签会被这份旧快照整体盖掉。
 * 而这三个字段**不在** `utils/studyDataMerge` 的合并保护名单里
 * （受保护的只有 badges / vocab / 学习统计 / progress·notes·extFavorites），
 * 服务端救不回来 —— 用户看到的就是"小程序刚记的错题没了"。
 *
 * 现在只发 `PREFS_FIELDS` 里声明的那些键：服务端按 `{...old, ...incoming}` 合并，
 * 其余字段一律保持云端现值，与本页无关的数据不再有被覆盖的可能。
 */
async function persist() {
  try {
    const patch = {};
    mergePrefs(patch, { ...prefs });
    dataCache = { ...dataCache, ...patch }; // 本地缓存只同步偏好，其余保持原样
    await http('/api/user-data', { method: 'POST', body: patch });
    showToast('设置已保存');
  } catch (e) {
    showToast(e.message || '保存失败');
  }
}

// 修改偏好：本地更新 + 立即应用主题/壁纸 + 持久化
function setPref(key, value) {
  // 颜色类锁定（普通档）：直接拦下并提示，避免"点了没反应"。
  // ⛔ 拦在**写入前** —— collectPrefs 里的覆盖只影响渲染，若不拦这里，
  //    用户数据会被写进一个永远显示不出来的值（升级 VIP 后突然"冒出来"，很困惑）。
  if (isLocked(key)) {
    showToast('当前为普通档，该外观项由站点统一设置，开通 VIP 后可自定义');
    return;
  }
  prefs[key] = value;
  applyTheme(collectPrefs(prefs, siteStore.themeColor));
  if (['bgMode', 'bgParticle'].includes(key)) {
    applyBackground(collectPrefs(prefs, siteStore.themeColor));
  }
  persist();
}

// 某个外观偏好是否被"普通档锁定"（颜色类）。模板用它置灰控件。
function isLocked(key) {
  const lock = userStore.appearanceLock;
  return !!(lock && Object.prototype.hasOwnProperty.call(lock, key));
}

function setColor(color) { setPref('themeColor', color); }
function setBgMode(mode) { setPref('bgMode', mode); }
// 选粒子背景：写偏好 + 全站背景 + 设置页大预览同步切换
function pickParticle(key) {
  prefs.bgParticle = key;
  applyBackground(collectPrefs(prefs, siteStore.themeColor));
  postFxToFrame(document.getElementById('particlePreview'), key);
  setPref('bgParticle', key);
}
// 设置页实时预览 iframe 载入后，同步到当前（或正在点选的）效果
function onPreviewLoad() {
  postFxToFrame(document.getElementById('particlePreview'), prefs.bgParticle);
}

// 主题配色：12 套「背景 + 欢迎区」成套配对，同名同序。
// ⛔ 一次点击必须同时写 gradientBg 与 heroTheme 两个存储字段 —— 只写一个两处就"散架"。
//    但 persist 只调一次（setPref 内部各自会 persist，不能用它两次）。
// 普通档由 appearanceLock 锁定（服务端权威），这里写入前先拦，避免写进永远显示不出的值。
function pickTheme(t) {
  if (isLocked('gradientBg') || isLocked('heroTheme')) {
    showToast('当前为普通档，主题配色由站点统一设置，开通 VIP 后可自定义');
    return;
  }
  if (t.vip && !userStore.hasBenefit('appearancePro')) {
    showToast('这套配色是 VIP 专属，开通后即可使用');
    return;
  }
  prefs.gradientBg = t.key;
  prefs.heroTheme = t.key;
  applyTheme(collectPrefs(prefs, siteStore.themeColor));
  persist();
}
function changeFont(delta) {
  const n = Math.min(22, Math.max(14, Number(prefs.fontSize) + delta));
  setPref('fontSize', n);
}
function setGradient(key) { setPref('gradientBg', key); }

// ---------- 仅恢复外观偏好 ----------
// ⚠️ 恢复的目标是「**站点默认外观**」（后台配的），没有配过才落到代码默认。
//    用户点"恢复默认"的意图就是"回到进站时看到的样子" —— 若这里硬写死 16px / dusk，
//    后台配了默认外观后这个按钮就会把人带回另一套外观，等于按钮和事实不符。
function defaultAppearance() {
  const sd = siteStore.siteDefaults || {};
  const pick = (k) => (sd[k] !== undefined ? sd[k] : DEFAULT_PREFS[k]);
  return {
    darkMode: false,
    themeColor: sd.themeColor || siteStore.themeColor,
    fontSize: pick('fontSize'),
    gradientBg: pick('gradientBg'),
    bgMode: 'gradient',
    bgParticle: 'stars',
    glassTexture: pick('glassTexture'),
    uiOpacity: pick('uiOpacity'),
  };
}

async function resetAppearance() {
  if (!confirm('确定要恢复默认外观吗？（仅主题色/深色/字号/背景，学习数据不受影响）')) return;
  Object.assign(prefs, defaultAppearance());
  applyTheme(collectPrefs(prefs, siteStore.themeColor));
  applyBackground(collectPrefs(prefs, siteStore.themeColor));
  await persist();
}

// ---------- 编辑资料 ----------
function openEdit() {
  editForm.displayName = userStore.user ? (userStore.user.displayName || userStore.user.username) : '';
  editForm.signature = userStore.user ? (userStore.user.signature || '') : '';
  editForm.avatar = userStore.avatar || '';
  editAvatarFile.value = null;
  editErr.value = '';
  editOpen.value = true;
}
function onAvatarChange(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  if (!/^image\/(png|jpe?g|gif|webp)/.test(file.type)) { editErr.value = '仅支持图片文件'; return; }
  const reader = new FileReader();
  reader.onload = () => {
    const src = reader.result;
    const img = new Image();
    img.onload = () => {
      // ⚠️ 原来这里是「文件 ≤200KB 就直接拿原图 data URI」—— 但 200KB 的文件 base64 后约
      //    27 万字符，后端 PATCH /me 限 120000 字符（≈90KB 图），必然 400。
      //    于是 88KB~200KB 之间形成「选哪张都失败」的空档，用户只看到"头像太大了"。
      //    现在统一按**字符数**判断，超了就走重绘压缩。
      const MAX_SIDE = 256;   // 3 倍屏上 54px 头像需要 162px，256 够清晰且 jpeg 只有 ~20KB
      const MAX_CHARS = 90000; // 后端上限 120000，留 25% 余量
      const w0 = img.naturalWidth;
      const h0 = img.naturalHeight;
      const needScale = w0 > MAX_SIDE || h0 > MAX_SIDE;
      if (!needScale && src.length <= MAX_CHARS) {
        editForm.avatar = src;
        editErr.value = '';
        return;
      }
      let width = w0;
      let height = h0;
      if (needScale) {
        const scale = Math.min(MAX_SIDE / w0, MAX_SIDE / h0);
        width = Math.max(1, Math.round(w0 * scale));
        height = Math.max(1, Math.round(h0 * scale));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      // 透明底的 png/webp 直接转 jpeg 会变黑，先铺白底
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);
      let quality = 0.85;
      let dataUrl = canvas.toDataURL('image/jpeg', quality);
      while (dataUrl.length > MAX_CHARS && quality > 0.35) {
        quality -= 0.1;
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }
      if (dataUrl.length > 120000) {
        editErr.value = '这张图压不小，换一张试试';
        return;
      }
      editForm.avatar = dataUrl;
      editErr.value = '';
    };
    img.onerror = () => { editErr.value = '图片解析失败'; };
    img.src = src;
  };
  reader.readAsDataURL(file);
}
async function saveProfile() {
  const payload = {};
  const name = editForm.displayName.trim();
  if (!name) return showToast('昵称不能为空');
  if (name !== (userStore.user ? userStore.user.displayName : '')) payload.displayName = name.slice(0, 20);
  if (editForm.signature.trim() !== (userStore.user ? (userStore.user.signature || '') : '')) {
    payload.signature = editForm.signature.trim().slice(0, 50);
  }
  if (editForm.avatar && editForm.avatar !== userStore.avatar) payload.avatar = editForm.avatar;
  try {
    if (Object.keys(payload).length) await userStore.updateProfile(payload);
    editOpen.value = false;
    showToast('资料已更新');
  } catch (e) {
    showToast(e.message || '保存失败');
  }
}

// ---------- 修改密码 ----------
async function submitPassword() {
  if (!pwdForm.currentPassword) return showToast('请输入当前密码');
  if (pwdForm.newPassword.length < 6) return showToast('新密码至少6位');
  if (pwdForm.newPassword !== pwdForm.confirmPassword) return showToast('两次输入的新密码不一致');
  try {
    const data = await http('/api/auth/change-password', {
      method: 'POST',
      body: { currentPassword: pwdForm.currentPassword, newPassword: pwdForm.newPassword, forceLogoutOthers: forceLogoutOthers.value },
    });
    pwdOpen.value = false;
    Object.assign(pwdForm, { currentPassword: '', newPassword: '', confirmPassword: '' });
    forceLogoutOthers.value = false;
    if (data && data.loggedOut) {
      router.push('/login');
      return;
    }
    showToast('密码修改成功');
  } catch (e) {
    showToast(e.message || '修改失败');
  }
}

onMounted(async () => {
  window.addEventListener('resize', syncMobile);
  await siteStore.loadSiteConfig();
  await loadData();
  await userStore.loadMe();
  // VIP 专属外观的可用性：必须在 collectPrefs/applyTheme **之前**注入，
  // 否则普通账号会被渲染出 VIP 配色（且高亮项与渲染项会不一致）。
  // ⚠️ 用具体权益 appearancePro —— 后台关掉它就必须立刻失效。
  setVipAppearance(userStore.hasBenefit('appearancePro'));
  // 普通档外观锁定：同样必须在 collectPrefs **之前**注入，否则设置页会把用户
  // 存过的彩色偏好渲染出来（与壳层不一致）。
  setAppearanceLock(userStore.appearanceLock);
  // 站点默认外观：同样必须在这几处 collectPrefs **之前**注入。
  // ⚠️ 它只作用于"用户没设过的字段"；设置页里用户已存过的值优先级更高，
  //    所以不会出现"打开设置页就发现自己的选择被后台覆盖了"。
  setSiteDefaults(siteStore.siteDefaults);
  Object.assign(prefs, collectPrefs(dataCache, siteStore.themeColor));
  applyTheme(collectPrefs(prefs, siteStore.themeColor));
  applyBackground(collectPrefs(prefs, siteStore.themeColor));
});
</script>

<template>
  <div class="st-loading" v-if="!loaded">
    <div class="placeholder">加载设置中…</div>
  </div>

  <div v-else class="st-view" :class="{ 'st-view-solo': only }">
    <!-- 页面标题栏（独立外观页：标题靠左、返回靠右） -->
    <div class="st-header" :class="{ 'st-header-back': only }">
      <span class="st-title-tile" aria-hidden="true">
        <svg class="st-title-ico"><use :href="'/icons/nav-icons.svg#i-' + (only === 'appearance' ? 'palette' : 'settings')" /></svg>
      </span>
      <div class="st-title-text">
        <h2 class="st-page-title">{{ only === 'appearance' ? '外观' : '设置' }}</h2>
        <p class="st-page-sub">{{ only === 'appearance' ? '主题配色、背景与显示偏好' : '账号、会员、外观与学习偏好' }}</p>
      </div>
      <!-- 独立页给一个明确的回设置入口（底部 tab 是「我的」，不是设置） -->
      <button v-if="only" class="st-back-inline" @click="router.push('/settings')">
        <svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left" /></svg> 设置
      </button>
    </div>

    <!-- 左侧导航（独立页没有分区切换） -->
    <nav v-if="!only" class="st-nav">
      <button
        v-for="n in NAV"
        :key="n.key"
        class="st-nav-item"
        :class="{ active: activeSection === n.key }"
        @click="activeSection = n.key"
      >
        <span class="st-nav-tile" aria-hidden="true">
          <svg class="st-nav-ico"><use :href="'/icons/nav-icons.svg#i-' + n.icon" /></svg>
        </span>
        <span class="st-nav-label">{{ n.label }}</span>
      </button>
    </nav>

    <div class="st-content">
      <!-- ==== 账号 ==== -->
      <section v-if="!only" class="st-section" :class="{ active: isActive('account') }">
        <div class="st-banner">
          <div class="st-banner-avatar">
            <template v-if="hasCustomAvatar">
              <img :src="avatarSrc" alt="头像" class="st-banner-avatar-img" @error="onAvatarError" />
            </template>
            <span v-else class="st-banner-avatar-fallback">{{ avatarInitial }}</span>
            <button class="st-banner-avatar-edit" @click="openEdit" title="更换头像"><svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-camera"/></svg></button>
          </div>
          <div class="st-banner-info">
            <div class="st-banner-name">{{ displayName }}</div>
            <div class="st-banner-username"><svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-at"/></svg><span>{{ userAccount }}</span></div>
            <div class="st-banner-email"><svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-mail"/></svg><span>{{ emailLabel }}</span></div>
            <div class="st-banner-meta">
              <span class="st-chip"><svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-shield"/></svg> {{ userStore.role || '用户' }}</span>
              <span class="st-chip"><svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-layers"/></svg> {{ siteStore.site?.name || siteStore.siteKey }}</span>
            </div>
          </div>
          <!-- 空态文案必须与小程序 me 页的 EMPTY_SIG_HINT 保持一致，否则同一账号两端显示两句话 -->
          <div class="st-banner-sig">
            <svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-feather"/></svg>
            <span>{{ userStore.signature || '这个人很懒，什么都没写' }}</span>
          </div>
          <div class="st-banner-actions">
            <button class="st-btn primary" @click="openEdit"><svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-user-edit"/></svg> 编辑资料</button>
            <button class="st-btn" @click="pwdOpen = true"><svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-key"/></svg> 修改密码</button>
            <!-- 手机上顶栏和「我的」页都有反馈入口，这里省掉；桌面保持原样 -->
            <button v-if="!isMobile" class="st-btn" @click="fbOpen = true"><svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-send"/></svg> 提交反馈</button>
          </div>
        </div>

        <div class="st-group">
          <div class="st-group-title">成长等级</div>
          <div class="st-card st-tier-card">
            <TierBadge :level="expHud.state.level" :size="160" class="st-tier-badge" />
            <div class="st-tier-main">
              <div class="st-tier-head">
                <span class="st-tier-name">{{ expHud.tier.name }}</span>
                <span class="st-tier-lv">Lv.{{ expHud.state.level }}<em v-if="expHud.isMax"> · MAX</em></span>
              </div>
              <div class="st-tier-desc">{{ expHud.tier.note }}</div>
              <div class="st-tier-prog">
                <div class="st-tier-bar">
                  <span
                    class="st-tier-bar-fill"
                    :style="{
                      width: (expHud.isMax ? 100 : expHud.expPct) + '%',
                      background: `linear-gradient(90deg, ${expHud.tier.c2}, ${expHud.tier.c1})`,
                    }"
                  ></span>
                </div>
                <span class="st-tier-num">{{
                  expHud.isMax ? `累计 ${expHud.state.totalExp} EXP` : `${expHud.state.exp} / ${expHud.expNeed} EXP`
                }}</span>
              </div>
              <div class="st-tier-strip">
                <div
                  v-for="t in expHud.TIERS"
                  :key="t.key"
                  class="st-tier-node"
                  :class="{ done: t.key < expHud.tier.key, current: t.key === expHud.tier.key }"
                  :title="`Lv.${t.min} ${t.name}`"
                >
                  <span class="st-tier-node-dot" :style="{ background: `linear-gradient(135deg, ${t.c2}, ${t.c1})` }">
                    <svg v-if="t.key < expHud.tier.key" class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg>
                    <svg v-else-if="t.key === expHud.tier.key" class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-pin"/></svg>
                  </span>
                  <span class="st-tier-node-lbl">{{ t.short }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="st-group">
          <div class="st-group-title">账号安全</div>
          <div class="st-card">
            <div class="st-row">
              <div class="st-row-label">
                <span class="st-row-title">登录密码</span>
                <span class="st-row-desc">已设置密码，定期修改可保障账号安全</span>
              </div>
              <div class="st-row-action">
                <button class="st-btn-text" @click="pwdOpen = true">修改</button>
              </div>
            </div>
          </div>
        </div>
        <div v-if="isMobile && !only" class="st-group">
          <div class="st-group-title">进阶</div>
          <div class="st-card">
            <button type="button" class="st-row st-row-link" @click="router.push('/appearance')">
              <div class="st-row-label">
                <span class="st-row-title">外观</span>
                <span class="st-row-desc">主题色、字号、磨砂玻璃、界面透明度与背景配色</span>
              </div>
              <div class="st-row-action">
                <span class="st-link-val">去调整</span>
                <svg class="st-svg st-link-arrow" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg>
              </div>
            </button>
          </div>
        </div>

      </section>

      <!-- ==== 会员 ==== -->
      <section v-if="!only" class="st-section" :class="{ active: isActive('membership') }">
        <div class="st-group">
          <div class="st-group-title">会员状态</div>
          <div class="st-card">
            <div class="st-row">
              <div class="st-row-label">
                <span class="st-row-title">当前身份</span>
                <span class="st-row-desc">VIP 为授予制（本站不涉及任何付费）</span>
              </div>
              <span class="st-chip vip-chip" :class="{ on: userStore.isVip || userStore.freeForAll }">
                <svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-crown"/></svg>{{ userStore.freeForAll ? '全站免费' : userStore.vipLabel }}
              </span>
            </div>
            <div class="st-row">
              <div class="st-row-label">
                <span class="st-row-title">有效期</span>
              </div>
              <span class="st-row-value">
                {{ userStore.freeForAll
                  ? '不适用 · 全站免费'
                  : (userStore.isVip
                    ? (userStore.isVipAdmin ? '管理员永久有效'
                      : (vipExpiry.forever ? '永久' : (vipExpiry.text || '—')))
                    : '未开通') }}
              </span>
            </div>
          </div>
        </div>

        <div class="st-group">
          <div class="st-group-title">生效权益</div>
          <div class="st-card">
            <div v-for="b in vipBenefitRows" :key="b.key" class="st-row">
              <div class="st-row-label">
                <span class="st-row-title"><svg class="st-svg" aria-hidden="true"><use :href="iconHref(b.icon)"/></svg> {{ b.label }}</span>
                <span class="st-row-desc">{{ b.desc }}</span>
              </div>
              <span class="st-chip" :class="{ on: b.on }">{{ b.on ? '已生效' : '未生效' }}</span>
            </div>
          </div>
          <p v-if="!userStore.isVip" class="st-note">
            <template v-if="userStore.freeForAll">
              全站 VIP 总闸已关闭：所有会员权益对所有人开放，<b>不需要开通</b>，也不影响已有的授予记录。
            </template>
            <template v-else>当前为普通档。VIP 由管理员授予，开通后上述权益自动生效。</template>
          </p>
        </div>
      </section>

      <!-- ==== 外观：桌面 7 分区时原地显示；独立页 /appearance 也用它；手机改走入口行 ==== -->
      <section
        v-if="only === 'appearance' || (!only && !isMobile)"
        class="st-section" :class="{ active: only === 'appearance' || isActive('appearance') }"
      >
        <!-- 外观：主题（主色+字号）、质感（磨砂+透明度）、背景配色 三块合成一组。
             2026-11-23 重排：原来「主题」和「背景与配色」分成两组、中间隔着视频壁纸，
             想对照着调要上下翻两次；「专注模式」点了几乎没变化（只是给侧栏顶栏加 55%
             透明度），已移除；「恢复默认」原本独占一组，现在收到标题行右侧。 -->
        <div class="st-group">
          <div class="st-group-title st-group-title-row">
            <span>外观</span>
            <button type="button" class="st-group-reset" @click="resetAppearance">
              <svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-rotate"/></svg> 恢复默认
            </button>
          </div>
          <div class="st-card">
            <!-- st-row-wrap：6 个色卡在手机上一行放不下，会把左边的说明文字挤成竖排
                 → 手机上这行改成「说明占一行、色卡占一行」 -->
            <div class="st-row st-row-wrap">
              <div class="st-row-label">
                <span class="st-row-title">主题颜色</span>
                <span class="st-row-desc" v-if="isLocked('themeColor')">
                  当前为普通档，主题色由站点统一设置为中性灰蓝。开通 VIP 后可自由选择
                </span>
                <span class="st-row-desc" v-else>选择你喜欢的主色调，全局生效</span>
              </div>
              <div class="st-row-action">
                <div class="st-theme-dots" :class="{ 'is-locked': isLocked('themeColor') }">
                  <button
                    v-for="c in THEME_COLORS"
                    :key="c.hex"
                    type="button"
                    class="st-theme-item"
                    :class="{ active: prefs.themeColor === c.hex, locked: isLocked('themeColor') }"
                    :title="isLocked('themeColor') ? '普通档不可修改主题色' : (c.name + ' ' + c.hex)"
                    @click="setColor(c.hex)"
                  >
                    <span class="st-theme-dot" :style="{ background: c.hex }"></span>
                    <span class="st-theme-name">{{ c.name }}</span>
                  </button>
                </div>
              </div>
            </div>
            <div class="st-row">
              <div class="st-row-label">
                <span class="st-row-title">字大小</span>
                <span class="st-row-desc">{{ prefs.fontSize }}px</span>
              </div>
              <div class="st-row-action">
                <div class="st-size-ctl">
                  <button class="st-size-btn" @click="changeFont(-1)">A−</button>
                  <span class="st-size-val">{{ prefs.fontSize }}px</span>
                  <button class="st-size-btn" @click="changeFont(1)">A+</button>
                </div>
              </div>
            </div>
          </div>

          <!-- ② 质感：磨砂玻璃 + 界面透明度 —— 两者都作用在玻璃面板上，放同一张卡对照着调 -->
          <div class="st-card">
            <div class="st-row st-row-wrap">
              <div class="st-row-label">
                <span class="st-row-title">磨砂玻璃</span>
                <!-- ⚠️ 透明度和磨砂是一对：面板 100% 实色时背后没有东西可模糊，
                     调磨砂当然"看不出区别"。这里直接告诉他原因，别让人白调半天。 -->
                <span class="st-row-desc" v-if="prefs.bgMode === 'particle'">
                  粒子背景下自动使用「清晰」，避免磨砂把粒子糊掉；切回渐变背景即恢复
                </span>
                <span class="st-row-desc" v-else-if="prefs.uiOpacity >= 95">
                  透明度 100% 时面板是实色，看不出磨砂 —— 降到 70~80% 才有效
                </span>
                <span class="st-row-desc" v-else>清晰＝无模糊，浓雾＝厚玻璃</span>
              </div>
              <div class="st-row-action">
                <div class="st-seg" :class="{ 'is-off': prefs.bgMode === 'particle' }">
                  <button
                    v-for="(label, v) in { 0: '清晰', 1: '温和', 2: '浓雾' }"
                    :key="v"
                    type="button"
                    class="st-seg-btn"
                    :class="{ active: prefs.bgMode === 'particle' ? Number(v) === 0 : Number(prefs.glassTexture) === Number(v) }"
                    :disabled="prefs.bgMode === 'particle'"
                    @click="setPref('glassTexture', Number(v))"
                  >{{ label }}</button>
                </div>
              </div>
            </div>

            <!-- 磨砂预览：三档到底差在哪，只有「背后有细节」时才看得出来。
                 而本站布局是「侧栏 + 内容」两栏，内容永远不会滚到玻璃下方 →
                 调磨砂时整站几乎没有变化，这就是「看不出区别」的真因。
                 所以给一块自带彩色条纹与圆点的局部预览，玻璃片压在上面，
                 切档位时它自己会变 —— 不用去别的页面找证据。 -->
            <div class="st-glass-demo">
              <span class="st-glass-demo-bg"></span>
              <span class="st-glass-demo-pane">
                <svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-droplet"/></svg> 磨砂实时预览
              </span>
            </div>

            <div class="st-row">
              <div class="st-row-label">
                <span class="st-row-title">界面透明度</span>
                <span class="st-row-desc" v-if="prefs.bgMode === 'particle'">
                  粒子背景下固定 30%，让粒子透出来；切回渐变背景即恢复
                </span>
                <span class="st-row-desc" v-else-if="prefs.gradientBg === 'white'">
                  默认配色下固定 100%（实色）；换成其它配色后可调
                </span>
                <span class="st-row-desc" v-else>100% 实色 · 越低越透（下限 30%）</span>
              </div>
              <div class="st-row-action">
                <input
                  type="range"
                  class="st-range"
                  :class="{ 'is-off': prefs.bgMode === 'particle' || prefs.gradientBg === 'white' }"
                  min="30" max="100" step="5"
                  :value="prefs.bgMode === 'particle' ? 30 : (prefs.gradientBg === 'white' ? 100 : prefs.uiOpacity)"
                  :disabled="prefs.bgMode === 'particle' || prefs.gradientBg === 'white'"
                  @input="setPref('uiOpacity', Number($event.target.value))"
                />
                <span class="st-range-val">{{ prefs.bgMode === 'particle' ? 30 : (prefs.gradientBg === 'white' ? 100 : prefs.uiOpacity) }}%</span>
              </div>
            </div>
          </div>

          <!-- ③ 背景：渐变配色 / 粒子背景二选一 —— 与上面的主色、质感同属「外观」一组 -->
          <div class="st-bg-tabs">
            <button
              class="st-bg-tab" :class="{ active: prefs.bgMode === 'gradient' }"
              @click="setBgMode('gradient')"
            ><svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-palette"/></svg> 渐变背景</button>
            <button
              class="st-bg-tab" :class="{ active: prefs.bgMode === 'particle' }"
              @click="setBgMode('particle')"
            ><svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-wand"/></svg> 粒子背景</button>
          </div>

          <div class="st-card st-bg-panel">
            <!-- ① 主题配色（只在渐变模式下出现）：12 套「页面背景 + 欢迎区」成套配对。
                 ⚠️ 类名用 st-pal-* 而不是 st-theme-*：主题色球那边也叫 .st-theme-item，
                 同名会把两套完全不同的控件样式串在一起（之前就串了——主题色球被套上
                 灰边框和卡片底色，这就是「一排灰框、太矩形」的来源）。
                 2026-11-23 改形：色块里嵌的是**一团圆形欢迎区**（不是矩形小卡），
                 圆套圆，不再是一层套一层的方框。一排 6 个、共 2 行，白色排第一。 -->
            <div v-if="prefs.bgMode === 'gradient'" class="st-row st-row-col">
              <div class="st-row-label">
                <span class="st-row-title">主题配色</span>
                <span class="st-row-desc" v-if="isLocked('gradientBg')">
                  当前为普通档，主题配色由站点统一。开通 VIP 后可自由选择
                </span>
                <span class="st-row-desc" v-else>
                  外圈是页面背景、中间是欢迎区；选一套两处同变
                </span>
              </div>
              <div class="st-row-action st-pal-picker" :class="{ 'is-locked': isLocked('gradientBg') }">
                <button
                  v-for="t in HERO_THEMES"
                  :key="t.key"
                  type="button"
                  class="st-pal-item"
                  :class="{
                    active: prefs.gradientBg === t.key && prefs.heroTheme === t.key,
                    vip: t.vip && !userStore.hasBenefit('appearancePro'),
                  }"
                  :title="t.name"
                  @click="pickTheme(t)"
                >
                  <span class="st-pal-chip" :style="{ background: t.bg }">
                    <span
                      class="st-pal-hero"
                      :style="{ background: 'linear-gradient(' + (t.angle || '135deg') + ',' + t.from + ',' + t.via + ' 45%,' + t.to + ')' }"
                    ></span>
                    <i class="st-pal-dot" :style="{ background: t.accent }"></i>
                    <svg class="st-svg st-pal-check" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg>
                  </span>
                  <span class="st-pal-name">{{ t.name }}</span>
                  <em v-if="isLocked('gradientBg')" class="st-hero-lock"><svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-lock"/></svg></em>
                  <em v-else-if="t.vip && !userStore.hasBenefit('appearancePro')" class="st-hero-lock"><svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-crown"/></svg></em>
                </button>
              </div>
            </div>

            <!-- ② 粒子背景（只在粒子模式下出现）：6 款 3 列，上面是实时大预览 -->
            <template v-else>
            <div class="st-row st-row-col">
              <div class="st-row-label">
                <span class="st-row-title">实时预览</span>
                <span class="st-row-desc">所选效果铺满全站；深色背景自动切白字，浅色保持深色文字</span>
              </div>
              <div class="st-particle-live">
                <iframe id="particlePreview" title="粒子背景实时预览"
                  :src="'/动态背景预览.html?noctl=1&fx=0'" scrolling="no" allow="autoplay"
                  @load="onPreviewLoad"></iframe>
                <span class="st-particle-live-tag"><svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-play"/></svg> 实时</span>
              </div>
            </div>
            <div class="st-row st-row-col">
              <div class="st-row-label">
                <span class="st-row-title">选择效果</span>
                <span class="st-row-desc">3D 用 WebGL 自动旋转 · 2D 用 Canvas 绘制；点击即应用到全站</span>
              </div>
              <div class="st-particle-grid">
                <button
                  v-for="fx in PARTICLE_EFFECTS"
                  :key="fx.key"
                  type="button"
                  class="st-particle-card"
                  :class="{ active: prefs.bgParticle === fx.key }"
                  :title="fx.desc"
                  @click="pickParticle(fx.key)"
                >
                  <img class="st-particle-poster" :src="fx.poster" :alt="fx.name" loading="lazy">
                  <span class="st-particle-name">{{ fx.name }}</span>
                  <span class="st-particle-tag" :class="fx.light ? 'light' : 'dark'">{{ fx.tag }}</span>
                  <span v-if="prefs.bgParticle === fx.key" class="st-particle-check"><svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg></span>
                </button>
              </div>
            </div>
            </template>
          </div>
        </div>

        <!-- 手机端没有欢迎区中栏（时钟/倒计时只在桌面渲染），这组设置点了看不到任何效果
             → 手机上整组不渲染；桌面和 /appearance 桌面页保持原样。
             2026-11-23：关掉开关后，标题/日期两行直接收起 —— 关着还摆两个输入框没意义。 -->
        <div v-if="!isMobile" class="st-group">
          <div class="st-group-title">主页显示</div>
          <div class="st-card">
            <div class="st-row">
              <div class="st-row-label">
                <span class="st-row-title">欢迎区倒计时</span>
                <span class="st-row-desc">在首页欢迎区中栏显示「距某天还有多少天」</span>
              </div>
              <div class="st-row-action">
                <label class="st-toggle">
                  <input type="checkbox"
                    :checked="prefs.countdownEnabled !== false"
                    @change="setPref('countdownEnabled', $event.target.checked)" />
                  <span class="st-slider"></span>
                </label>
              </div>
            </div>

            <div v-if="prefs.countdownEnabled !== false" class="st-row st-row-wrap">
              <div class="st-row-label">
                <span class="st-row-title">标题</span>
                <span class="st-row-desc">显示在数字上方，如「距高考」</span>
              </div>
              <div class="st-row-action st-row-action-grow">
                <input
                  type="text"
                  class="st-input st-input-title"
                  maxlength="20"
                  placeholder="距高考"
                  :value="prefs.countdownTitle"
                  @input="setPref('countdownTitle', $event.target.value)"
                >
              </div>
            </div>

            <div v-if="prefs.countdownEnabled !== false" class="st-row">
              <div class="st-row-label">
                <span class="st-row-title">目标日期</span>
                <span class="st-row-desc">
                  留空跟随站点默认（{{ siteDefaultDate || '未设置' }}），四六级按考试周期自动滚动
                </span>
              </div>
              <div class="st-row-action">
                <input
                  type="date"
                  class="st-input"
                  :value="prefs.countdownDate || ''"
                  @input="setPref('countdownDate', $event.target.value)"
                >
                <button
                  v-if="prefs.countdownDate"
                  type="button"
                  class="st-btn ghost"
                  @click="setPref('countdownDate', '')"
                >恢复默认</button>
              </div>
            </div>
          </div>
        </div>

        <!-- 2026-11-23：删掉「背景音乐」整组（只是一句"去点顶栏音符按钮"的死说明，
             占一整张卡、点不了任何东西）和独立的「恢复默认」组
             （按钮已收进上方「外观」标题行右侧）。 -->
      </section>

      <!-- ==== 学习 ==== -->
      <section v-if="!only" class="st-section" :class="{ active: isActive('learning') }">
        <div class="st-group">
          <div class="st-group-title">学习节奏</div>
          <div class="st-card">
            <div class="st-row">
              <div class="st-row-label">
                <span class="st-row-title">每日学习目标</span>
                <span class="st-row-desc">每日完成多少个小节算达成目标</span>
              </div>
              <div class="st-row-action">
                <input type="number" class="st-input st-input-num" min="1" max="50" v-model.number="prefs.dailyGoal" @change="setPref('dailyGoal', prefs.dailyGoal)" />
                <span class="st-input-suffix">小节/天</span>
              </div>
            </div>
            <div class="st-row">
              <div class="st-row-label">
                <span class="st-row-title">自动标记完成</span>
                <span class="st-row-desc">学完小节后自动标记为完成</span>
              </div>
              <div class="st-row-action">
                <label class="st-toggle">
                  <input type="checkbox" :checked="prefs.autoMark" @change="setPref('autoMark', $event.target.checked)" />
                  <span class="st-slider"></span>
                </label>
              </div>
            </div>
            <div class="st-row">
              <div class="st-row-label">
                <span class="st-row-title">学习提醒</span>
                <span class="st-row-desc">到点通过浏览器通知提醒（页面打开时生效，首次需允许通知权限）</span>
              </div>
              <div class="st-row-action">
                <input v-if="prefs.studyReminder" type="time" class="st-input st-time" v-model="prefs.reminderTime" @change="setPref('reminderTime', prefs.reminderTime)" />
                <label class="st-toggle">
                  <input type="checkbox" :checked="prefs.studyReminder" @change="setPref('studyReminder', $event.target.checked)" />
                  <span class="st-slider"></span>
                </label>
              </div>
            </div>
            <div class="st-row">
              <div class="st-row-label">
                <span class="st-row-title">复习间隔</span>
                <span class="st-row-desc">已学内容多久后提醒复习</span>
              </div>
              <div class="st-row-action">
                <select class="st-select" :value="String(prefs.reviewInterval)" @change="setPref('reviewInterval', Number($event.target.value))">
                  <option value="1">1天后</option>
                  <option value="3">3天后</option>
                  <option value="7">7天后</option>
                  <option value="14">14天后</option>
                </select>
              </div>
            </div>
          </div>
        </div>

      </section>

      <!-- ==== 关于 ==== -->
      <section v-if="!only" class="st-section" :class="{ active: isActive('about') }">
        <div class="st-group">
          <div class="st-group-title">关于</div>
          <div class="st-card st-about-grid">
            <div class="st-about-item">
              <span class="st-about-label">应用名称</span>
              <span class="st-about-value">lab 研习室</span>
            </div>
            <div class="st-about-item">
              <span class="st-about-label">版本</span>
              <span class="st-about-value">{{ appVersion }}</span>
            </div>
            <div class="st-about-item">
              <span class="st-about-label">网站制作人</span>
              <span class="st-about-value">孤屿·行舟</span>
            </div>
            <div class="st-about-item">
              <span class="st-about-label">前端框架</span>
              <span class="st-about-value">Vue 3 + Vite</span>
            </div>
            <div class="st-about-item">
              <span class="st-about-label">状态管理</span>
              <span class="st-about-value">Pinia</span>
            </div>
            <div class="st-about-item">
              <span class="st-about-label">后端</span>
              <span class="st-about-value">Express + MySQL</span>
            </div>
            <div class="st-about-item">
              <span class="st-about-label">图标</span>
              <span class="st-about-value">FontAwesome 6</span>
            </div>
            <div class="st-about-item">
              <span class="st-about-label">ICP 备案</span>
              <span class="st-about-value">赣ICP备2026020554号</span>
            </div>
            <div class="st-about-item">
              <span class="st-about-label">公安备案</span>
              <span class="st-about-value">赣公网安备 36073102000247号</span>
            </div>
          </div>
          <p class="st-about-note">
            lab 研习室支持知识库学习、任务清单、学习记录、笔记与收藏、错题本、AI 答疑、成就徽章等功能。
            学习数据按「用户 × 站点」隔离存储于本地服务器。
            由制作人孤屿·行舟设计开发，感谢每一位使用者的支持。
          </p>
        </div>
      </section>

      <!-- ==== 帮助 ==== -->
      <section v-if="!only" class="st-section" :class="{ active: isActive('help') }">
        <div class="st-group">
          <div class="st-group-title">新手引导</div>
          <div class="st-card">
            <div class="st-row">
              <div class="st-row-label">
                <span class="st-row-title">重新查看引导</span>
                <span class="st-row-desc">重新播放一遍功能介绍，快速了解各功能的位置</span>
              </div>
              <div class="st-row-action">
                <button class="st-btn" @click="restartTour"><svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-compass"/></svg> 查看</button>
              </div>
            </div>
          </div>
        </div>

        <div class="st-group">
          <div class="st-group-title">
            常见问题
            <span class="st-faq-count">{{ faqTotal }} 条</span>
          </div>

          <div class="st-faq-search">
            <svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-search"/></svg>
            <input v-model="faqQuery" type="search" placeholder="搜一下：进度、试卷、配色、密码…" />
            <button v-if="faqQuery" type="button" @click="faqQuery = ''">清空</button>
          </div>

          <div class="st-card st-faq-card">
            <template v-for="g in faqGroups" :key="g.key">
              <div class="st-faq-group">{{ g.name }}</div>
              <div v-for="it in g.items" :key="it.id" class="st-faq-item">
                <button
                  type="button" class="st-faq-head" :class="{ open: isFaqOpen(it.id) }"
                  @click="toggleFaq(it.id)"
                >
                  <span class="st-faq-q">{{ it.q }}</span>
                  <svg class="st-svg st-faq-arrow" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-down"/></svg>
                </button>
                <div v-show="isFaqOpen(it.id)" class="st-faq-a">
                  <ul v-if="Array.isArray(it.a)">
                    <li v-for="(line, i) in it.a" :key="i">{{ line }}</li>
                  </ul>
                  <template v-else>{{ it.a }}</template>
                </div>
              </div>
            </template>

            <div v-if="!faqGroups.length" class="st-faq-empty">
              没搜到「{{ faqQuery }}」。换个词试试，或者直接把问题发给我们。
            </div>
          </div>

          <div class="st-faq-foot">
            <span>没找到答案？</span>
            <button type="button" class="st-btn" @click="fbOpen = true">
              <svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-send"/></svg> 提交反馈
            </button>
          </div>
        </div>
      </section>
    </div>

    <!-- 提交反馈弹窗（与顶栏入口共用同一组件） -->
    <FeedbackModal
      :visible="fbOpen"
      @close="fbOpen = false"
      @submitted="onFeedbackSubmitted"
    />

    <!-- 修改密码弹窗 -->
    <div v-if="pwdOpen" class="st-modal-mask" @click.self="pwdOpen = false">
      <div class="st-modal">
        <h3>修改密码</h3>
        <div class="st-field">
          <label>当前密码</label>
          <input type="password" v-model="pwdForm.currentPassword" autocomplete="current-password" />
        </div>
        <div class="st-field">
          <label>新密码</label>
          <input type="password" v-model="pwdForm.newPassword" autocomplete="new-password" minlength="6" />
          <div v-if="pwdStrength.label" class="st-pwd-strength">
            <span class="strength-bar"><span class="strength-fill" :class="pwdStrength.cls"></span></span>
            <span class="strength-text" :class="'is-' + pwdStrength.cls">密码强度：{{ pwdStrength.label }}</span>
          </div>
        </div>
        <div class="st-field">
          <label>确认新密码</label>
          <input type="password" v-model="pwdForm.confirmPassword" autocomplete="new-password" />
          <div v-if="pwdMatch !== null" class="st-pwd-match" :class="pwdMatch ? 'match' : 'mismatch'">
            {{ pwdMatch ? '两次密码一致' : '两次输入的密码不一致' }}
          </div>
        </div>
        <div class="st-pwd-others">
          <label class="st-check">
            <input type="checkbox" v-model="forceLogoutOthers" />
            <span>修改后所有设备需重新登录</span>
          </label>
        </div>
        <div class="st-modal-actions">
          <button class="st-btn" @click="pwdOpen = false">取消</button>
          <button class="st-btn primary" @click="submitPassword">确认修改</button>
        </div>
      </div>
    </div>

    <!-- 编辑资料弹窗 -->
    <div v-if="editOpen" class="st-modal-mask" @click.self="editOpen = false">
      <div class="st-modal st-modal-wide">
        <h3>修改资料</h3>
        <div class="st-avatar-edit">
          <div class="st-avatar-edit-wrap">
            <template v-if="editForm.avatar">
              <img :src="editForm.avatar" alt="头像" class="st-avatar-edit-preview" />
            </template>
            <span v-else class="st-avatar-edit-preview st-avatar-edit-fallback">{{ avatarInitial }}</span>
            <label for="avatarFileInput" class="st-avatar-edit-btn"><svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-camera"/></svg></label>
            <input id="avatarFileInput" type="file" accept="image/*" style="display:none" @change="onAvatarChange" />
          </div>
          <p class="st-avatar-tip">点击相机图标更换头像，超大会自动压缩</p>
        </div>
        <div class="st-field">
          <label>昵称</label>
          <input type="text" v-model="editForm.displayName" maxlength="20" placeholder="给自己起个昵称" />
          <span class="st-field-count">{{ editForm.displayName.length }}/20</span>
        </div>
        <div class="st-field">
          <label>个性签名</label>
          <input type="text" v-model="editForm.signature" maxlength="50" placeholder="说点什么介绍自己吧" />
          <span class="st-field-count">{{ editForm.signature.length }}/50</span>
        </div>
        <div v-if="editErr" class="st-edit-err">{{ editErr }}</div>
        <div class="st-modal-actions">
          <button class="st-btn" @click="editOpen = false">取消</button>
          <button class="st-btn primary" @click="saveProfile"><svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg> 保存</button>
        </div>
      </div>
    </div>

  </div>

  <!-- 保存提示 -->
  <transition name="st-toast-fade">
    <div v-if="toast" class="st-toast">
      <svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check-circle"/></svg>{{ toast }}
    </div>
  </transition>

  <!-- 底部悬浮返回 -->
  <button class="st-back-fab" title="返回" @click="goBack"><svg class="st-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg> 返回</button>
</template>

<style>
@import './settings.css';
.st-toast-fade-enter-active, .st-toast-fade-leave-active { transition: opacity .25s ease, transform .25s ease; }
.st-toast-fade-enter-from, .st-toast-fade-leave-to { opacity: 0; transform: translate(-50%, 10px); }
</style>