/**
 * 全局网络状态机
 *
 * 为什么不用 navigator.onLine 直接判断：
 *   它只代表「网卡有没有连上」，连上 WiFi 但服务器挂了、 captive portal、DNS 劫持
 *   都会让它返回 true。真正的判据是主动请求自己的后端 /api/ping。
 *
 * 状态：
 *   online    正常（默认，不显示任何提示）
 *   suspect   某次请求失败，正在验证；不打扰用户
 *   offline   确认连不上服务器；横幅提示 + 退避重试
 *   recovered 刚恢复；横幅提示「点击刷新」，8 秒后自动收起
 *
 * 对外只暴露 5 个函数，业务侧不要直接改内部状态。
 */

const PING_URL = '/api/ping';
const PROBE_TIMEOUT = 4000;
// 退避节奏：5s → 10s → 20s → 30s（封顶）。标签页隐藏时停表，切回可见立刻探。
const BACKOFF = [5000, 10000, 20000, 30000];
const FAIL_THRESHOLD = 2;   // 连续 2 次探测失败才算真断网（或浏览器明确报 offline）
const OK_THRESHOLD = 2;     // 连续 2 次成功才算恢复，避免一次假成功就把横幅收掉
const RECOVER_HOLD = 8000;  // 恢复提示停留时间
const SUSPECT_RECHECK = 1200;
const REPORT_THROTTLE = 2000;

const listeners = new Set();

let started = false;
let state = 'online';
let nextAt = 0;
let since = Date.now();
let backoffIndex = 0;
let consecutiveFail = 0;
let consecutiveOk = 0;
let probeTimer = null;
let holdTimer = null;
let controller = null;
let lastReportAt = 0;
let lastProbeAt = 0;

function snapshot(reason = '') {
  // lastProbeAt 给横幅画重试进度条：进度 = (now - lastProbeAt) / (nextAt - lastProbeAt)
  return { state, nextAt, since, lastProbeAt, reason };
}

function publish(reason = '') {
  const s = snapshot(reason);
  listeners.forEach((fn) => {
    try { fn(s); } catch (_) { /* 订阅者自身出错不影响状态机 */ }
  });
}

function setState(next, reason = '') {
  if (state === next) {
    publish(reason);
    return;
  }
  state = next;
  since = Date.now();
  publish(reason);
}

function clearProbeTimer() {
  if (probeTimer) clearTimeout(probeTimer);
  probeTimer = null;
}

function clearHoldTimer() {
  if (holdTimer) clearTimeout(holdTimer);
  holdTimer = null;
}

function stopProbing() {
  clearProbeTimer();
  nextAt = 0;
  backoffIndex = 0;
  consecutiveFail = 0;
  consecutiveOk = 0;
}

function scheduleProbe(delay) {
  clearProbeTimer();
  nextAt = Date.now() + delay;
  probeTimer = setTimeout(() => {
    probeTimer = null;
    probe();
  }, delay);
  // 倒计时要立刻同步给横幅，否则用户只看到「正在重试」却不知道下一次什么时候
  publish('scheduled');
}

function backoffDelay() {
  const d = BACKOFF[Math.min(backoffIndex, BACKOFF.length - 1)];
  backoffIndex = Math.min(backoffIndex + 1, BACKOFF.length - 1);
  return d;
}

/** 探测服务器是否可达。用裸 fetch，绝不走 @/api/http，避免循环依赖和 CSRF 干扰。 */
async function probe(opts = {}) {
  if (controller) return; // 上一次探测还没结束，不并发
  clearProbeTimer();

  const ctl = new AbortController();
  controller = ctl;
  const timer = setTimeout(() => ctl.abort(), PROBE_TIMEOUT);
  let ok = false;

  try {
    const res = await fetch(`${PING_URL}?t=${Date.now()}`, {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: ctl.signal,
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      ok = !!(data && data.ok === true);
    }
  } catch (_) {
    ok = false; // 断网、超时、非 JSON 都算失败
  } finally {
    clearTimeout(timer);
    controller = null;
    lastProbeAt = Date.now();
  }

  onProbeResult(ok, !!opts.force);
}

function onProbeResult(ok, force) {
  if (ok) {
    consecutiveFail = 0;
    consecutiveOk += 1;

    if (state === 'offline' || state === 'suspect') {
      if (consecutiveOk >= OK_THRESHOLD) {
        clearHoldTimer();
        setState('recovered', 'probe-ok');
        nextAt = 0;
        clearProbeTimer();
        holdTimer = setTimeout(() => {
          setState('online', 'recover-done');
          stopProbing();
        }, RECOVER_HOLD);
      } else {
        // 第一次成功：短暂间隔后再确认一次
        scheduleProbe(SUSPECT_RECHECK);
      }
      return;
    }

    // 本来就是 online：停掉探测循环，恢复正常静默
    stopProbing();
    publish('probe-ok');
    return;
  }

  consecutiveOk = 0;
  consecutiveFail += 1;

  if (force || (typeof navigator !== 'undefined' && navigator.onLine === false)
      || consecutiveFail >= FAIL_THRESHOLD) {
    clearHoldTimer();
    setState('offline', 'probe-fail');
  } else if (state === 'online') {
    setState('suspect', 'probe-fail');
  } else {
    publish('probe-fail'); // 只刷新倒计时，不重复播报
  }

  scheduleProbe(backoffDelay());
}

function onBrowserOffline() {
  clearHoldTimer();
  consecutiveFail = FAIL_THRESHOLD;
  consecutiveOk = 0;
  backoffIndex = 0;
  setState('offline', 'browser-offline');
  probe();
}

function onBrowserOnline() {
  clearHoldTimer();
  consecutiveFail = 0;
  consecutiveOk = 0;
  backoffIndex = 0;
  if (state !== 'online') setState('suspect', 'browser-online');
  probe();
}

function onVisibilityChange() {
  if (document.hidden) {
    // 后台标签页不探测：既省电，也避免电池优化导致的误判
    clearProbeTimer();
    nextAt = 0;
    publish('hidden');
    return;
  }
  if (state !== 'online') {
    backoffIndex = 0;
    probe();
  }
}

/** 启动时调用一次（幂等）。只挂事件，不在正常状态下主动探测。 */
export function startNetworkWatch() {
  if (started || typeof window === 'undefined') return;
  started = true;
  window.addEventListener('online', onBrowserOnline);
  window.addEventListener('offline', onBrowserOffline);
  document.addEventListener('visibilitychange', onVisibilityChange);
}

/**
 * 请求层上报失败：先进入 suspect 并立刻探测验证。
 * 单个请求失败不能立刻喊「断网」，所以这里只拉起验证流程。
 * 并发失败会很密集，2 秒内只处理一次。
 */
export function reportFailure() {
  if (!started) return;
  const now = Date.now();
  if (now - lastReportAt < REPORT_THROTTLE) return;
  lastReportAt = now;

  clearHoldTimer();
  consecutiveFail = 0;
  consecutiveOk = 0;
  backoffIndex = 0;
  if (state !== 'suspect') setState('suspect', 'request-fail');
  probe();
}

/** 用户点「立即重试」：强制探一次，失败就直接判离线，给明确反馈。 */
export function retryNow() {
  if (!started) return;
  lastReportAt = 0;
  clearProbeTimer();
  clearHoldTimer();
  consecutiveFail = 0;
  consecutiveOk = 0;
  if (state === 'offline' || state === 'recovered') setState('suspect', 'manual');
  probe({ force: true });
}

/** 用户主动关掉「网络已恢复」提示。 */
export function dismissRecovery() {
  if (state !== 'recovered') return;
  clearHoldTimer();
  stopProbing();
  setState('online', 'dismiss');
}

/** 订阅状态变化，返回取消订阅函数。订阅时会立即收到一次当前状态。 */
export function subscribe(fn) {
  listeners.add(fn);
  try { fn(snapshot()); } catch (_) { /* ignore */ }
  return () => listeners.delete(fn);
}

export function getNetworkState() {
  return snapshot();
}
