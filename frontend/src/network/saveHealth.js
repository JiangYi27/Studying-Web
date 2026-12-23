/**
 * 全局「保存失败」状态机
 *
 * 背景：课程/看板/答题等 6 处进度保存原来用 .catch(()=>{}) 吞掉失败，
 * 用户以为存上了其实没存。这里统一登记失败 scope + 重试函数，
 * 由全局 Toast 提示，并提供「一键重试」。
 *
 * 设计要点：
 *   · 按 scope 去重：高频防抖保存连着失败也只显示一条，retry 用最新的。
 *   · retry 函数在注册时捕获 payload 快照，组件卸载后仍可重试。
 *   · 重试串行 + 防重入，避免连点造成重复提交。
 *   · 任一 scope 重试成功即清除；全部清除后 Toast 自动消失。
 */

const listeners = new Set();
const failures = new Map(); // scope -> { label, retry, at }
let retrying = false;

function publish() {
  const s = snapshot();
  listeners.forEach((fn) => {
    try { fn(s); } catch (_) { /* ignore */ }
  });
}

export function snapshot() {
  return {
    count: failures.size,
    scopes: Array.from(failures.keys()),
    retrying,
    oldestAt: failures.size ? Math.min(...Array.from(failures.values()).map((v) => v.at)) : 0,
  };
}

/**
 * 标记某处保存失败。
 * @param {string} scope  稳定唯一键，如 'course:study'、'sentence:progress'
 * @param {string} label  给人看的说明，如 '学习进度'
 * @param {Function} retry 重新提交当前数据的函数（应返回 Promise）
 * @param {Error} err
 */
export function reportSaveFailed(scope, label, retry, err) {
  failures.set(scope, {
    label,
    retry: typeof retry === 'function' ? retry : null,
    at: Date.now(),
  });
  if (err) console.warn(`[save] ${scope} 保存失败：`, err && err.message ? err.message : err);
  publish();
}

/** 标记某处保存成功，清掉对应失败项 */
export function reportSaveOk(scope) {
  if (failures.delete(scope)) publish();
}

/** 用户主动忽略某一处（下次失败仍会再提示） */
export function dismissSaveFailed(scope) {
  if (failures.delete(scope)) publish();
}

/** 重试全部失败项，返回成功/失败数量 */
export async function retryAllFailed() {
  if (retrying || failures.size === 0) return { ok: 0, fail: 0 };
  retrying = true;
  publish();
  let ok = 0;
  let fail = 0;
  try {
    // 复制一份再遍历：重试过程中 failures 会被 reportSaveOk 修改
    const items = Array.from(failures.entries());
    for (const [scope, item] of items) {
      if (!failures.has(scope)) continue; // 期间已被别的重试清掉
      if (typeof item.retry !== 'function') { fail += 1; continue; }
      try {
        await item.retry();
        reportSaveOk(scope);
        ok += 1;
      } catch (e) {
        console.warn(`[save] ${scope} 重试失败：`, e && e.message ? e.message : e);
        fail += 1;
      }
    }
  } finally {
    retrying = false;
    publish();
  }
  return { ok, fail };
}

/** 订阅状态变化，立即收到一次当前状态；返回取消订阅函数 */
export function subscribeSaveState(fn) {
  listeners.add(fn);
  try { fn(snapshot()); } catch (_) { /* ignore */ }
  return () => listeners.delete(fn);
}
