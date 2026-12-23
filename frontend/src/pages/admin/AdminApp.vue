<template>
  <!-- ==================== 启动遮罩：鉴权检查完成前不暴露任何内容 ==================== -->
  <div v-if="booting" class="boot-mask">
    <div class="boot-card">
      <div class="boot-logo"><img src="/image/logo/logo-english.png" alt="研习室" draggable="false" /></div>
      <div class="boot-spin"><svg class="ui-svg ui-spin" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg></div>
      <p class="boot-text">正在验证会话…</p>
    </div>
  </div>

  <!-- ==================== 登录视图 ==================== -->
  <div v-else-if="!loggedIn" class="admin-login">
    <div class="admin-login-brand">
      <div class="brand-inner">
        <div class="brand-mark">
          <span class="seal"><img src="/image/logo/logo-english.png" alt="研习室" draggable="false" /></span>
          <div class="brand-mark-text">
            <span class="brand-name">研习室</span>
            <span class="brand-sub">ADMIN CONSOLE · C·STUDY LAB</span>
          </div>
        </div>

        <div class="brand-hero">
          <p class="brand-eyebrow">管理控制台</p>
          <h1>内容 · 用户 · 数据<span class="brand-dot-accent"></span><br />集中管理与运维</h1>
          <p class="brand-desc">
            知识库维护、用户与会员管理、内容安全与系统运维，一站完成。数据实时同步，安全可控。
          </p>
          <div class="brand-rules">
            <span><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check-circle"/></svg> 数据实时同步</span>
            <span class="brand-rules-dot"></span>
            <span><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-lock"/></svg> 安全鉴权</span>
          </div>
        </div>

        <div class="brand-foot">
          <span v-for="n in 3" :key="n" class="brand-dot"></span>
          <span>系统运行中 · v{{ version }}</span>
        </div>
      </div>
    </div>

    <div class="admin-login-form">
      <form class="login-card" @submit.prevent="doLogin">
        <div class="login-seal"><img src="/image/logo/logo-english.png" alt="研习室" draggable="false" /></div>
        <h2>管理员登录</h2>
        <p class="login-hint">请使用管理员账号进入控制台</p>

        <div class="field">
          <label>账号</label>
          <input
            v-model.trim="loginForm.username"
            class="input"
            type="text"
            placeholder="请输入管理员账号"
            autocomplete="username"
            :disabled="loginLoading"
          />
        </div>
        <div class="field">
          <label>密码</label>
          <div class="login-pw">
            <input
              v-model="loginForm.password"
              class="input"
              :type="showPw ? 'text' : 'password'"
              placeholder="请输入密码"
              autocomplete="current-password"
              :disabled="loginLoading"
            />
            <button type="button" class="login-pw-toggle" @click="showPw = !showPw" tabindex="-1">
              <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(showPw ? 'eye-slash' : 'eye')"/></svg>
            </button>
          </div>
        </div>

        <p v-if="loginError" class="login-error">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-exclamation"/></svg>{{ loginError }}
        </p>

        <button class="btn btn-primary login-submit" type="submit" :disabled="loginLoading">
          <svg class="ui-svg ui-spin" v-if="loginLoading" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg>
          <svg class="ui-svg" v-else aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-right-to-bracket"/></svg>
          {{ loginLoading ? '正在验证…' : '进入控制台' }}
        </button>

        <a class="login-back" href="/login.html">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg>返回主站登录
        </a>
      </form>
    </div>
  </div>

  <!-- ==================== 主框架 ==================== -->
  <div v-else class="admin-shell">
    <!-- 侧边栏 -->
    <aside class="admin-sidebar" :class="{ open: sidebarOpen }">
      <div class="sb-brand">
        <span class="seal sb-seal"><img src="/image/logo/logo-english.png" alt="研习室" draggable="false" /></span>
        <div class="sb-brand-text">
          <span class="sb-name">研习室后台</span>
          <span class="sb-sub">ADMIN CONSOLE</span>
        </div>
      </div>

      <nav class="sb-nav">
        <template v-for="group in navGroups" :key="group.title">
          <p class="sb-group">{{ group.title }}</p>
          <button
            v-for="item in group.items"
            :key="item.key"
            class="sb-item"
            :class="{ active: activeView === item.key }"
            @click="go(item)"
          >
            <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(item.icon)"/></svg>
            <span>{{ item.label }}</span>
            <span v-if="item.badge" class="sb-badge">{{ item.badge }}</span>
          </button>
        </template>
      </nav>

      <div class="sb-foot">
        <div class="sb-admin">
          <span class="sb-admin-seal"><img class="sb-admin-img" src="/image/ui/admin.png" alt="头像" draggable="false" /></span>
          <div class="sb-admin-info">
            <span class="sb-admin-name">{{ admin.displayName || admin.username }}</span>
            <span class="sb-admin-role">{{ admin.role || '管理员' }}</span>
          </div>
          <button class="sb-logout" title="退出登录" @click="doLogout">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-right-from-bracket"/></svg>
          </button>
        </div>
      </div>
    </aside>
    <div class="sb-mask" :class="{ open: sidebarOpen }" @click="sidebarOpen = false"></div>

    <!-- 主区域 -->
    <div class="admin-main">
      <header class="admin-topbar">
        <button class="tb-menu" @click="sidebarOpen = !sidebarOpen">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-bars"/></svg>
        </button>
        <div class="tb-title">
          <div class="crumb-row">
            <span class="crumb"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-home"/></svg>研习室控制台</span>
            <span class="crumb-sep">/</span>
            <span class="crumb current">{{ currentNav.label }}</span>
          </div>
          <h1>{{ currentNav.label }}</h1>
        </div>
        <div class="tb-actions">
          <button class="btn btn-ghost btn-sm" title="全屏" @click="toggleFullscreen">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-expand"/></svg>
          </button>
          <button class="btn btn-secondary btn-sm" @click="refreshCurrent">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-rotate"/></svg>刷新
          </button>
          <a class="btn btn-ghost btn-sm" href="/home" target="_blank" rel="noopener">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-up-right-from-square"/></svg>主站
          </a>

          <!-- 全局站点切换（P1：与内容/拓展等视图共享 siteStore） -->
          <div class="tb-site" v-if="siteStore.sites && siteStore.sites.length">
            <select
              class="tb-site-select"
              :value="siteStore.currentSite"
              @change="onGlobalSiteSwitch($event.target.value)"
              title="全局站点"
            >
              <option v-for="s in siteStore.sites" :key="s.key" :value="s.key">{{ s.name }}</option>
            </select>
          </div>

          <!-- 管理员下拉 -->
          <div class="tb-admin" :class="{ open: adminMenuOpen }">
            <button class="tb-admin-btn" @click="adminMenuOpen = !adminMenuOpen">
              <span class="tb-admin-seal"><img class="tz-img" src="/image/ui/admin.png" alt="头像" draggable="false" /></span>
              <span class="tb-admin-name">{{ admin.displayName || admin.username }}</span>
              <svg class="ui-svg tb-admin-arrow" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-down"/></svg>
            </button>
            <div class="tb-admin-dropdown" @click="adminMenuOpen = false">
              <div class="tad-head">
                <span class="tad-seal"><img class="tz-img" src="/image/ui/admin.png" alt="头像" draggable="false" /></span>
                <div>
                  <div class="tad-name">{{ admin.displayName || admin.username }}</div>
                  <div class="tad-role"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-shield-halved"/></svg>{{ admin.role || '管理员' }}</div>
                </div>
              </div>
              <div class="tad-divider"></div>
              <button class="tad-item" @click="openChangePw">
                <svg class="ui-svg tad-ico tad-ico-teal" aria-hidden="true"><use href="/icons/nav-icons.svg#i-key"/></svg>修改密码
              </button>
              <button class="tad-item" @click="refreshCurrent">
                <svg class="ui-svg tad-ico tad-ico-orange" aria-hidden="true"><use href="/icons/nav-icons.svg#i-rotate"/></svg>刷新数据
              </button>
              <div class="tad-divider"></div>
              <button class="tad-item tad-danger" @click="doLogout">
                <svg class="ui-svg tad-ico" aria-hidden="true"><use href="/icons/nav-icons.svg#i-right-from-bracket"/></svg>退出登录
              </button>
            </div>
            <div v-if="adminMenuOpen" class="tad-mask" @click="adminMenuOpen = false"></div>
          </div>
        </div>
      </header>

      <main class="admin-content" :key="activeView">
        <component :is="currentView" :ref="setViewRef" />
      </main>
    </div>

    <!-- Toast -->
    <div class="toast-wrap" aria-live="polite" aria-atomic="false">
      <div
        v-for="t in toasts"
        :key="t.id"
        class="toast"
        :class="['toast-' + t.type, t.type]"
        role="status"
        @click="dismissToast(t.id)"
      >
        <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(t.type === 'success' ? 'circle-check' : t.type === 'error' ? 'circle-xmark' : t.type === 'warning' ? 'triangle-exclamation' : 'circle-info')"/></svg>
        <span class="toast-msg">{{ t.msg }}</span>
        <button class="toast-close" aria-label="关闭提示" @click.stop="dismissToast(t.id)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
      </div>
    </div>

    <!-- Confirm 弹窗 -->
    <div
      v-if="confirmState.show"
      class="modal-mask"
      role="presentation"
      @click.self="resolveConfirm(false)"
      @keydown.esc="resolveConfirm(false)"
    >
      <div
        class="modal"
        :class="{ 'modal--danger': confirmState.danger }"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        tabindex="-1"
      >
        <div class="modal-head">
          <h3 id="confirm-modal-title">
            <svg class="ui-svg" v-if="confirmState.danger" style="color: var(--red)" aria-hidden="true"><use href="/icons/nav-icons.svg#i-triangle-exclamation"/></svg>
            {{ confirmState.title }}
          </h3>
          <button class="modal-close" aria-label="关闭弹窗" @click="resolveConfirm(false)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>
        <div class="modal-body">
          <p class="confirm-msg">{{ confirmState.message }}</p>
          <div v-if="confirmState.requireText" class="field" style="margin-top: 14px; margin-bottom: 0">
            <label for="confirm-typed">输入「{{ confirmState.requireText }}」以确认</label>
            <input
              id="confirm-typed"
              ref="confirmInput"
              v-model="confirmState.typed"
              class="input"
              :placeholder="confirmState.requireText"
              @keydown.enter="confirmState.requireText && confirmState.typed === confirmState.requireText && resolveConfirm(true)"
            />
          </div>
        </div>
        <div class="modal-foot">
          <button ref="confirmCancel" class="btn btn-secondary" @click="resolveConfirm(false)">取消</button>
          <button
            ref="confirmOk"
            class="btn"
            :class="confirmState.danger ? 'btn-danger' : 'btn-primary'"
            :disabled="confirmDisabled()"
            @click="resolveConfirm(true)"
          >
            确认
          </button>
        </div>
      </div>
    </div>

    <!-- 修改管理员密码弹窗 -->
    <div v-if="pwModal.show" class="modal-mask" role="presentation" @click.self="pwModal.show = false" @keydown.esc="pwModal.show = false">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="pw-modal-title" tabindex="-1">
        <div class="modal-head">
          <h3 id="pw-modal-title"><svg class="ui-svg" style="color: var(--teal); margin-right: 7px" aria-hidden="true"><use href="/icons/nav-icons.svg#i-key"/></svg>修改管理员密码</h3>
          <button class="modal-close" aria-label="关闭弹窗" @click="pwModal.show = false"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>
        <div class="modal-body">
          <div class="field">
            <label for="pw-old">当前密码</label>
            <input id="pw-old" ref="pwOldInput" v-model="pwModal.oldPassword" class="input" type="password" placeholder="请输入当前管理员密码" />
          </div>
          <div class="field">
            <label for="pw-new">新密码</label>
            <input id="pw-new" v-model="pwModal.newPassword" class="input" type="password" placeholder="至少 6 位" />
          </div>
          <div class="field" style="margin-bottom: 0">
            <label for="pw-confirm">确认新密码</label>
            <input id="pw-confirm" v-model="pwModal.confirmPw" class="input" type="password" placeholder="再次输入新密码" @keyup.enter="saveChangePw" />
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-secondary" @click="pwModal.show = false">取消</button>
          <button class="btn btn-primary" :disabled="pwModal.loading" @click="saveChangePw">
            <svg class="ui-svg ui-spin" v-if="pwModal.loading" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg>
            {{ pwModal.loading ? '提交中…' : '确认修改' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { iconHref } from '@/uiIcon';
import { ref, reactive, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import http, { onUnauthorized, toasts, confirmState, resolveConfirm, toast, queryAdminLeave, dismissToast, setAdminCsrfToken } from './api.js';
import { useSiteStore } from './stores/site.js';

import DashboardView from './views/DashboardView.vue';
import UsersView from './views/UsersView.vue';
import ContentView from './views/ContentView.vue';
import SitesView from './views/SitesView.vue';
import ExtensionsView from './views/ExtensionsView.vue';
import NoticesView from './views/NoticesView.vue';
import ContentGuardView from './views/ContentGuardView.vue';
import VipView from './views/VipView.vue';
import AppearanceView from './views/AppearanceView.vue';
import SystemView from './views/SystemView.vue';

const version = __APP_VERSION__;

const siteStore = useSiteStore();

/* ---------- 鉴权状态 ---------- */
const loggedIn = ref(false);
const admin = ref({});
const booting = ref(true);

const loginForm = reactive({ username: '', password: '' });
const showPw = ref(false);
const loginLoading = ref(false);
const loginError = ref('');

/* ---------- 导航（分组：总览 / 用户 / 内容 / 系统）---------- */
const navGroups = [
  {
    title: '总览',
    items: [{ key: 'dashboard', label: '数据概览', icon: 'chart-line' }],
  },
  {
    title: '用户',
    items: [
      { key: 'users', label: '用户管理', icon: 'users' },
      { key: 'vip', label: '会员管理', icon: 'crown' },
    ],
  },
  {
    title: '内容',
    items: [
      { key: 'content', label: '内容管理', icon: 'book-open' },
      { key: 'sites', label: '站点管理', icon: 'sitemap' },
      { key: 'extensions', label: '拓展资料', icon: 'folder-open' },
      { key: 'notices', label: '功能公告', icon: 'bullhorn' },
      { key: 'appearance', label: '外观设置', icon: 'palette' },
      { key: 'content-guard', label: '内容安全', icon: 'shield-halved' },
    ],
  },
  {
    title: '系统',
    items: [{ key: 'system', label: '系统运维', icon: 'gears' }],
  },
];
const navItems = navGroups.flatMap((g) => g.items);

const viewMap = {
  dashboard: DashboardView,
  users: UsersView,
  vip: VipView,
  content: ContentView,
  sites: SitesView,
  extensions: ExtensionsView,
  notices: NoticesView,
  appearance: AppearanceView,
  'content-guard': ContentGuardView,
  system: SystemView,
};

/* ---------- 弹窗可访问性：Esc 关闭 + 焦点管理 + 关闭后回焦 ---------- */
const confirmInput = ref(null);
const confirmCancel = ref(null);
const confirmOk = ref(null);
const pwOldInput = ref(null);
let lastFocused = null;

// 【修复】pwModal 必须先声明，再被下方 watch(() => pwModal.show) 引用；
// 否则声明在 watch 之后会造成 TDZ（生产压缩后表现为 Cannot access 'H' before initialization），
// 摧毁组件响应式，导致删除确认弹窗的"确认"按钮卡死为禁用、无法删除。
const pwModal = reactive({
  show: false, oldPassword: '', newPassword: '', confirmPw: '', loading: false,
});

function focusModal(el) { if (el && typeof el.focus === 'function') el.focus(); }

watch(() => confirmState.show, (v) => {
  if (v) {
    lastFocused = document.activeElement;
    nextTick(() => {
      const el = confirmState.requireText ? confirmInput.value : confirmOk.value;
      focusModal(el);
    });
  } else {
    nextTick(() => focusModal(lastFocused));
  }
});

watch(() => pwModal.show, (v) => {
  if (v) {
    if (!lastFocused) lastFocused = document.activeElement;
    nextTick(() => focusModal(pwOldInput.value));
  } else {
    nextTick(() => focusModal(lastFocused));
  }
});

function onGlobalKeydown(e) {
  if (e.key !== 'Escape') return;
  if (confirmState.show) { e.preventDefault(); resolveConfirm(false); }
  else if (pwModal.show) { e.preventDefault(); pwModal.show = false; }
}

const activeView = ref('dashboard');
const sidebarOpen = ref(false);
const adminMenuOpen = ref(false);

// 确认按钮是否禁用：仅当要求输入指定文本（requireText）且尚未输对时禁用。
// 独立成方法而非内联表达式，规避布尔属性直接绑定 && 复合表达式在部分构建下被错误求值的问题。
function confirmDisabled() {
  const rt = confirmState.requireText;
  return !!(rt && confirmState.typed !== rt);
}

const currentNav = computed(() => navItems.find((n) => n.key === activeView.value) || navItems[0]);
const currentView = computed(() => viewMap[activeView.value]);

function go(item) {
  if (!viewMap[item.key]) return;
  if (item.key === activeView.value) return;
  leaveGuard(item.key);
}

// 统一离开守卫：先询问是否丢弃未保存内容，再切换视图 / 更新 hash
async function leaveGuard(targetKey) {
  if (!(await queryAdminLeave())) return;
  activeView.value = targetKey;
  sidebarOpen.value = false;
  adminMenuOpen.value = false;
  if (location.hash !== '#/' + targetKey) location.hash = '#/' + targetKey;
}

/* ---------- 顶栏工具：全屏切换 ---------- */
function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => toast('当前浏览器不支持全屏', 'error'));
  } else {
    document.exitFullscreen?.();
  }
}

/* ---------- 管理员修改自身密码弹窗 ---------- */
function openChangePw() {
  adminMenuOpen.value = false;
  Object.assign(pwModal, { show: true, oldPassword: '', newPassword: '', confirmPw: '', loading: false });
}
async function saveChangePw() {
  if (!pwModal.oldPassword) return toast('请输入原密码', 'error');
  if (!pwModal.newPassword || pwModal.newPassword.length < 6) return toast('新密码至少 6 位', 'error');
  if (pwModal.newPassword !== pwModal.confirmPw) return toast('两次输入的新密码不一致', 'error');
  pwModal.loading = true;
  try {
    await http('/api/admin/self/change-password', {
      method: 'POST',
      body: { oldPassword: pwModal.oldPassword, newPassword: pwModal.newPassword },
    });
    toast('密码已修改，请牢记新密码');
    pwModal.show = false;
  } catch (e) {
    toast(e.message, 'error');
  }
  pwModal.loading = false;
}

/* ---------- 顶栏全局切站：先问离开守卫（未保存内容），再切换 ---------- */
async function onGlobalSiteSwitch(key) {
  if (siteStore.currentSite === key) return;
  if (!(await queryAdminLeave())) return; // 视图有未保存内容且用户取消，放弃切换
  siteStore.switchSite(key); // 各视图 watch(currentSite) 自行清理与重载
}

/* ---------- 刷新当前视图（子组件需暴露 load()）---------- */
let viewRef = null;
function setViewRef(el) {
  viewRef = el;
}
function refreshCurrent() {
  if (viewRef && typeof viewRef.load === 'function') {
    viewRef.load();
    toast('已刷新');
  }
}

/* ---------- 登录 / 登出 ---------- */
async function doLogin() {
  loginError.value = '';
  if (!loginForm.username || !loginForm.password) {
    loginError.value = '请输入账号和密码';
    return;
  }
  loginLoading.value = true;
  try {
    const data = await http('/api/admin/login', { method: 'POST', body: loginForm });
    // 登录时 session 被 regenerate，服务端随之下发新的 CSRF token。
    // 必须接住，否则后台后续每个写请求都会被拦成 403。
    setAdminCsrfToken(data.csrfToken);
    admin.value = data.admin;
    loggedIn.value = true;
    toast('欢迎回来，' + (data.admin.displayName || data.admin.username));
  } catch (e) {
    loginError.value = e.message || '登录失败';
  } finally {
    loginLoading.value = false;
  }
}

async function doLogout() {
  if (!(await queryAdminLeave())) return;
  try {
    await http('/api/admin/logout', { method: 'POST' });
  } catch (e) { /* 忽略登出错误 */ }
  loggedIn.value = false;
  admin.value = {};
  loginForm.password = '';
  loginError.value = '';
  toast('已退出登录');
}

/* ---------- 401 统一处理 ---------- */
onUnauthorized(() => {
  if (loggedIn.value) {
    loggedIn.value = false;
    admin.value = {};
    loginError.value = '会话已过期，请重新登录';
    toast('会话已过期，请重新登录', 'error');
    // 回到登录页时清除 hash，避免登录后立即跳到失效页面
    location.hash = '';
  }
});

/* ---------- 启动 ---------- */
onMounted(async () => {
  // 全局 Esc：关闭弹窗（焦点可能在 body/非弹窗元素时也能响应）
  window.addEventListener('keydown', onGlobalKeydown);
  let isAdmin = false;
  // 登录后拉取全局站点列表（未登录时 fetchSites 静默失败，不影响登录流程）
  siteStore.loadSites();
  try {
    const data = await http('/api/admin/status');
    if (data.loggedIn) {
      admin.value = data.admin;
      loggedIn.value = true;
      isAdmin = true;
    }
  } catch (e) { /* 未登录：保持登录视图 */ }
  // 从 hash 恢复视图（仅当已登录时才应用，避免未登录时视图状态被污染）
  if (isAdmin) applyHash();
  booting.value = false;
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKeydown);
});

// 监听地址栏 hash 变化（前进/后退/手动输入）
window.addEventListener('hashchange', () => {
  // 【hash 路由守卫】：未登录时任何 hash 变化都不生效，防止用户手动输入 #/users 等绕过
  if (!loggedIn.value) {
    // 清除可能被设置的无效 hash，保持登录页干净
    if (location.hash && location.hash !== '#/') {
      history.replaceState(null, '', location.pathname);
    }
    return;
  }
  applyHashIfClear();
});

async function applyHashIfClear() {
  if (!(await queryAdminLeave())) {
    // 被拦截：恢复原视图，避免产生连续 hash 变化死循环
    history.replaceState(null, '', '#/' + activeView.value);
    return;
  }
  applyHash();
}

function applyHash() {
  // ⚠️ 必须是 [\w-]+：\w 不包含连字符，'content-guard' 会被截成 'content'，
  //    导致「内容安全」既点不进去、手输 #/content-guard 也落在「内容管理」上（2026-11-30 修）。
  const m = (location.hash || '').match(/^#\/([\w-]+)/);
  if (m && viewMap[m[1]]) activeView.value = m[1];
}
</script>

<style scoped>
/* ============================================================
   纸墨 · 编辑部工作台 —— AdminApp 框架样式
   印章 / 墨绿 / 朱砂 / 发丝细线 / 克制留白
   ============================================================ */

/* ---------- 通用印章 ---------- */
.seal {
  display: inline-grid;
  place-items: center;
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  border-radius: 10px;
  overflow: hidden;
}
.seal img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.seal-char {
  font-family: var(--font-serif);
  font-weight: 900;
  font-size: 22px;
  line-height: 1;
}

/* ==================== 启动遮罩 ==================== */
.boot-mask {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: grid;
  place-items: center;
  background: var(--bg);
  animation: bootFade 260ms ease;
}
@keyframes bootFade { from { opacity: 0; } to { opacity: 1; } }
.boot-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  color: var(--ink);
}
.boot-logo {
  width: 72px;
  height: 72px;
  border-radius: 16px;
  display: grid;
  place-items: center;
  overflow: hidden;
  box-shadow: var(--shadow-card);
  animation: bootPulse 2s ease infinite;
}
.boot-logo img { width: 100%; height: 100%; object-fit: cover; display: block; }
@keyframes bootPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.05); } }
.boot-spin { font-size: 18px; color: var(--teal); }
.boot-text { margin: 0; font-size: 12.5px; color: var(--muted); letter-spacing: 0.08em; }

/* ==================== 登录页 ==================== */

.admin-login {
  display: grid;
  grid-template-columns: minmax(400px, 46%) 1fr;
  min-height: 100vh;
}

/* 左侧品牌区：柔和蓝调渐变 */
.admin-login-brand {
  position: relative;
  overflow: hidden;
  background:
    radial-gradient(900px 520px at 85% -10%, rgba(37, 99, 235, 0.12), transparent 55%),
    radial-gradient(700px 460px at 8% 108%, rgba(180, 129, 42, 0.10), transparent 55%),
    var(--bg);
  color: var(--ink);
}
.brand-inner {
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 48px 56px;
}
.brand-mark { display: flex; align-items: center; gap: 14px; }
.brand-mark-text { display: flex; flex-direction: column; }
.brand-name {
  font-size: 20px;
  font-weight: 800;
  letter-spacing: 0.02em;
}
.brand-sub {
  font-size: 9px;
  letter-spacing: 0.2em;
  color: var(--muted);
  margin-top: 3px;
}

.brand-hero { margin: auto 0; max-width: 420px; }
.brand-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.18em;
  color: var(--teal);
  margin-bottom: 18px;
}
.brand-eyebrow::before { content: ''; width: 24px; height: 2px; background: var(--teal); }
.brand-hero h1 {
  font-size: clamp(26px, 3.2vw, 38px);
  line-height: 1.35;
  font-weight: 800;
  letter-spacing: 0.01em;
  margin: 0 0 16px;
}
.brand-dot-accent {
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-left: 8px;
  border-radius: 50%;
  background: var(--teal);
  vertical-align: middle;
}
.brand-desc {
  color: var(--muted);
  font-size: 14px;
  line-height: 1.8;
  margin: 0 0 26px;
}
.brand-rules {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  color: var(--muted);
}.brand-rules .ui-svg { color: var(--teal); margin-right: 5px; }
.brand-rules-dot {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--line);
}

.brand-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--muted);
}
.brand-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--green);
}

/* 右侧表单区 */
.admin-login-form {
  display: grid;
  place-items: center;
  padding: 40px 24px;
  background: var(--bg);
}
.login-card {
  width: 100%;
  max-width: 400px;
  background: #fff;
  border: 1px solid var(--line-soft);
  border-radius: var(--radius-lg);
  padding: 36px 38px 30px;
  box-shadow: var(--shadow-card);
  text-align: center;
  animation: cardIn 400ms cubic-bezier(0.34, 1.2, 0.64, 1);
}
@keyframes cardIn { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }

.login-seal {
  width: 64px;
  height: 64px;
  margin: 0 auto 18px;
  display: grid;
  place-items: center;
  border-radius: 14px;
  overflow: hidden;
  box-shadow: var(--shadow-card);
}
.login-seal img { width: 100%; height: 100%; object-fit: cover; display: block; }

.login-card h2 {
  font-family: var(--font-serif);
  font-size: 21px;
  font-weight: 700;
  margin: 0 0 5px;
}
.login-hint { color: var(--muted); font-size: 12.5px; margin: 0 0 24px; }

.login-card .field { text-align: left; }
.login-card .field label { font-size: 12px; }

.login-pw { position: relative; }
.login-pw .input { padding-right: 38px; }
.login-pw-toggle {
  position: absolute;
  right: 6px;
  top: 50%;
  transform: translateY(-50%);
  width: 28px;
  height: 28px;
  border-radius: 7px;
  color: var(--muted);
  font-size: 13px;
}
.login-pw-toggle:hover { color: var(--teal); background: var(--teal-light); }

.login-error {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 2px 0 12px;
  padding: 9px 12px;
  border-radius: 9px;
  background: var(--red-light);
  color: var(--red);
  font-size: 12.5px;
  font-weight: 600;
  text-align: left;
}

.login-submit { width: 100%; justify-content: center; padding: 11px; font-size: 14px; margin-top: 6px; }

.login-back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 18px;
  font-size: 12.5px;
  color: var(--muted);
  text-decoration: none;
}
.login-back:hover { color: var(--teal); }

/* ==================== 主框架 ==================== */

.admin-shell {
  display: flex;
  height: 100vh;
  overflow: hidden;
}

/* ---- 侧边栏：纸白 + 发丝边线 ---- */
.admin-sidebar {
  width: 232px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  background: #fff;
  border-right: 1px solid var(--line-soft);
  z-index: 60;
  transition: transform 240ms ease;
}

.sb-brand {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 20px 20px 16px;
  border-bottom: 1px solid var(--line-soft);
}
.sb-seal { width: 38px; height: 38px; border-radius: 9px; }
.sb-seal img { width: 100%; height: 100%; object-fit: cover; display: block; }
.sb-brand-text { display: flex; flex-direction: column; }
.sb-name {
  font-family: var(--font-serif);
  font-size: 15.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
}
.sb-sub { font-size: 9px; letter-spacing: 0.24em; color: var(--muted); margin-top: 2px; }

.sb-nav { flex: 1; overflow-y: auto; padding: 14px 12px; }
.sb-nav::-webkit-scrollbar { width: 4px; }
.sb-nav::-webkit-scrollbar-thumb { background: #d5d2c8; }

.sb-group {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.18em;
  color: #a8a49a;
  padding: 8px 10px 7px;
  margin: 0;
}
.sb-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 11px;
  width: 100%;
  padding: 10px 12px;
  margin-bottom: 2px;
  border-radius: 9px;
  color: var(--muted);
  font-size: 13.5px;
  font-weight: 600;
  text-align: left;
  transition: all 160ms;
}.sb-item .ui-svg { width: 17px; text-align: center; font-size: 13.5px; }
.sb-external {
  margin-left: auto;
  font-size: 10px !important;
  width: auto !important;
  opacity: 0.5;
}
.sb-item:hover { color: var(--teal-dark); background: var(--teal-light); }
.sb-item.active {
  color: #fff;
  background: var(--teal);
  box-shadow: 0 3px 10px rgba(33, 107, 87, 0.25);
}
.sb-item.active::before {
  content: '';
  position: absolute;
  left: -12px;
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 18px;
  border-radius: 99px;
  background: var(--orange);
}
.sb-badge {
  margin-left: auto;
  padding: 1px 7px;
  border-radius: 99px;
  background: var(--orange);
  color: #fff;
  font-size: 10px;
  font-weight: 800;
}

.sb-foot { padding: 14px; border-top: 1px solid var(--line-soft); }
.sb-admin {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 10px;
  border-radius: 11px;
  background: var(--bg);
  border: 1px solid var(--line-soft);
}
.sb-admin-seal {
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border: 1.5px solid var(--teal);
  border-radius: 8px;
  background: var(--teal-light);
  overflow: hidden;
}
.sb-admin-imgs .sb-admin-img, .sb-admin-img { width: 100%; height: 100%; object-fit: cover; border-radius: 6px; display: block; }
.sb-admin-seal .seal-char { font-size: 15px; }
.sb-admin-info { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.sb-admin-name {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sb-admin-role { font-size: 10.5px; color: var(--teal); }
.sb-logout {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  color: var(--muted);
  font-size: 12.5px;
  flex-shrink: 0;
}
.sb-logout:hover { color: var(--red); background: var(--red-light); }

.sb-mask { display: none; }

/* ---- 主区域 ---- */
.admin-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
}

.admin-topbar {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 0 26px;
  height: 64px;
  flex-shrink: 0;
  background: #fff;
  border-bottom: 1px solid var(--line-soft);
  position: sticky;
  top: 0;
  z-index: 50;
}
.tb-menu { display: none; }
.tb-title { min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 2px; }
.crumb-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: var(--muted);
}
.crumb-row .crumb.current { color: var(--ink); font-weight: 500; }.crumb .ui-svg { margin-right: 4px; opacity: 0.6; }
.crumb-sep { color: var(--line); }
.tb-title h1 {
  font-family: var(--font-serif);
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.01em;
  white-space: nowrap;
  margin: 0;
  line-height: 1.3;
}
.tb-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  position: relative;
}

/* ---------- 管理员下拉 ---------- */
.tb-site-select {
  appearance: auto;
  height: 32px;
  min-width: 110px;
  max-width: 150px;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid var(--line);
  background: #fff;
  color: var(--ink);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.tb-site-select:focus { outline: none; border-color: var(--teal); }
.tb-admin {
  position: relative;
  margin-left: 4px;
}
.tb-admin-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 10px 5px 5px;
  border-radius: 999px;
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
  transition: background 160ms ease, border-color 160ms ease;
}
.tb-admin-btn:hover { background: var(--bg); border-color: var(--line-soft); }
.tb-admin-seal {
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border: 1.5px solid var(--teal);
  border-radius: 8px;
  background: var(--teal-light);
  overflow: hidden;
}
.tb-admin-seal .seal-char { font-size: 13px; }
.tz-img { width: 100%; height: 100%; object-fit: cover; display: block; }
.tb-admin-seal .tz-img { border-radius: 5px; }
.tb-admin-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  max-width: 92px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tb-admin-arrow {
  font-size: 10px;
  color: var(--muted);
  transition: transform 160ms ease;
}
.tb-admin.open .tb-admin-arrow { transform: rotate(180deg); }
.tad-mask {
  position: fixed;
  inset: 0;
  z-index: 80;
}
.tb-admin-dropdown {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  z-index: 82;
  display: none; /* 默认收起 */
  opacity: 0;
  visibility: hidden;
  transform: translateY(-6px);
  pointer-events: none;
  width: 240px;
  background: #fff;
  border: 1px solid var(--line-soft);
  border-radius: 12px;
  box-shadow: var(--shadow-pop);
  overflow: hidden;
  transition: opacity 150ms ease, transform 150ms ease, visibility 150ms;
}
.tb-admin.open .tb-admin-dropdown {
  display: block;
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
  pointer-events: auto;
  animation: tadIn 160ms ease;
}
@keyframes tadIn { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
.tad-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 18px;
  background: var(--bg);
  border-bottom: 1px solid var(--line-soft);
}
.tad-seal {
  width: 42px;
  height: 42px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border: 1.5px solid var(--teal);
  border-radius: 9px;
  background: #fff;
  overflow: hidden;
}
.tad-seal .seal-char { font-size: 18px; }
.tad-seal .tz-img { border-radius: 7px; }
.tad-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--ink);
  margin-bottom: 2px;
}
.tad-role {
  font-size: 11.5px;
  color: var(--teal);
  display: flex;
  align-items: center;
  gap: 4px;
  font-weight: 500;
}
.tad-divider {
  height: 1px;
  background: var(--line-soft);
  margin: 0 2px;
}
.tad-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 18px;
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: 13px;
  color: var(--ink);
  transition: background 120ms ease, color 120ms ease;
  text-align: left;
}
.tad-item:hover { background: var(--bg); color: var(--teal); }
.tad-item.tad-danger { color: var(--red); }
.tad-item.tad-danger:hover { background: var(--red-light); color: var(--red); }
.tad-ico {
  width: 22px;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  background: var(--bg);
  font-size: 11px;
  color: var(--muted);
}
.tad-ico-teal { background: var(--teal-light); color: var(--teal); }
.tad-ico-orange { background: var(--orange-light); color: var(--orange); }

.admin-content {
  flex: 1;
  overflow-y: auto;
  padding: 24px 26px 40px;
  animation: viewIn 260ms ease;
}
@keyframes viewIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }

.confirm-msg { font-size: 13.5px; line-height: 1.7; color: var(--ink); margin: 0; }

/* ---- 响应式 ---- */
@media (max-width: 960px) {
  .admin-login { grid-template-columns: 1fr; }
  .admin-login-brand { display: none; }

  .admin-sidebar {
    position: fixed;
    inset: 0 auto 0 0;
    transform: translateX(-100%);
    box-shadow: none;
  }
  .admin-sidebar.open { transform: none; box-shadow: 24px 0 60px rgba(28, 33, 48, 0.18); }
  .sb-mask {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 55;
    background: rgba(28, 33, 48, 0.4);
    opacity: 0;
    pointer-events: none;
    transition: opacity 220ms;
  }
  .sb-mask.open { opacity: 1; pointer-events: auto; }

  .tb-menu {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 9px;
    border: 1px solid var(--line);
    background: #fff;
    color: var(--ink);
    font-size: 14px;
  }
  .admin-topbar { padding: 0 16px; }
  .admin-content { padding: 16px 14px 32px; }
}
</style>
