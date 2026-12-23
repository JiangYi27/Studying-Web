/**
 * 统一的 HTTP 请求封装
 * - 自动携带 CSRF token
 * - 401 统一跳转登录页
 * - 解析 JSON / 抛错
 */

import { reportFailure as reportNetworkFailure } from '@/network/watchNetwork';

const LOGIN_URL = '/login';

// 默认请求超时（毫秒）。弱网/后端挂起时若不限时，fetch 会一直 pending，
// 页面 loading 永远不复位，用户也无法重试。单个请求可用 { timeout: 30000 } 覆盖，
// 传 0 或负数表示不限时（仅用于导出等确知耗时的接口）。
const DEFAULT_TIMEOUT = 15000;

/**
 * 创建超时信号。优先用原生 AbortSignal.timeout，老浏览器降级到 AbortController。
 * @returns {{signal: AbortSignal|undefined, cancel: () => void}}
 */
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

let csrfToken = null;

// 后端 CSRF 豁免路径（与 server.js 的 CSRF_EXEMPT 保持一致）：
// 这些请求在拿到 token 之前就会发生，没必要为它们预取。
const CSRF_EXEMPT_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/send-code',
  '/api/auth/logout',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/admin/login',
]);

// 直接设置 CSRF token（登录响应等场景下后端直接下发，避免额外请求）
export function setCsrfToken(token) {
  if (token) csrfToken = token;
  return csrfToken;
}

// 读取当前缓存的 CSRF token（供 keepalive 兜底请求等无法走 http() 的场景使用）
export function getCsrfToken() { return csrfToken; }

// 从后端拉取 CSRF token 并缓存
export function loadCsrfToken() {
  return fetch('/api/csrf-token', { credentials: 'include' })
    .then((r) => r.json())
    .then((d) => { csrfToken = d.csrfToken; return d.csrfToken; })
    .catch(() => { reportNetworkFailure(); return null; });
}

function redirectToLogin() {
  if (window.location.pathname !== LOGIN_URL) {
    // 使用 nav 模块避免循环依赖
    import('@/lib/nav').then(({ navigate }) => navigate(LOGIN_URL)).catch(() => {
      window.location.href = LOGIN_URL;
    });
  }
}

/**
 * 通用请求：自动带 CSRF、JSON 序列化、401 处理
 * @param {string} url
 * @param {{method?:string, body?:object, headers?:object}} opts
 */
export default async function http(url, opts = {}) {
  const method = (opts.method || 'GET').toUpperCase();
  const baseHeaders = { ...(opts.headers || {}), Accept: 'application/json' };
  const hasBody = opts.body !== undefined && opts.body !== null;
  if (hasBody) baseHeaders['Content-Type'] = 'application/json';
  const timeoutMs = opts.timeout === undefined ? DEFAULT_TIMEOUT : opts.timeout;

  // 写请求先确保拿到 CSRF：否则第一次必然是「空 token → 403 → 刷新 → 重试」，
  // 白跑一个往返，控制台和后台日志都会留一条假的 403。token 已缓存时这里是空操作。
  // 登录类请求（后端 CSRF 豁免）不预取，别给登录首屏加一个往返。
  const isWrite = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
  const barePath = String(url).split('?')[0];
  if (isWrite && !csrfToken && !CSRF_EXEMPT_PATHS.has(barePath)) await loadCsrfToken();

  // 最多尝试 2 次：首次 + CSRF token 失效时刷新后自动重试一次
  for (let attempt = 0; attempt < 2; attempt++) {
    const headers = { ...baseHeaders };
    if (isWrite) {
      headers['X-CSRF-Token'] = csrfToken || '';
    }

    // 每次尝试都要重新创建：signal 一旦触发就不可复用，重试时必须是新的
    const { signal, cancel } = createTimeoutSignal(timeoutMs);
    try {
      let res;
      try {
        res = await fetch(url, {
          method,
          headers,
          credentials: 'include',
          body: hasBody ? JSON.stringify(opts.body) : undefined,
          signal,
        });
      } catch (e) {
        // 网络断开 / 超时都交给全局状态机拉起探测验证。
        // ⚠️ 只上报不吞错 —— 业务侧的错误处理（包括「没存上·重试」）保持原样。
        reportNetworkFailure();
        if (e && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
          throw timeoutError(timeoutMs);
        }
        throw e;
      }

      // 极少数代理会返回 status 0，同样按网络故障上报
      if (res.status === 0) {
        reportNetworkFailure();
        throw new Error('网络连接失败');
      }

      // 未登录 / session 过期 -> 回登录页
      // 登录等场景（skipAuthRedirect）不跳转，保留后端返回的错误信息
      if (res.status === 401) {
        const data = await res.json().catch(() => ({}));
        if (opts.skipAuthRedirect) {
          throw new Error(data.error || '登录失败');
        }
        redirectToLogin();
        throw new Error(data.error || '未登录或会话已过期');
      }

      const data = await res.json().catch(() => ({}));
      if (res.ok) return data;

      // 若是 CSRF 失效：刷新 token 后自动重试一次，避免各调用方各自处理
      if (res.status === 403 && data.error && /CSRF/.test(data.error)) {
        if (attempt === 0) {
          await loadCsrfToken();
          continue;
        }
        throw new Error('CSRF_NEEDS_RETRY');
      }
      throw new Error(data.error || `请求失败(${res.status})`);
    } finally {
      // 清掉降级方案的定时器；超时不会自动重试（避免写操作被重复提交）
      cancel();
    }
  }
  throw new Error('请求失败');
}

export const httpGet = (url, opts) => http(url, { ...opts, method: 'GET' });
export const httpPost = (url, body) => http(url, { method: 'POST', body });
export const httpPut = (url, body) => http(url, { method: 'PUT', body });
export const httpPatch = (url, body) => http(url, { method: 'PATCH', body });
export const httpDelete = (url) => http(url, { method: 'DELETE' });