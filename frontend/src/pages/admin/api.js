/**
 * 管理后台 API 封装
 * - 自动携带 CSRF token（server.js 仅豁免 /api/admin/login，其余写操作一律校验）
 * - 401 统一回到登录视图（由 AdminApp 处理，不跳主站登录页）
 * - 提供 Toast / Confirm 的响应式状态（简易事件中心）
 */
import { reactive } from 'vue';

/* ---------- Toast ---------- */
// type: success | error | warning | info
const TOAST_TYPES = ['success', 'error', 'warning', 'info'];
const TOAST_DURATION = { success: 2600, error: 5000, warning: 4000, info: 2600 };
const TOAST_MAX = 5; // 堆叠上限，避免连发时越叠越高

export const toasts = reactive([]);
let toastId = 0;
export function toast(msg, type = 'success', duration) {
  const t = (type && TOAST_TYPES.includes(type)) ? type : 'info';
  const d = duration || TOAST_DURATION[t] || 2600;
  const id = ++toastId;
  toasts.push({ id, msg, type: t });
  // 超出上限时收起最早的一条
  while (toasts.length > TOAST_MAX) toasts.shift();
  const clear = () => {
    const i = toasts.findIndex((x) => x.id === id);
    if (i > -1) toasts.splice(i, 1);
  };
  toasts[toasts.length - 1]._timer = setTimeout(clear, d);
}

/** 手动关闭指定 toast（支持点击关闭） */
export function dismissToast(id) {
  const i = toasts.findIndex((t) => t.id === id);
  if (i > -1) {
    if (toasts[i]._timer) clearTimeout(toasts[i]._timer);
    toasts.splice(i, 1);
  }
}

/* ---------- Confirm（命令式弹窗状态）---------- */
export const confirmState = reactive({
  show: false,
  title: '',
  message: '',
  danger: false,
  requireText: '',
  typed: '',
  resolve: null,
});

/**
 * 显示确认弹窗，返回 Promise<boolean>
 * @param {{title?:string, message:string, danger?:boolean, requireText?:string}} opts
 */
export function confirmDialog(opts = {}) {
  return new Promise((resolve) => {
    confirmState.show = true;
    confirmState.title = opts.title || '确认操作';
    confirmState.message = opts.message || '';
    confirmState.danger = !!opts.danger;
    confirmState.requireText = opts.requireText || '';
    confirmState.typed = '';
    confirmState.resolve = resolve;
  });
}

export function resolveConfirm(ok) {
  confirmState.show = false;
  if (confirmState.resolve) {
    confirmState.resolve(ok);
    confirmState.resolve = null;
  }
}

/* ---------- HTTP ---------- */
let unauthorizedHandler = null;
export function onUnauthorized(fn) {
  unauthorizedHandler = fn;
}

/* ---------- 视图离开守卫（用于导航/登出前拦截未保存内容）---------- */
let leaveHandler = null;
/**
 * 注册离开守卫；**返回注销函数** —— 视图卸载时务必调用。
 * 否则已卸载视图的闭包会一直留在全局，让之后每次切换菜单都弹它的旧提示。
 */
export function registerAdminLeave(fn) {
  leaveHandler = fn;
  return () => { if (leaveHandler === fn) leaveHandler = null; };
}
/** 切换菜单 / 登出前调用；返回 false 表示阻止离开 */
export async function queryAdminLeave() {
  if (leaveHandler) {
    try {
      const keep = await leaveHandler();
      if (keep === false) return false;
    } catch (e) {
      return false;
    }
  }
  return true;
}

/* ---------- 超时 ---------- */
// 后台默认 30s：导入导出、文件上传比普通请求耗时得多。
// 单个请求可用 { timeout: 60000 } 覆盖，传 0 或负数表示不限时。
const DEFAULT_TIMEOUT = 30000;

function createTimeoutSignal(ms) {
  if (!ms || ms <= 0) return { signal: undefined, cancel: () => {} };
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return { signal: AbortSignal.timeout(ms), cancel: () => {} };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, cancel: () => clearTimeout(timer) };
}

function timeoutError(ms) {
  const err = new Error(`请求超时（${ms / 1000}s），请检查网络后重试`);
  err.code = 'TIMEOUT';
  err.status = 0;
  return err;
}

/* ---------- CSRF ---------- */
let csrfToken = null;

/** 后台登录响应会直接下发 token，优先用它，省掉一次额外请求 */
export function setAdminCsrfToken(token) {
  if (token) csrfToken = token;
  return csrfToken;
}

async function ensureCsrfToken() {
  if (csrfToken) return csrfToken;
  try {
    const r = await fetch('/api/csrf-token', { credentials: 'include' });
    const d = await r.json();
    if (d && d.csrfToken) csrfToken = d.csrfToken;
  } catch (_) { /* 取不到就带着空值走，让服务端返回 403 后重试 */ }
  return csrfToken;
}

export default async function adminHttp(url, opts = {}) {
  const method = (opts.method || 'GET').toUpperCase();
  const baseHeaders = { ...(opts.headers || {}), Accept: 'application/json' };
  const hasBody = opts.body !== undefined && opts.body !== null;
  if (hasBody && !(opts.body instanceof FormData)) {
    baseHeaders['Content-Type'] = 'application/json';
  }
  const needsCsrf = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
  const timeoutMs = opts.timeout === undefined ? DEFAULT_TIMEOUT : opts.timeout;

  // 最多两次：首次 + CSRF 失效时刷新 token 后自动重试一次，业务层无感
  for (let attempt = 0; attempt < 2; attempt++) {
    const headers = { ...baseHeaders };
    if (needsCsrf) {
      if (!csrfToken) await ensureCsrfToken();
      headers['X-CSRF-Token'] = csrfToken || '';
    }

    // 每次尝试都要重新创建：signal 一旦触发就不可复用
    const { signal, cancel } = createTimeoutSignal(timeoutMs);
    try {
      let res;
      try {
        res = await fetch(url, {
          method,
          headers,
          credentials: 'include',
          body: hasBody
            ? opts.body instanceof FormData
              ? opts.body
              : JSON.stringify(opts.body)
            : undefined,
          signal,
        });
      } catch (e) {
        if (e && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
          throw timeoutError(timeoutMs);
        }
        throw e;
      }

      if (res.status === 401) {
        if (unauthorizedHandler) unauthorizedHandler();
        throw new Error('未登录或会话已过期');
      }

      const data = await res.json().catch(() => ({}));
      if (res.ok) return data;

      // 仅当错误确实来自 CSRF 校验时才重试；真正的权限不足不重试，直接抛出
      if (res.status === 403 && data && /CSRF/i.test(String(data.error || ''))) {
        if (attempt === 0) {
          csrfToken = null;
          await ensureCsrfToken();
          continue;
        }
      }

      // 后端统一响应契约：失败结构为 { success:false, code, message, error }
      const { code: failCode, message: failMsg } = data || {};
      const err = new Error((data && (failMsg || data.error)) || `请求失败(${res.status})`);
      err.code = failCode || 'REQUEST_FAILED';
      err.status = res.status;
      throw err;
    } finally {
      cancel();
    }
  }

  throw new Error('请求失败');
}

export const get = (url) => adminHttp(url);
export const post = (url, body) => adminHttp(url, { method: 'POST', body });
export const put = (url, body) => adminHttp(url, { method: 'PUT', body });
export const del = (url) => adminHttp(url, { method: 'DELETE' });

/**
 * 拉取站点列表（单一数据源，来自后端 config/sites.js）
 * 后台各视图（内容/拓展/大屏）统一用此函数，避免前端硬编码站点导致新增站点不可见。
 * @returns {Promise<Array<{key:string,name:string,subtitle?:string,theme?:string,features?:string[]}>>}
 */
export async function fetchSites() {
  try {
    const data = await adminHttp('/api/admin/sites');
    return data && Array.isArray(data.sites) ? data.sites : [];
  } catch (e) {
    return [];
  }
}
